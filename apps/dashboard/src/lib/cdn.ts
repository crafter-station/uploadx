import { createSign } from "node:crypto";

/**
 * CloudFront signed URLs (canned policy), for serving a private bucket through
 * a CDN. Configured with three env vars; when any is missing the dashboard
 * falls back to presigned storage URLs, which is what a self-hosted MinIO uses.
 *
 * - `CDN_URL` — distribution base URL, e.g. `https://d111111abcdef8.cloudfront.net`
 * - `CDN_KEY_PAIR_ID` — the CloudFront public key ID in the distribution's key group
 * - `CDN_PRIVATE_KEY` — the matching RSA private key: PEM, or the whole PEM base64-encoded
 */
export interface CdnConfig {
  baseUrl: string;
  keyPairId: string;
  privateKey: string;
}

export function cdnConfigFromEnv(): CdnConfig | null {
  const baseUrl = process.env.CDN_URL;
  const keyPairId = process.env.CDN_KEY_PAIR_ID;
  const privateKey = process.env.CDN_PRIVATE_KEY;
  if (!baseUrl || !keyPairId || !privateKey) return null;
  return { baseUrl: baseUrl.replace(/\/$/, ""), keyPairId, privateKey: decodePem(privateKey) };
}

/**
 * Accepts the PEM as is, flattened onto one line with literal "\n", or
 * base64-encoded whole. Base64 is the safe form: some env editors turn "\n"
 * back into line breaks and split the key into separate variables.
 */
function decodePem(value: string): string {
  const trimmed = value.trim();
  if (trimmed.includes("-----BEGIN")) return trimmed.replace(/\\n/g, "\n");
  return Buffer.from(trimmed, "base64").toString("utf8");
}

/** CloudFront's URL-safe base64: `+` → `-`, `=` → `_`, `/` → `~`. */
function cloudfrontBase64(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/=/g, "_").replace(/\//g, "~");
}

/** Encode each path segment of an object name, keeping the slashes. */
export function encodeObjectPath(objectName: string): string {
  return objectName.split("/").map(encodeURIComponent).join("/");
}

/**
 * Sign a URL for one object. The expiry is rounded up to the next full hour,
 * so the same object gets the same URL for up to an hour and browsers and the
 * CDN can cache it.
 */
export function signCdnUrl(cdn: CdnConfig, objectName: string, expiresInSeconds: number): string {
  const resource = `${cdn.baseUrl}/${encodeObjectPath(objectName)}`;
  const earliest = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const expires = Math.ceil(earliest / 3600) * 3600;

  const policy = JSON.stringify({
    Statement: [{ Resource: resource, Condition: { DateLessThan: { "AWS:EpochTime": expires } } }],
  });
  const signature = createSign("RSA-SHA1").update(policy).sign(cdn.privateKey);

  // Built by hand: URLSearchParams would escape the `~` CloudFront's base64 uses.
  return `${resource}?Expires=${expires}&Signature=${cloudfrontBase64(signature)}&Key-Pair-Id=${encodeURIComponent(cdn.keyPairId)}`;
}
