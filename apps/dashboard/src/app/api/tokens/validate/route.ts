import { hashToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { legacyMinioCredentials } from "@/lib/storage";
import { apiTokens, apps } from "@uploadx-sdk/core/db";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

/** How stale `legacySdkSeenAt` may get before a request refreshes it. */
const SEEN_RESOLUTION_MS = 60_000;

/**
 * POST /api/tokens/validate
 *
 * Called only by SDK versions before 0.4.0, which exchange an UPLOADX_TOKEN
 * for storage credentials and then talk to storage directly. SDK 0.4.0+ never
 * calls it: it asks `/api/storage` for signed URLs, so credentials stay here.
 *
 * Kept so each app keeps working on MinIO until it upgrades:
 * - App still in MinIO → MinIO credentials, as before.
 * - App migrating or in S3 (or `LEGACY_SDK_CREDENTIALS=off`) → 410, telling
 *   the caller to upgrade. S3 credentials are never handed out.
 *
 * Every call is recorded on the app (`legacySdkSeenAt`): the migration's
 * readiness check uses it to tell whether an old SDK is still running.
 *
 * This route is public (not behind Clerk auth).
 */
export async function POST(request: Request) {
  const body = await request.json();
  const { token } = body as { token: string };

  if (!token) {
    return NextResponse.json({ valid: false, error: "Token required" }, { status: 400 });
  }

  const tokenHash = await hashToken(token);

  const record = await db.query.apiTokens.findFirst({
    where: eq(apiTokens.tokenHash, tokenHash),
  });

  if (!record) {
    return NextResponse.json({ valid: false, error: "Invalid token" }, { status: 401 });
  }

  // Update last used timestamp
  await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, record.id));

  // Get the associated app for bucket info
  const app = await db.query.apps.findFirst({
    where: eq(apps.id, record.appId),
  });

  if (!app) {
    return NextResponse.json({ valid: false, error: "App not found" }, { status: 404 });
  }

  const now = new Date();
  if (!app.legacySdkSeenAt || now.getTime() - app.legacySdkSeenAt.getTime() > SEEN_RESOLUTION_MS) {
    await db.update(apps).set({ legacySdkSeenAt: now }).where(eq(apps.id, app.id));
  }

  if (app.storage !== "minio" || process.env.LEGACY_SDK_CREDENTIALS === "off") {
    console.warn(
      `[uploadx] refused legacy SDK (< 0.4.0): app "${app.name}" (${app.storage}) token ${record.tokenPrefix}…`,
    );
    return NextResponse.json(
      {
        valid: false,
        error:
          "This app's files have moved and need @uploadx-sdk/core 0.4.0 or later. " +
          "Upgrade the SDK and redeploy.",
      },
      { status: 410 },
    );
  }

  console.warn(
    `[uploadx] legacy SDK (< 0.4.0) received MinIO credentials: app "${app.name}" token ${record.tokenPrefix}…`,
  );

  return NextResponse.json({
    valid: true,
    appId: app.id,
    bucketName: app.bucketName,
    minio: legacyMinioCredentials(),
  });
}
