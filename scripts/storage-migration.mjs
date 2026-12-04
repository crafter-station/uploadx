#!/usr/bin/env node
import { Client } from "minio";
/**
 * Move UploadX apps from MinIO to S3, one app at a time.
 *
 * Each app's state lives in `apps.storage`:
 *
 *   minio ──start──▶ migrating ──finalize──▶ s3
 *                       │
 *                       └──rollback──▶ minio
 *
 *   status              every app: where it lives, its SDK, whether it is ready
 *   sync <app>          mirror the app's MinIO bucket into S3 without moving it:
 *                       the app stays on MinIO and old SDKs keep working. Run it
 *                       as often as you like; `start` then only copies the delta
 *   check <app>         is this app ready to move? (exit 1 if not)
 *   start <app>         readiness check, copy MinIO → S3, then `migrating`:
 *                       new files go to S3, reads fall back to MinIO
 *   verify <app>        copy anything new, then prove S3 holds every file and
 *                       nothing still writes to MinIO (exit 1 if not)
 *   finalize <app> --yes
 *                       verify again, DELETE the app's MinIO bucket, then `s3`
 *   rollback <app>      copy S3-only files back to MinIO, then `minio`
 *
 * <app> = app name, id or bucket name.
 *
 * Options: --force (skip the readiness check in `start`), --soak-days N
 * (default 7), --min-hours N (default 24; how long `finalize` waits after
 * `start`), --concurrency N (default 8).
 *
 * Environment (production values; run from the repo root after `bun install`):
 *   DATABASE_URL
 *   MINIO_ENDPOINT MINIO_PORT MINIO_USE_SSL MINIO_ACCESS_KEY MINIO_SECRET_KEY
 *   S3_BUCKET S3_REGION, and AWS credentials that may read the bucket from this
 *   machine (the dashboard's own key may not: it is limited to the VPS IP):
 *     eval "$(aws configure export-credentials --profile <admin> --format env)"
 *
 * Nothing is deleted from MinIO except by `finalize --yes`, and only after
 * verification. `sync` deletes S3 copies of files the app deleted from MinIO.
 */
import pg from "pg";

// ── Arguments ───────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("--") && !a.includes("=")));
function option(name, fallback) {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : fallback;
}
const optionValues = new Set(
  ["--soak-days", "--min-hours", "--concurrency"].map((n) => option(n, null)).filter(Boolean),
);
const [command, target] = argv.filter((a) => !a.startsWith("--") && !optionValues.has(a));

const SOAK_DAYS = Number(option("--soak-days", "7"));
const MIN_HOURS = Number(option("--min-hours", "24"));
const CONCURRENCY = Math.max(1, Number(option("--concurrency", "8")));

function env(name) {
  const value = process.env[name];
  if (!value) fail(`Missing ${name}. See the header of scripts/storage-migration.mjs.`);
  return value;
}

function fail(message) {
  console.error(message);
  process.exit(2);
}

// ── Connections ─────────────────────────────────────────────────────────────

const db = new pg.Client({ connectionString: env("DATABASE_URL") });

const minio = new Client({
  endPoint: env("MINIO_ENDPOINT"),
  port: Number(process.env.MINIO_PORT ?? 9000),
  useSSL: process.env.MINIO_USE_SSL === "true",
  accessKey: env("MINIO_ACCESS_KEY"),
  secretKey: env("MINIO_SECRET_KEY"),
});

let s3;
let s3Bucket;
function connectS3() {
  s3Bucket = env("S3_BUCKET");
  s3 = new Client({
    endPoint: process.env.S3_ENDPOINT || "s3.amazonaws.com",
    port: 443,
    useSSL: true,
    region: process.env.S3_REGION || "us-east-1",
    accessKey: process.env.S3_ACCESS_KEY || env("AWS_ACCESS_KEY_ID"),
    secretKey: process.env.S3_SECRET_KEY || env("AWS_SECRET_ACCESS_KEY"),
    sessionToken: process.env.AWS_SESSION_TOKEN || undefined,
  });
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const gb = (bytes) => `${(Number(bytes) / 1e9).toFixed(3)} GB`;
const days = (ms) => (ms / 864e5).toFixed(1);
const day = (d) => (d ? new Date(d).toISOString().slice(0, 16).replace("T", " ") : "—");

function list(client, bucket, prefix = "") {
  return new Promise((resolve, reject) => {
    const items = [];
    client
      .listObjectsV2(bucket, prefix, true)
      .on(
        "data",
        (o) => o.name && items.push({ name: o.name, size: o.size, lastModified: o.lastModified }),
      )
      .on("end", () => resolve(items))
      .on("error", reject);
  });
}

async function listMinio(app) {
  return (await minio.bucketExists(app.bucket_name)) ? list(minio, app.bucket_name) : [];
}

/** The app's S3 objects, keyed by app key (prefix stripped). */
async function listS3(app) {
  const prefix = `${app.bucket_name}/`;
  const items = await list(s3, s3Bucket, prefix);
  return new Map(items.map((o) => [o.name.slice(prefix.length), o]));
}

async function pool(items, worker) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) await worker(items[next++]);
    }),
  );
}

async function copy(from, fromBucket, fromName, to, toBucket, toName) {
  const stat = await from.statObject(fromBucket, fromName);
  const stream = await from.getObject(fromBucket, fromName);
  await to.putObject(toBucket, toName, stream, stat.size, {
    "Content-Type": stat.metaData?.["content-type"] ?? "application/octet-stream",
  });
  return stat.size;
}

/** Whether S3's copy is missing or stale: another size, or overwritten in MinIO since. */
function staleInS3(o, copy) {
  return (
    !copy ||
    copy.size !== o.size ||
    new Date(o.lastModified).getTime() > new Date(copy.lastModified).getTime()
  );
}

/** Copy every MinIO object of the app that S3 lacks or holds stale. */
async function copyToS3(app) {
  const [objects, inS3] = await Promise.all([listMinio(app), listS3(app)]);
  const todo = objects.filter((o) => staleInS3(o, inS3.get(o.name)));
  let bytes = 0;
  const failures = [];
  await pool(todo, async (o) => {
    try {
      // Await first: `bytes += await …` reads `bytes` before the copy and loses
      // the sums of copies that finish meanwhile.
      const size = await copy(
        minio,
        app.bucket_name,
        o.name,
        s3,
        s3Bucket,
        `${app.bucket_name}/${o.name}`,
      );
      bytes += size;
    } catch (err) {
      failures.push(`${o.name}: ${err instanceof Error ? err.message : err}`);
    }
  });
  console.log(
    `  copied ${todo.length - failures.length} of ${todo.length} missing (${gb(bytes)}); ${objects.length - todo.length} already in S3`,
  );
  for (const f of failures.slice(0, 10)) console.error(`  copy failed: ${f}`);
  return failures.length === 0;
}

async function findApp(ref) {
  if (!ref) fail("Name an app: its name, id or bucket name.");
  const { rows } = await db.query(
    "select * from apps where id::text = $1 or bucket_name = $1 or lower(name) = lower($1)",
    [ref],
  );
  if (rows.length === 0) fail(`No app matches "${ref}".`);
  if (rows.length > 1) fail(`"${ref}" matches ${rows.length} apps; use the id or bucket name.`);
  return rows[0];
}

async function setState(app, storage, startedAt) {
  await db.query(
    "update apps set storage = $2, migration_started_at = $3, updated_at = now() where id = $1",
    [app.id, storage, startedAt],
  );
}

// ── Readiness ───────────────────────────────────────────────────────────────

/**
 * An app is ready to move when it runs SDK 0.4.0+ and no old SDK has called in
 * for SOAK_DAYS: every instance has been redeployed, and none still holds
 * cached MinIO credentials from a cold start before the upgrade.
 */
function readiness(app, now = Date.now()) {
  if (app.storage !== "minio") return { ready: false, reason: `already ${app.storage}` };
  if (!app.sdk_upgraded_at) {
    return { ready: false, reason: "no request from SDK 0.4.0+ yet" };
  }
  const upgraded = new Date(app.sdk_upgraded_at).getTime();
  const legacy = app.legacy_sdk_seen_at ? new Date(app.legacy_sdk_seen_at).getTime() : null;
  const quietSince = legacy && legacy > upgraded ? legacy : upgraded;
  const quietDays = (now - quietSince) / 864e5;
  if (legacy && legacy > upgraded && quietDays < SOAK_DAYS) {
    return {
      ready: false,
      reason: `old SDK still calling (last ${day(legacy)}); wait ${days((SOAK_DAYS - quietDays) * 864e5)} more days without it`,
    };
  }
  if (quietDays < SOAK_DAYS) {
    return {
      ready: false,
      reason: `upgraded ${day(upgraded)}; soak ${days((SOAK_DAYS - quietDays) * 864e5)} more days`,
    };
  }
  return { ready: true, reason: `upgraded, no old SDK for ${days(now - quietSince)} days` };
}

// ── Verification ────────────────────────────────────────────────────────────

async function verify(app) {
  const problems = [];
  const warnings = [];

  console.log("• Copying anything new from MinIO");
  if (!(await copyToS3(app))) problems.push("some objects failed to copy");

  const [objects, inS3, files] = await Promise.all([
    listMinio(app),
    listS3(app),
    db.query("select key, size from file_metadata where app_id = $1", [app.id]).then((r) => r.rows),
  ]);

  const missing = objects.filter((o) => inS3.get(o.name)?.size !== o.size);
  if (missing.length > 0) {
    problems.push(`${missing.length} MinIO object(s) not in S3 (e.g. ${missing[0].name})`);
  }

  const minioNames = new Set(objects.map((o) => o.name));
  const notInS3 = files.filter((f) => !inS3.has(f.key));
  const orphans = notInS3.filter((f) => !minioNames.has(f.key));
  const lost = notInS3.filter((f) => minioNames.has(f.key));
  if (lost.length > 0) problems.push(`${lost.length} registered file(s) only in MinIO`);
  if (orphans.length > 0) {
    warnings.push(
      `${orphans.length} registered file(s) exist in neither store — already missing before the move (e.g. ${orphans[0].key})`,
    );
  }

  const started = app.migration_started_at ? new Date(app.migration_started_at).getTime() : null;
  if (started) {
    const lateWrites = objects.filter((o) => new Date(o.lastModified).getTime() > started);
    if (lateWrites.length > 0) {
      problems.push(
        `${lateWrites.length} object(s) written to MinIO after the move started — an old SDK is still running (e.g. ${lateWrites[0].name})`,
      );
    }
    if (app.legacy_sdk_seen_at && new Date(app.legacy_sdk_seen_at).getTime() > started) {
      problems.push(
        `an old SDK called in at ${day(app.legacy_sdk_seen_at)}, after the move started`,
      );
    }
  }

  const s3Bytes = [...inS3.values()].reduce((sum, o) => sum + o.size, 0);
  const minioBytes = objects.reduce((sum, o) => sum + o.size, 0);
  console.log(
    `• MinIO: ${objects.length} objects, ${gb(minioBytes)} · S3: ${inS3.size} objects, ${gb(s3Bytes)} · registered files: ${files.length}`,
  );
  for (const w of warnings) console.log(`  warning: ${w}`);
  for (const p of problems) console.log(`  PROBLEM: ${p}`);
  console.log(problems.length === 0 ? "• Verified." : "• NOT verified.");
  return problems.length === 0;
}

// ── Commands ────────────────────────────────────────────────────────────────

async function status() {
  const { rows } = await db.query(`
    select a.*, f.files, f.bytes, t.token_used
    from apps a
    cross join lateral (
      select count(*)::int files, coalesce(sum(size), 0)::bigint bytes
      from file_metadata where app_id = a.id) f
    cross join lateral (
      select max(last_used_at) token_used from api_tokens where app_id = a.id) t
    order by a.storage, f.bytes desc`);
  console.table(
    rows.map((a) => {
      const r = readiness(a);
      return {
        app: a.name,
        storage: a.storage,
        files: a.files,
        size: gb(a.bytes),
        "token used": day(a.token_used),
        "SDK 0.4+ since": day(a.sdk_upgraded_at),
        "old SDK seen": day(a.legacy_sdk_seen_at),
        next:
          a.storage === "minio"
            ? r.ready
              ? "READY: start"
              : r.reason
            : a.storage === "migrating"
              ? `verify, then finalize (since ${day(a.migration_started_at)})`
              : "done",
      };
    }),
  );
}

async function check(app) {
  const r = readiness(app);
  console.log(`${app.name}: ${r.ready ? "ready" : "not ready"} — ${r.reason}`);
  return r.ready;
}

/**
 * Keep an S3 copy of an app that still lives in MinIO. While the app is
 * `minio`, its S3 prefix is only ever written here, so it is safe to make it an
 * exact mirror: copies of files deleted from MinIO are deleted too.
 */
async function sync(app) {
  if (app.storage !== "minio") fail(`${app.name} is ${app.storage}; sync is for apps on MinIO.`);
  console.log(`• ${app.name}: mirroring MinIO → S3 (the app stays on MinIO)`);
  const copied = await copyToS3(app);
  const [objects, inS3] = await Promise.all([listMinio(app), listS3(app)]);
  const live = new Set(objects.map((o) => o.name));
  const gone = [...inS3.keys()].filter((key) => !live.has(key));
  for (let i = 0; i < gone.length; i += 1000) {
    await s3.removeObjects(
      s3Bucket,
      gone.slice(i, i + 1000).map((key) => `${app.bucket_name}/${key}`),
    );
  }
  if (gone.length > 0) console.log(`  removed ${gone.length} S3 copies of files deleted in MinIO`);
  const bytes = objects.reduce((sum, o) => sum + o.size, 0);
  console.log(`• S3 mirrors ${objects.length} objects (${gb(bytes)}).`);
  return copied;
}

async function start(app) {
  if (app.storage !== "minio") fail(`${app.name} is already ${app.storage}.`);
  const r = readiness(app);
  if (!r.ready && !flags.has("--force")) {
    fail(
      `${app.name} is not ready: ${r.reason}. Pass --force only if the app has no old SDK left anywhere.`,
    );
  }
  console.log(`• ${app.name}: ${r.ready ? "ready" : `FORCED (${r.reason})`}`);
  console.log("• Copying MinIO → S3");
  if (!(await copyToS3(app))) fail("Copy failed; nothing switched. Fix and run start again.");
  await setState(app, "migrating", new Date());
  console.log(`• ${app.name} is now migrating: new files go to S3, reads fall back to MinIO.`);
  console.log(`  Next: verify ${app.bucket_name}, then finalize after ${MIN_HOURS} h.`);
}

async function finalize(app) {
  if (app.storage !== "migrating") fail(`${app.name} is ${app.storage}, not migrating.`);
  const hours = (Date.now() - new Date(app.migration_started_at).getTime()) / 36e5;
  if (hours < MIN_HOURS) {
    fail(`${app.name} started migrating ${hours.toFixed(1)} h ago; finalize after ${MIN_HOURS} h.`);
  }
  if (!(await verify(app))) fail("Not finalized: verification failed. MinIO is untouched.");
  if (!flags.has("--yes")) {
    fail(`Verified. Run again with --yes to DELETE bucket ${app.bucket_name} from MinIO.`);
  }
  // Switch first: once `s3`, nothing reads MinIO, so a failed delete harms nothing.
  await setState(app, "s3", app.migration_started_at);
  const objects = await listMinio(app);
  for (let i = 0; i < objects.length; i += 1000) {
    await minio.removeObjects(
      app.bucket_name,
      objects.slice(i, i + 1000).map((o) => o.name),
    );
  }
  if (await minio.bucketExists(app.bucket_name)) await minio.removeBucket(app.bucket_name);
  console.log(
    `• ${app.name} is now in S3. Deleted ${objects.length} objects and bucket ${app.bucket_name} from MinIO.`,
  );
}

async function rollback(app) {
  if (app.storage !== "migrating")
    fail(`${app.name} is ${app.storage}; only a migrating app can roll back.`);
  const [objects, inS3] = await Promise.all([listMinio(app), listS3(app)]);
  if (!(await minio.bucketExists(app.bucket_name))) await minio.makeBucket(app.bucket_name);
  const sizes = new Map(objects.map((o) => [o.name, o.size]));
  const todo = [...inS3.entries()].filter(([key, o]) => sizes.get(key) !== o.size);
  const failures = [];
  await pool(todo, async ([key]) => {
    try {
      await copy(s3, s3Bucket, `${app.bucket_name}/${key}`, minio, app.bucket_name, key);
    } catch (err) {
      failures.push(`${key}: ${err instanceof Error ? err.message : err}`);
    }
  });
  if (failures.length > 0) {
    for (const f of failures.slice(0, 10)) console.error(`  copy failed: ${f}`);
    fail("Rollback stopped: some files could not be copied back. The app stays migrating.");
  }
  await setState(app, "minio", null);
  console.log(
    `• ${app.name} is back on MinIO (${todo.length} file(s) copied back). Its S3 copies stay until removed by hand.`,
  );
}

// ── Main ────────────────────────────────────────────────────────────────────

await db.connect();
try {
  if (command === "status") {
    await status();
  } else if (["sync", "check", "start", "verify", "finalize", "rollback"].includes(command)) {
    const app = await findApp(target);
    if (command !== "check") connectS3();
    let ok = true;
    if (command === "check") ok = await check(app);
    else if (command === "sync") ok = await sync(app);
    else if (command === "verify") ok = await verify(app);
    else if (command === "start") await start(app);
    else if (command === "finalize") await finalize(app);
    else await rollback(app);
    process.exitCode = ok ? 0 : 1;
  } else {
    fail(
      "Usage: storage-migration.mjs status | sync|check|start|verify|finalize|rollback <app> [options]",
    );
  }
} finally {
  await db.end();
}
