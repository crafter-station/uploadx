import { deleteObject, deleteObjects, listObjects } from "../minio/client";
import type { UploadedFile, UploadxConfig } from "../shared/types";
import { generateObjectKey } from "../shared/utils";
import { getHostedConfig, resolveMinioConfig } from "./config";
import { type DirectStorage, type Storage, createDirectStorage, resolveStorage } from "./storage";

type UploadInput = { name: string; data: Buffer | ReadableStream | string; type?: string };

/**
 * Server-side API for managing files.
 *
 * ```ts
 * // Direct mode (MINIO_* env vars set):
 * const api = new UploadxAPI();
 *
 * // Hosted mode (UPLOADX_TOKEN + UPLOADX_URL):
 * const api = await UploadxAPI.create();
 *
 * const files = await api.listFiles();
 * await api.deleteFiles(["key1", "key2"]);
 * const url = await api.generateSignedURL("key1", 3600);
 * ```
 */
export class UploadxAPI {
  private storage: Storage;

  /** Direct mode only. Use `UploadxAPI.create()` for hosted mode. */
  constructor(config?: UploadxConfig) {
    this.storage = createDirectStorage(resolveMinioConfig(config?.minio));
  }

  /**
   * Factory that works in every mode: direct (explicit config or `MINIO_*`
   * env vars) or hosted (`UPLOADX_TOKEN` + `UPLOADX_URL`).
   */
  static async create(config?: UploadxConfig): Promise<UploadxAPI> {
    const api = Object.create(UploadxAPI.prototype) as UploadxAPI;
    api.storage = resolveStorage(config);
    return api;
  }

  /**
   * Upload files from the server side.
   * Returns metadata for each uploaded file.
   */
  async uploadFiles(files: UploadInput[]): Promise<UploadedFile[]> {
    const results =
      this.storage.mode === "direct"
        ? await uploadDirect(this.storage, files)
        : await this.uploadViaPresignedUrls(files);

    await registerFilesWithDashboard(results);
    return results;
  }

  private async uploadViaPresignedUrls(files: UploadInput[]): Promise<UploadedFile[]> {
    const results: UploadedFile[] = [];
    for (const file of files) {
      const key = generateObjectKey(file.name);
      const contentType = file.type ?? "application/octet-stream";
      const size =
        typeof file.data === "string"
          ? Buffer.byteLength(file.data)
          : file.data instanceof Buffer
            ? file.data.length
            : 0;

      const [putUrl] = await this.storage.presignUpload([{ key, size, type: contentType }]);
      const res = await fetch(
        putUrl as string,
        {
          method: "PUT",
          headers: { "Content-Type": contentType },
          body: file.data as RequestInit["body"],
          // Required by Node's fetch when the body is a stream.
          ...(file.data instanceof ReadableStream ? { duplex: "half" } : {}),
        } as RequestInit,
      );
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Failed to upload "${file.name}": ${res.status} ${res.statusText} ${text}`);
      }

      const [[stat], [url]] = await Promise.all([
        this.storage.stat([key]),
        this.storage.presignDownload([key]),
      ]);
      results.push({
        key,
        url: url as string,
        name: file.name,
        size: stat?.size ?? size,
        type: contentType,
      });
    }
    return results;
  }

  /** Delete one or more files by their object keys. */
  async deleteFiles(keys: string[]): Promise<void> {
    if (keys.length === 0) return;

    const hosted = getHostedConfig();
    if (hosted) {
      // Dashboard handles both DB and storage deletion
      const res = await fetch(`${hosted.url}/api/files`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hosted.token}`,
        },
        body: JSON.stringify({ keys }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Failed to delete files: ${res.status} ${res.statusText} ${text}`);
      }
      return;
    }

    if (this.storage.mode !== "direct") return;
    const { client, bucket } = this.storage;
    if (keys.length === 1 && keys[0]) {
      await deleteObject(client, bucket, keys[0]);
    } else if (keys.length > 1) {
      await deleteObjects(client, bucket, keys);
    }
  }

  /** List files in the bucket, optionally filtering by prefix. */
  async listFiles(prefix?: string): Promise<UploadedFile[]> {
    const hosted = getHostedConfig();
    if (hosted) {
      // Dashboard is source of truth — read from its DB
      const params = new URLSearchParams({ pageSize: "1000" });
      if (prefix) params.set("search", prefix);

      const res = await fetch(`${hosted.url}/api/files?${params}`, {
        headers: { Authorization: `Bearer ${hosted.token}` },
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Failed to list files: ${res.status} ${res.statusText} ${text}`);
      }

      const data = (await res.json()) as {
        files: Array<{ key: string; name: string; size: number; type: string }>;
      };

      const urls = await this.storage.presignDownload(data.files.map((f) => f.key));
      return data.files.map((file, i) => ({
        key: file.key,
        url: urls[i] as string,
        name: file.name,
        size: file.size,
        type: file.type,
      }));
    }

    if (this.storage.mode !== "direct") return [];
    const objects = await listObjects(this.storage.client, this.storage.bucket, prefix);
    const urls = await this.storage.presignDownload(objects.map((o) => o.name));
    return objects.map((obj, i) => ({
      key: obj.name,
      url: urls[i] as string,
      name: obj.name.split("/").pop() ?? obj.name,
      size: obj.size,
      type: "application/octet-stream",
    }));
  }

  /** Generate a short-lived download URL for a file. */
  async generateSignedURL(key: string, expiresIn = 3600): Promise<string> {
    const [url] = await this.storage.presignDownload([key], expiresIn);
    return url as string;
  }
}

/** Upload with the process's own storage credentials (direct mode). */
async function uploadDirect(storage: DirectStorage, files: UploadInput[]): Promise<UploadedFile[]> {
  const { client, bucket } = storage;
  await storage.prepare();

  const results: UploadedFile[] = [];
  for (const file of files) {
    const key = generateObjectKey(file.name);
    const contentType = file.type ?? "application/octet-stream";

    await client.putObject(bucket, key, file.data as Buffer, undefined, {
      "Content-Type": contentType,
    });

    const [url] = await storage.presignDownload([key]);
    const stat = await client.statObject(bucket, key);

    results.push({ key, url: url as string, name: file.name, size: stat.size, type: contentType });
  }
  return results;
}

/**
 * Register uploaded files with the Uploadx dashboard so they appear in the
 * file listing. Only runs in hosted mode (UPLOADX_TOKEN + UPLOADX_URL set).
 * Failures are logged but never throw — the upload itself already succeeded.
 */
async function registerFilesWithDashboard(files: UploadedFile[]): Promise<void> {
  if (files.length === 0) return;

  const hosted = getHostedConfig();
  if (!hosted) return;

  try {
    const res = await fetch(`${hosted.url}/api/files`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: hosted.token,
        files: files.map((f) => ({ key: f.key, name: f.name, size: f.size, type: f.type })),
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(
        `[uploadx] Failed to register files with dashboard: ${res.status} ${res.statusText} ${text}`,
      );
    }
  } catch (err) {
    console.error("[uploadx] Failed to register files with dashboard:", err);
  }
}
