import { Readable } from "node:stream";
import { getObject } from "../minio/client";
import type { UploadxConfig } from "../shared/types";
import { type DirectStorage, type HostedStorage, type Storage, resolveStorage } from "./storage";

const IMMUTABLE = "public, max-age=31536000, immutable";

function notFound(): Response {
  return new Response(JSON.stringify({ error: "File not found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Creates a handler that serves files by streaming them through the server.
 * Returns stable, permanent URLs (no expiry) — similar to UploadThing's
 * `ufs.sh` CDN URLs.
 *
 * In direct mode it reads from the store with its own credentials. In hosted
 * mode it asks the dashboard for a short-lived download URL and relays the
 * bytes, so the response is the same in both modes.
 *
 * ```ts
 * const serve = createFileServeHandler();
 * const response = await serve("path/to/file.png");
 * ```
 */
export function createFileServeHandler(config?: UploadxConfig) {
  let storage: Storage | undefined;
  const urls = new DownloadUrlCache();

  return async (key: string): Promise<Response> => {
    if (!key) {
      return new Response(JSON.stringify({ error: "Missing file key" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    storage ??= resolveStorage(config);
    return storage.mode === "direct" ? serveDirect(storage, key) : serveHosted(storage, urls, key);
  };
}

async function serveDirect(direct: DirectStorage, key: string): Promise<Response> {
  const [stat] = await direct.stat([key]);
  if (!stat) return notFound();

  const nodeStream = await getObject(direct.client, direct.bucket, key);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

  return new Response(webStream, {
    status: 200,
    headers: {
      "Content-Type": stat.contentType,
      "Content-Length": String(stat.size),
      ETag: stat.etag,
      "Cache-Control": IMMUTABLE,
      "Content-Disposition": "inline",
    },
  });
}

/** Signed URLs are requested for an hour and reused for most of it. */
const URL_TTL_SECONDS = 3600;
const URL_REUSE_MS = 45 * 60 * 1000;
const URL_CACHE_MAX = 1000;

/**
 * Remembers recent download URLs so serving a popular file does not cost a
 * dashboard round trip each time. Bounded; evicts the oldest entry when full.
 */
class DownloadUrlCache {
  private entries = new Map<string, { url: string; until: number }>();

  get(key: string): string | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (hit.until < Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return hit.url;
  }

  set(key: string, url: string): void {
    if (this.entries.size >= URL_CACHE_MAX) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, { url, until: Date.now() + URL_REUSE_MS });
  }

  delete(key: string): void {
    this.entries.delete(key);
  }
}

async function serveHosted(
  storage: HostedStorage,
  cache: DownloadUrlCache,
  key: string,
): Promise<Response> {
  let url = cache.get(key);
  if (!url) {
    [url] = await storage.presignDownload([key], URL_TTL_SECONDS);
    if (!url) return notFound();
    cache.set(key, url);
  }

  const upstream = await fetch(url);
  // A private bucket answers 403 for a missing key, so both mean "not found".
  if (upstream.status === 403 || upstream.status === 404) {
    cache.delete(key);
    await upstream.body?.cancel();
    return notFound();
  }
  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    return new Response(JSON.stringify({ error: "Storage unavailable" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  const headers = new Headers({
    "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
    "Cache-Control": IMMUTABLE,
    "Content-Disposition": "inline",
  });
  const length = upstream.headers.get("content-length");
  if (length) headers.set("Content-Length", length);
  const etag = upstream.headers.get("etag");
  if (etag) headers.set("ETag", etag);

  return new Response(upstream.body, { status: 200, headers });
}
