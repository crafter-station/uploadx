import type { Client } from "minio";
import {
  createMinioClient,
  ensureBucket,
  generatePresignedGetUrl,
  generatePresignedPutUrl,
  verifyObjectExists,
} from "../minio/client";
import type { MinioConfig, UploadxConfig } from "../shared/types";
import {
  getHostedConfig,
  missingConfigError,
  readDirectConfigFromEnv,
  resolveBucket,
} from "./config";

/** What the store knows about one object. */
export interface ObjectInfo {
  size: number;
  etag: string;
  contentType: string;
}

/** A file about to be uploaded. */
export interface UploadTarget {
  key: string;
  size: number;
  type: string;
}

/**
 * The storage operations the SDK needs, independent of where the bytes live.
 *
 * - `direct` — the SDK holds credentials for an S3-compatible store (self-hosted
 *   MinIO, AWS S3, …) and signs URLs itself.
 * - `hosted` — the SDK holds only an `UPLOADX_TOKEN`; the UploadX dashboard signs
 *   URLs for the token's app. No storage credentials ever reach the SDK.
 */
export interface StorageBackend {
  readonly mode: "direct" | "hosted";
  /** Make sure uploads have somewhere to land (direct mode creates the bucket). */
  prepare(): Promise<void>;
  /** Presigned PUT URLs, one per target, in order. */
  presignUpload(targets: UploadTarget[]): Promise<string[]>;
  /** Short-lived download URLs, one per key, in order. */
  presignDownload(keys: string[], expiresIn?: number): Promise<string[]>;
  /** Object metadata, one entry per key, in order; null where the object is missing. */
  stat(keys: string[]): Promise<Array<ObjectInfo | null>>;
}

/** A direct connection, with the raw client exposed for streaming and listing. */
export interface DirectStorage extends StorageBackend {
  readonly mode: "direct";
  readonly client: Client;
  readonly bucket: string;
  readonly config: MinioConfig;
}

/** A connection through the UploadX dashboard; holds a token, never storage credentials. */
export interface HostedStorage extends StorageBackend {
  readonly mode: "hosted";
}

/** Either kind of backend; narrow on `mode`. */
export type Storage = DirectStorage | HostedStorage;

const UPLOAD_URL_TTL_SECONDS = 3600;
const DOWNLOAD_URL_TTL_SECONDS = 3600;

export function createDirectStorage(config: MinioConfig): DirectStorage {
  const client = createMinioClient(config);
  const bucket = resolveBucket(config);

  return {
    mode: "direct",
    client,
    bucket,
    config,
    prepare: () => ensureBucket(client, bucket, config.region),
    presignUpload: (targets) =>
      Promise.all(
        targets.map((t) => generatePresignedPutUrl(client, bucket, t.key, UPLOAD_URL_TTL_SECONDS)),
      ),
    presignDownload: (keys, expiresIn = DOWNLOAD_URL_TTL_SECONDS) =>
      Promise.all(keys.map((key) => generatePresignedGetUrl(client, bucket, key, expiresIn))),
    stat: (keys) => Promise.all(keys.map((key) => verifyObjectExists(client, bucket, key))),
  };
}

/** How long one dashboard request may take before the SDK gives up. */
const HOSTED_TIMEOUT_MS = 30_000;

export function createHostedStorage(hosted: { token: string; url: string }): HostedStorage {
  async function call<T>(body: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${hosted.url}/api/storage`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hosted.token}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(HOSTED_TIMEOUT_MS),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`UploadX storage request failed: ${res.status} ${res.statusText} ${text}`);
    }
    return (await res.json()) as T;
  }

  return {
    mode: "hosted",
    // The dashboard provisions storage when the app is created.
    prepare: async () => {},
    presignUpload: async (targets) => {
      if (targets.length === 0) return [];
      const { urls } = await call<{ urls: string[] }>({ action: "presign-upload", files: targets });
      return urls;
    },
    presignDownload: async (keys, expiresIn) => {
      if (keys.length === 0) return [];
      const { urls } = await call<{ urls: string[] }>({
        action: "presign-download",
        keys,
        expiresIn,
      });
      return urls;
    },
    stat: async (keys) => {
      if (keys.length === 0) return [];
      const { objects } = await call<{ objects: Array<ObjectInfo | null> }>({
        action: "stat",
        keys,
      });
      return objects;
    },
  };
}

/**
 * Pick the storage backend for this process.
 *
 * Priority:
 * 1. Explicit `config.minio` passed in code (direct)
 * 2. `MINIO_*` env vars (direct)
 * 3. `UPLOADX_TOKEN` + `UPLOADX_URL` (hosted)
 */
export function resolveStorage(config?: UploadxConfig): Storage {
  const direct = config?.minio ?? readDirectConfigFromEnv();
  if (direct) return createDirectStorage(direct);

  const hosted = getHostedConfig();
  if (hosted) return createHostedStorage(hosted);

  throw missingConfigError();
}
