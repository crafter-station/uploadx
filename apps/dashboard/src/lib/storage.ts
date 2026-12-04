import { createMinioClient, ensureBucket } from "@uploadx-sdk/core/server";
import { cdnConfigFromEnv, signCdnUrl } from "./cdn";

/**
 * Every storage operation the dashboard performs goes through this module.
 *
 * Two stores, and each app lives in exactly one of them (`apps.storage`):
 *
 * - **MinIO** (`MINIO_*`) — one bucket per app, named `apps.bucket_name`. The
 *   only store of a self-hosted install, and where hosted apps lived before S3.
 * - **S3** (`S3_*`, optional) — one shared bucket created by `infra/aws`; each
 *   app lives under the prefix `<apps.bucket_name>/`. Downloads go through
 *   CloudFront signed URLs when `CDN_*` is set.
 *
 * While an app moves between them (`storage = 'migrating'`), new files go to
 * S3 and reads fall back to MinIO for anything not copied yet, so the move
 * needs no downtime. `scripts/storage-migration.mjs` drives the move.
 *
 * Callers always pass the app's own object key (`file_metadata.key`); prefixes
 * are applied here and never leak out.
 */

type Client = ReturnType<typeof createMinioClient>;

export type StorageKind = "minio" | "migrating" | "s3";
type AppRef = { bucketName: string; storage: string };

export interface ObjectInfo {
  size: number;
  etag: string;
  contentType: string;
}

interface Location {
  client: Client;
  bucket: string;
  name: string;
  store: "minio" | "s3";
}

function minioClient(): Client {
  return createMinioClient({
    endPoint: process.env.MINIO_ENDPOINT ?? "localhost",
    port: process.env.MINIO_PORT ? Number(process.env.MINIO_PORT) : 9000,
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey: process.env.MINIO_ACCESS_KEY ?? "minioadmin",
    secretKey: process.env.MINIO_SECRET_KEY ?? "minioadmin",
    region: process.env.MINIO_REGION || undefined,
  });
}

function s3Config() {
  const bucket = process.env.S3_BUCKET;
  const accessKey = process.env.S3_ACCESS_KEY;
  const secretKey = process.env.S3_SECRET_KEY;
  if (!bucket || !accessKey || !secretKey) return null;
  return {
    bucket,
    accessKey,
    secretKey,
    endPoint: process.env.S3_ENDPOINT || "s3.amazonaws.com",
    // The dashboard's IAM user may not look the region up, so it must be given.
    region: process.env.S3_REGION || "us-east-1",
  };
}

function s3Client(): { client: Client; bucket: string } {
  const config = s3Config();
  if (!config) throw new Error("This app is stored in S3, but S3_* is not configured");
  const client = createMinioClient({
    endPoint: config.endPoint,
    port: 443,
    useSSL: true,
    accessKey: config.accessKey,
    secretKey: config.secretKey,
    region: config.region,
  });
  return { client, bucket: config.bucket };
}

/** True when the S3 store is configured; new apps are then created in it. */
export function s3Available(): boolean {
  return s3Config() !== null;
}

function inMinio(app: AppRef, key: string): Location {
  return { client: minioClient(), bucket: app.bucketName, name: key, store: "minio" };
}

function inS3(app: AppRef, key: string): Location {
  const { client, bucket } = s3Client();
  return { client, bucket, name: `${app.bucketName}/${key}`, store: "s3" };
}

/** Where new files of this app are written. */
function writeLocation(app: AppRef, key: string): Location {
  return app.storage === "minio" ? inMinio(app, key) : inS3(app, key);
}

async function stat(loc: Location): Promise<ObjectInfo | null> {
  try {
    const s = await loc.client.statObject(loc.bucket, loc.name);
    return {
      size: s.size,
      etag: s.etag,
      contentType: (s.metaData?.["content-type"] as string) ?? "application/octet-stream",
    };
  } catch {
    return null;
  }
}

/**
 * Where an existing file of this app can be read. While migrating, S3 first,
 * then MinIO; null when it is in neither.
 */
async function readLocation(
  app: AppRef,
  key: string,
): Promise<{ loc: Location; info: ObjectInfo } | null> {
  const candidates =
    app.storage === "migrating"
      ? [inS3(app, key), inMinio(app, key)]
      : [app.storage === "s3" ? inS3(app, key) : inMinio(app, key)];
  for (const loc of candidates) {
    const info = await stat(loc);
    if (info) return { loc, info };
  }
  return null;
}

const MAX_KEY_LENGTH = 900;

/**
 * Whether a caller-supplied key is safe to use: relative, no `.`/`..`
 * segments, no backslashes or control characters. Keys can never climb out of
 * the app's prefix.
 */
export function isValidKey(key: unknown): key is string {
  if (typeof key !== "string" || key.length === 0 || key.length > MAX_KEY_LENGTH) return false;
  if (key.startsWith("/") || key.includes("\\")) return false;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters is the point
  if (/[\u0000-\u001f\u007f]/.test(key)) return false;
  return key.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

/**
 * Create storage for a new app and say where it lives: S3 when configured
 * (nothing to create — the shared bucket exists), otherwise its own MinIO bucket.
 */
export async function provisionAppStorage(bucketName: string): Promise<StorageKind> {
  if (s3Available()) return "s3";
  await ensureBucket(minioClient(), bucketName, process.env.MINIO_REGION || undefined);
  return "minio";
}

/** Presigned PUT URL for a new file of the app. */
export async function presignUpload(app: AppRef, key: string, expiresIn = 3600): Promise<string> {
  const loc = writeLocation(app, key);
  return loc.client.presignedPutObject(loc.bucket, loc.name, expiresIn);
}

/**
 * Short-lived download URL for one of the app's files: a CloudFront signed URL
 * for files in S3 when a CDN is configured, otherwise a presigned URL.
 */
export async function presignDownload(app: AppRef, key: string, expiresIn = 3600): Promise<string> {
  let loc: Location;
  if (app.storage === "migrating") {
    // Unknown objects resolve to S3, where new files are written.
    loc = (await readLocation(app, key))?.loc ?? inS3(app, key);
  } else {
    loc = app.storage === "s3" ? inS3(app, key) : inMinio(app, key);
  }

  const cdn = cdnConfigFromEnv();
  if (loc.store === "s3" && cdn) return signCdnUrl(cdn, loc.name, expiresIn);
  return loc.client.presignedGetObject(loc.bucket, loc.name, expiresIn);
}

/** File metadata, or null when it does not exist. */
export async function statObject(app: AppRef, key: string): Promise<ObjectInfo | null> {
  return (await readLocation(app, key))?.info ?? null;
}

/** Delete some of the app's files, wherever they are. Missing files are not an error. */
export async function removeObjects(app: AppRef, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const stores = app.storage === "migrating" ? ["s3", "minio"] : [app.storage];
  for (const store of stores) {
    const locs = keys.map((key) => (store === "s3" ? inS3(app, key) : inMinio(app, key)));
    const first = locs[0] as Location;
    await first.client.removeObjects(
      first.bucket,
      locs.map((l) => l.name),
    );
  }
}

function listNames(client: Client, bucket: string, prefix: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const found: string[] = [];
    const stream = client.listObjectsV2(bucket, prefix, true);
    stream.on("data", (obj) => {
      if (obj.name) found.push(obj.name);
    });
    stream.on("end", () => resolve(found));
    stream.on("error", reject);
  });
}

async function removeAll(client: Client, bucket: string, names: string[]): Promise<void> {
  for (let i = 0; i < names.length; i += 1000) {
    await client.removeObjects(bucket, names.slice(i, i + 1000));
  }
}

/** Delete everything the app stored, in every store it touches, and its MinIO bucket. */
export async function removeAppStorage(app: AppRef): Promise<void> {
  if (app.storage !== "minio") {
    const { client, bucket } = s3Client();
    await removeAll(client, bucket, await listNames(client, bucket, `${app.bucketName}/`));
  }
  if (app.storage !== "s3") {
    const client = minioClient();
    if (await client.bucketExists(app.bucketName)) {
      await removeAll(client, app.bucketName, await listNames(client, app.bucketName, ""));
      await client.removeBucket(app.bucketName);
    }
  }
}

/** MinIO connection details, for SDKs older than 0.4.0 on apps still in MinIO. */
export function legacyMinioCredentials() {
  return {
    endPoint: process.env.MINIO_ENDPOINT ?? "localhost",
    port: process.env.MINIO_PORT ? Number(process.env.MINIO_PORT) : 9000,
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey: process.env.MINIO_ACCESS_KEY ?? "",
    secretKey: process.env.MINIO_SECRET_KEY ?? "",
  };
}
