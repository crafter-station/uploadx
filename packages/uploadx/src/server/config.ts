import type { MinioConfig } from "../shared/types";

const MISSING_CONFIG =
  "Storage configuration is required. Provide it via createRouteHandler config, " +
  "set MINIO_ENDPOINT/MINIO_ACCESS_KEY/MINIO_SECRET_KEY environment variables, " +
  "or set UPLOADX_TOKEN + UPLOADX_URL for hosted mode.";

/**
 * Read a direct storage connection (MinIO, AWS S3 or any S3-compatible store)
 * from `MINIO_*` environment variables, or null when they are not set.
 */
export function readDirectConfigFromEnv(): MinioConfig | null {
  const endPoint = process.env.MINIO_ENDPOINT;
  const accessKey = process.env.MINIO_ACCESS_KEY;
  const secretKey = process.env.MINIO_SECRET_KEY;

  if (!endPoint || !accessKey || !secretKey) return null;

  return {
    endPoint,
    port: process.env.MINIO_PORT ? Number(process.env.MINIO_PORT) : undefined,
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey,
    secretKey,
    bucket: process.env.MINIO_BUCKET,
    region: process.env.MINIO_REGION || undefined,
    pathStyle: process.env.MINIO_PATH_STYLE ? process.env.MINIO_PATH_STYLE === "true" : undefined,
  };
}

/**
 * Resolve a direct storage connection from explicit config or environment variables.
 * Explicit config takes precedence over env vars. Throws when neither is set.
 */
export function resolveMinioConfig(explicit?: MinioConfig): MinioConfig {
  if (explicit) return explicit;
  const fromEnv = readDirectConfigFromEnv();
  if (!fromEnv) throw new Error(MISSING_CONFIG);
  return fromEnv;
}

/**
 * Hosted-mode settings (`UPLOADX_TOKEN` + `UPLOADX_URL`), or null when not set.
 * The URL has any trailing slash stripped.
 *
 * In hosted mode the SDK never holds storage credentials: every storage
 * operation is a request to the UploadX dashboard, scoped to the token's app.
 */
export function getHostedConfig(): { token: string; url: string } | null {
  const token = process.env.UPLOADX_TOKEN;
  const url = process.env.UPLOADX_URL;
  if (!token || !url) return null;
  return { token, url: url.replace(/\/$/, "") };
}

/** The error thrown when no storage configuration of any kind is available. */
export function missingConfigError(): Error {
  return new Error(MISSING_CONFIG);
}

/** Resolve the bucket name from config or env, defaulting to "uploadx". */
export function resolveBucket(config?: MinioConfig): string {
  return config?.bucket ?? process.env.MINIO_BUCKET ?? "uploadx";
}
