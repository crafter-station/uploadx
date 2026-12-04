import { appForCaller, resolveCaller } from "@/lib/auth";
import { db } from "@/lib/db";
import { isValidKey, presignDownload, presignUpload, statObject } from "@/lib/storage";
import { apps } from "@uploadx-sdk/core/db";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

/** Most keys one request may name. */
const MAX_KEYS = 100;
/** SigV4 presigned URLs cannot outlive seven days. */
const MAX_EXPIRES_IN = 7 * 24 * 3600;

type Body = {
  action?: string;
  appId?: string;
  files?: Array<{ key?: unknown }>;
  keys?: unknown[];
  expiresIn?: unknown;
};

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * POST /api/storage — storage operations for the SDK in hosted mode.
 *
 * The SDK holds only its app token; this route signs URLs for that token's app,
 * so storage credentials never leave the dashboard. Dashboard and CLI callers
 * may use it too by naming an `appId` their team owns.
 *
 * Actions:
 * - `presign-upload` `{ files: [{ key, size, type }] }` → `{ urls }`
 * - `presign-download` `{ keys, expiresIn? }` → `{ urls }`
 * - `stat` `{ keys }` → `{ objects: [{ size, etag, contentType } | null] }`
 */
export async function POST(request: Request) {
  const result = await resolveCaller(request);
  if (!result.ok) return bad(result.failure.message, result.failure.status);
  const { caller } = result;

  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body) return bad("JSON body required");

  const appId = caller.kind === "appToken" ? caller.appId : body.appId;
  if (!appId) return bad("appId required");
  const app = await appForCaller(caller, appId);
  if (!app) return bad("App not found", 404);

  const keys =
    body.action === "presign-upload" ? (body.files ?? []).map((f) => f?.key) : (body.keys ?? []);
  if (!Array.isArray(keys) || keys.length === 0) return bad("No keys given");
  if (keys.length > MAX_KEYS) return bad(`At most ${MAX_KEYS} keys per request`);
  if (!keys.every(isValidKey)) return bad("Invalid key");

  // The first call from an app token proves the app runs SDK 0.4.0+, which the
  // migration's readiness check waits for.
  if (caller.kind === "appToken" && !app.sdkUpgradedAt) {
    await db
      .update(apps)
      .set({ sdkUpgradedAt: new Date() })
      .where(and(eq(apps.id, app.id), isNull(apps.sdkUpgradedAt)));
  }

  switch (body.action) {
    case "presign-upload": {
      const urls = await Promise.all(keys.map((key) => presignUpload(app, key)));
      return NextResponse.json({ urls });
    }
    case "presign-download": {
      const requested = Number(body.expiresIn ?? 3600);
      const expiresIn = Number.isFinite(requested)
        ? Math.min(MAX_EXPIRES_IN, Math.max(60, Math.floor(requested)))
        : 3600;
      const urls = await Promise.all(keys.map((key) => presignDownload(app, key, expiresIn)));
      return NextResponse.json({ urls });
    }
    case "stat": {
      const objects = await Promise.all(keys.map((key) => statObject(app, key)));
      return NextResponse.json({ objects });
    }
    default:
      return bad('Unknown action. Use "presign-upload", "presign-download" or "stat".');
  }
}
