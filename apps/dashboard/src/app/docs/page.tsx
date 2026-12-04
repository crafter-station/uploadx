"use client";

import { DocShell, NextPageLink, PageHeader, actionClass } from "@/components/docs/doc-shell";
import { ArrowUpRightIcon, GITHUB_URL, GitHubIcon } from "@/components/site/brand";
import { CodeBlock, useCopy } from "@/components/site/code-block";
import type { ReactNode } from "react";

// ── Building blocks ─────────────────────────────────────────────────────────

function C({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-px font-mono text-[0.85em] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
      {children}
    </code>
  );
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="font-medium text-zinc-950 underline decoration-zinc-300 underline-offset-[3px] transition hover:decoration-red-500 dark:text-white dark:decoration-zinc-700 dark:hover:decoration-red-400"
    >
      {children}
    </a>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="my-4 leading-7">{children}</p>;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 pt-4 pb-8 lg:scroll-mt-8">
      <h2 className="group/h flex items-center gap-2 text-2xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
        <a href={`#${id}`}>{title}</a>
        <a
          href={`#${id}`}
          aria-label={`Link to ${title}`}
          className="font-normal text-zinc-300 opacity-0 transition group-hover/h:opacity-100 focus-visible:opacity-100 dark:text-zinc-600"
        >
          #
        </a>
      </h2>
      <div className="text-[15px] text-zinc-600 dark:text-zinc-400">{children}</div>
    </section>
  );
}

function H3({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-8 mb-2 text-lg font-semibold tracking-[-0.01em] text-zinc-950 dark:text-white">
      {children}
    </h3>
  );
}

function Callout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="my-6 flex gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900/50">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="mt-0.5 h-4 w-4 shrink-0 text-red-500"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4M12 8h.01" />
      </svg>
      <div>
        <p className="font-medium text-zinc-950 dark:text-white">{title}</p>
        <div className="mt-1 leading-6 text-zinc-600 dark:text-zinc-400">{children}</div>
      </div>
    </div>
  );
}

function Card({ href, title, children }: { href: string; title: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="group block rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
    >
      <p className="text-sm font-medium text-zinc-950 dark:text-white">{title}</p>
      <p className="mt-1 text-sm leading-6 text-zinc-500 dark:text-zinc-400">{children}</p>
    </a>
  );
}

// ── Full page as Markdown (used by the "Copy page" button) ──────────────────

const PAGE_MARKDOWN = `# Getting Started

Integrate file uploads into your Next.js app in minutes.

UploadX is an open-source, self-hostable alternative to UploadThing. You declare a file router on
your server, mount it as a route handler, and render a React component on the client. Files go
straight from the browser to storage — MinIO or AWS S3 — through presigned URLs.

## 1. Installation

Install the SDK and React components in your Next.js project:

\`\`\`bash
bun add @uploadx-sdk/core @uploadx-sdk/react
\`\`\`

Or with npm / pnpm:

\`\`\`bash
npm install @uploadx-sdk/core @uploadx-sdk/react
\`\`\`

## 2. Environment Setup

Create a \`.env.local\` file with your API token and the dashboard URL. You can generate a token
from the **Tokens** page of your app.

\`\`\`bash
# .env.local
UPLOADX_TOKEN=upx_live_your_token_here
UPLOADX_URL=https://uploadx.crafter.run
\`\`\`

That's it — no MinIO or storage configuration needed. In this hosted mode the SDK never receives
storage credentials: the dashboard signs upload and download URLs for the token's app only.

### Self-hosting

To talk to your own MinIO (or another S3-compatible store) directly, set the \`MINIO_*\`
variables instead. When they are present the SDK uses them rather than the hosted mode.

\`\`\`bash
# .env.local
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_USE_SSL=false
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=uploadx
\`\`\`

## 3. Define a File Router

A **File Router** declares what files your app accepts. Each route specifies file types, size
limits, and what happens after upload.

\`\`\`ts
// src/lib/uploadx.ts
import { createUploadx } from "@uploadx-sdk/core/server";
import type { FileRouter } from "@uploadx-sdk/core/server";

const f = createUploadx();

export const fileRouter = {
  // Accept up to 5 images, max 4MB each
  imageUploader: f({ image: { maxFileSize: "4MB", maxFileCount: 5 } })
    .middleware(({ req }) => {
      // Run server-side logic (auth, etc.)
      // Return metadata accessible in onUploadComplete
      return { userId: "user_123" };
    })
    .onUploadComplete(({ metadata, file }) => {
      console.log("Upload by", metadata.userId, ":", file.name);
      return { uploadedBy: metadata.userId };
    }),

  // Accept any file type up to 16MB
  fileUploader: f({ blob: { maxFileSize: "16MB" } })
    .onUploadComplete(({ file }) => {
      console.log("File uploaded:", file.name, file.size);
    }),
} satisfies FileRouter;

export type AppFileRouter = typeof fileRouter;
\`\`\`

**File types:** \`image\`, \`video\`, \`audio\`, \`pdf\`, \`text\`, \`blob\` (any). Size limits:
\`"4MB"\`, \`"512KB"\`, \`"1GB"\`.

## 4. Create the Route Handler

Expose the file router as a Next.js API route. This handles presigned URL generation and upload
completion.

\`\`\`ts
// src/app/api/uploadx/route.ts
import { createNextRouteHandler } from "@uploadx-sdk/core/next";
import { fileRouter } from "@/lib/uploadx";

export const { GET, POST } = createNextRouteHandler({
  router: fileRouter,
});
\`\`\`

## 5. File Serving (Public URLs)

Serve uploaded files through permanent, public URLs — no expiring presigned links. Mount a
catch-all route that streams files directly from storage:

\`\`\`ts
// src/app/api/uploadx/f/[...key]/route.ts
import { createNextFileServeHandler } from "@uploadx-sdk/core/next";

export const { GET } = createNextFileServeHandler();
\`\`\`

Files are now accessible at stable URLs that never expire:

\`\`\`tsx
// Use in <img> tags, links, or anywhere you need a permanent URL
<img src="/api/uploadx/f/abc123-photo.png" />

// Or build the URL from a file key
const publicUrl = \`/api/uploadx/f/\${file.key}\`;
\`\`\`

The handler sets proper \`Content-Type\`, \`ETag\`, and \`Cache-Control\` headers automatically.
Images display inline, PDFs render in the browser, and other files are served with their original
content type.

## 6. React Components

Generate upload components bound to your file router:

\`\`\`ts
// src/lib/uploadx-components.ts
import { generateUploadButton, generateUploadDropzone } from "@uploadx-sdk/react";
import type { AppFileRouter } from "./uploadx";

export const UploadButton = generateUploadButton<AppFileRouter>();
export const UploadDropzone = generateUploadDropzone<AppFileRouter>();
\`\`\`

Then use them in any client component:

\`\`\`tsx
// src/app/page.tsx
"use client";

import { UploadDropzone } from "@/lib/uploadx-components";

export default function Home() {
  return (
    <UploadDropzone
      endpoint="imageUploader"
      onClientUploadComplete={(files) => {
        console.log("Uploaded:", files);
      }}
      onUploadError={(error) => {
        console.error("Error:", error);
      }}
    />
  );
}
\`\`\`

**UploadButton** renders a simple button with a hidden file input. **UploadDropzone** renders a
drag-and-drop zone with a progress bar.

## 7. useUploadX Hook

For full control, use the hook directly instead of the pre-built components. The first argument is
the route name, typed against your router:

\`\`\`tsx
"use client";

import { useUploadX } from "@uploadx-sdk/react";
import type { AppFileRouter } from "@/lib/uploadx";

export function CustomUploader() {
  const { startUpload, isUploading, progress } = useUploadX<AppFileRouter>("imageUploader", {
    onClientUploadComplete: (files) => {
      console.log("Done:", files);
    },
  });

  return (
    <div>
      <input
        type="file"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          await startUpload(files);
        }}
      />
      {isUploading && <p>Uploading... {progress}%</p>}
    </div>
  );
}
\`\`\`

The hook returns: \`startUpload\`, \`isUploading\`, \`progress\` (0-100), and \`routeConfig\` (file
type constraints).

## 8. Server-side API

Use **UploadxAPI** on the server to list, delete, or generate download URLs for files:

\`\`\`ts
import { UploadxAPI } from "@uploadx-sdk/core/server";

// Create instance (auto-fetches config from dashboard via token)
const api = await UploadxAPI.create();

// List all files in the bucket
const files = await api.listFiles();

// Generate a signed download URL (valid 1 hour)
const url = await api.generateSignedURL("file-key", 3600);

// Delete files
await api.deleteFiles(["file-key-1", "file-key-2"]);
\`\`\`

Example: create an API route for file management in your app:

\`\`\`ts
// src/app/api/files/route.ts
import { NextResponse } from "next/server";
import { UploadxAPI } from "@uploadx-sdk/core/server";

let api: UploadxAPI | null = null;
async function getApi() {
  if (!api) api = await UploadxAPI.create();
  return api;
}

export async function GET() {
  const files = await (await getApi()).listFiles();
  return NextResponse.json(files);
}

export async function DELETE(request: Request) {
  const { keys } = await request.json();
  await (await getApi()).deleteFiles(keys);
  return NextResponse.json({ ok: true });
}
\`\`\`

## 9. HTTP API

Everything the SDK does goes through a plain HTTP API you can call yourself — from a backend, a
script, or any language without an UploadX SDK. Authenticate with an API token as a Bearer header:

\`\`\`bash
# List files for the app the token belongs to
curl https://uploadx.crafter.run/api/files \\
  -H "Authorization: Bearer $UPLOADX_TOKEN"

# Delete files by storage key
curl -X DELETE https://uploadx.crafter.run/api/files \\
  -H "Authorization: Bearer $UPLOADX_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"keys":["1712345678901-photo.png"]}'
\`\`\`

The full reference — every endpoint, schema, and response, with a built-in request playground —
lives at [/docs/api](https://uploadx.crafter.run/docs/api). The OpenAPI document itself is served
from [/api/openapi](https://uploadx.crafter.run/api/openapi) if you want to generate a client from
it.

## 10. Command Line Interface

Everything in the dashboard can also be driven from a terminal. Install the CLI globally — the
command is \`uploadx\`:

\`\`\`bash
npm install -g @uploadx-sdk/cli
\`\`\`

Or run it without installing:

\`\`\`bash
npx @uploadx-sdk/cli --help
\`\`\`

Sign in once per machine. The CLI prints a code, you approve it in a browser — the browser does
not have to be on the same machine, so this works over SSH:

\`\`\`bash
uploadx login

# Point a project at an app, then upload
uploadx init
uploadx files upload ./dist --recursive --prefix build/
\`\`\`

Day-to-day commands:

\`\`\`bash
uploadx apps list                        # every app in your org
uploadx tokens create "CI" --output-env  # mint a token straight into .env.local
uploadx files list --search logo --json  # --json on any read command
uploadx files delete <key> --yes
\`\`\`

In CI there is no browser, so set \`UPLOADX_TOKEN\` to an app token instead — the same one the
SDK uses. That covers the \`files\` commands.

### Teaching a coding agent to use it

If you work with Claude Code, Cursor or another agent, install the UploadX skill. It teaches the
agent the commands, the two authentication modes, and the fact that \`uploadx login\` needs a
human — so it asks you instead of hanging on a device code:

\`\`\`bash
npx skills@latest add crafter-station/uploadx --skill=uploadx
\`\`\`

Add \`--global\` to install it for every project rather than just the current one.
`;

// ── Page actions ────────────────────────────────────────────────────────────

function CopyPageButton() {
  const { copied, copy } = useCopy(PAGE_MARKDOWN);

  return (
    <button
      type="button"
      onClick={copy}
      title="Copy the entire page as Markdown"
      className={actionClass}
    >
      <svg
        className="h-3.5 w-3.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {copied ? (
          <polyline points="20 6 9 17 4 12" />
        ) : (
          <>
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </>
        )}
      </svg>
      {copied ? "Copied" : "Copy page as Markdown"}
    </button>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function DocsPage() {
  return (
    <DocShell>
      <PageHeader
        eyebrow="Getting started"
        title="Add file uploads to your Next.js app"
        description="Declare a file router on your server, mount it as a route handler, and render a React component on the client. About ten minutes end to end."
        actions={
          <>
            <CopyPageButton />
            <a href="/docs/api" className={actionClass}>
              API reference
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" className={actionClass}>
              <GitHubIcon className="h-3.5 w-3.5" />
              GitHub
            </a>
          </>
        }
      />

      <div className="text-[15px] text-zinc-600 dark:text-zinc-400">
        <P>
          UploadX is an open-source, self-hostable alternative to UploadThing. Files go straight
          from the browser to storage (MinIO or AWS S3) through presigned URLs, while auth and
          validation run on your server. Use the hosted instance at{" "}
          <A href="https://uploadx.crafter.run">uploadx.crafter.run</A> with a single token, or
          point the SDK at your own MinIO.
        </P>
        <div className="my-8 grid gap-3 sm:grid-cols-2">
          <Card href="#installation" title="Quick start">
            Install the packages and set one environment variable.
          </Card>
          <Card href="#file-router" title="File router">
            Declare which files each route accepts and what runs after.
          </Card>
          <Card href="#react" title="React components">
            UploadButton, UploadDropzone and the useUploadX hook.
          </Card>
          <Card href="#cli" title="Command line">
            Apps, tokens and files from a terminal, CI or a coding agent.
          </Card>
        </div>
      </div>

      {/* ── Installation ─────────────────────────────────────────────── */}
      <Section id="installation" title="Installation">
        <P>Install the SDK and React components in your Next.js project:</P>
        <CodeBlock lang="bash" code="bun add @uploadx-sdk/core @uploadx-sdk/react" />
        <P>Or with npm / pnpm:</P>
        <CodeBlock lang="bash" code="npm install @uploadx-sdk/core @uploadx-sdk/react" />
      </Section>

      {/* ── Environment ──────────────────────────────────────────────── */}
      <Section id="env" title="Environment">
        <P>
          Create a <C>.env.local</C> file with your API token and the dashboard URL. You can
          generate a token from the{" "}
          <strong className="text-zinc-950 dark:text-white">Tokens</strong> page of your app.
        </P>
        <CodeBlock
          filename=".env.local"
          code={`UPLOADX_TOKEN=upx_live_your_token_here
UPLOADX_URL=https://uploadx.crafter.run`}
        />
        <P>
          That&apos;s it — no MinIO or storage configuration needed. In this hosted mode the SDK
          never receives storage credentials: the dashboard signs upload and download URLs for the
          token&apos;s app only.
        </P>
        <H3>Self-hosting</H3>
        <P>
          To talk to your own MinIO (or another S3-compatible store) directly, set the{" "}
          <C>MINIO_*</C> variables instead. When they are present the SDK uses them rather than the
          hosted mode.
        </P>
        <CodeBlock
          filename=".env.local"
          code={`MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_USE_SSL=false
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=uploadx`}
        />
      </Section>

      {/* ── File Router ──────────────────────────────────────────────── */}
      <Section id="file-router" title="Define a file router">
        <P>
          A <strong className="text-zinc-950 dark:text-white">file router</strong> declares what
          files your app accepts. Each route specifies file types, size limits, and what happens
          after upload.
        </P>
        <CodeBlock
          filename="src/lib/uploadx.ts"
          code={`import { createUploadx } from "@uploadx-sdk/core/server";
import type { FileRouter } from "@uploadx-sdk/core/server";

const f = createUploadx();

export const fileRouter = {
  // Accept up to 5 images, max 4MB each
  imageUploader: f({ image: { maxFileSize: "4MB", maxFileCount: 5 } })
    .middleware(({ req }) => {
      // Run server-side logic (auth, etc.)
      // Return metadata accessible in onUploadComplete
      return { userId: "user_123" };
    })
    .onUploadComplete(({ metadata, file }) => {
      console.log("Upload by", metadata.userId, ":", file.name);
      return { uploadedBy: metadata.userId };
    }),

  // Accept any file type up to 16MB
  fileUploader: f({ blob: { maxFileSize: "16MB" } })
    .onUploadComplete(({ file }) => {
      console.log("File uploaded:", file.name, file.size);
    }),
} satisfies FileRouter;

export type AppFileRouter = typeof fileRouter;`}
        />
        <div className="my-6 overflow-hidden rounded-xl border border-zinc-200 text-sm dark:border-zinc-800">
          <table className="w-full text-left">
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <tr>
                <th className="w-32 bg-zinc-50 px-4 py-3 align-top font-medium text-zinc-950 dark:bg-zinc-900/60 dark:text-white">
                  File types
                </th>
                <td className="px-4 py-3 leading-7">
                  <C>image</C> <C>video</C> <C>audio</C> <C>pdf</C> <C>text</C> <C>blob</C> (any)
                </td>
              </tr>
              <tr>
                <th className="bg-zinc-50 px-4 py-3 align-top font-medium text-zinc-950 dark:bg-zinc-900/60 dark:text-white">
                  Size limits
                </th>
                <td className="px-4 py-3 leading-7">
                  <C>&quot;4MB&quot;</C> <C>&quot;512KB&quot;</C> <C>&quot;1GB&quot;</C>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      {/* ── Route Handler ────────────────────────────────────────────── */}
      <Section id="route-handler" title="Create the route handler">
        <P>
          Expose the file router as a Next.js API route. This handles presigned URL generation and
          upload completion.
        </P>
        <CodeBlock
          filename="src/app/api/uploadx/route.ts"
          code={`import { createNextRouteHandler } from "@uploadx-sdk/core/next";
import { fileRouter } from "@/lib/uploadx";

export const { GET, POST } = createNextRouteHandler({
  router: fileRouter,
});`}
        />
      </Section>

      {/* ── File Serving ─────────────────────────────────────────────── */}
      <Section id="file-serving" title="Serve files at public URLs">
        <P>
          Serve uploaded files through permanent, public URLs — no expiring presigned links. Mount a
          catch-all route that streams files directly from storage:
        </P>
        <CodeBlock
          filename="src/app/api/uploadx/f/[...key]/route.ts"
          code={`import { createNextFileServeHandler } from "@uploadx-sdk/core/next";

export const { GET } = createNextFileServeHandler();`}
        />
        <P>Files are now accessible at stable URLs that never expire:</P>
        <CodeBlock
          lang="tsx"
          code={`// Use in <img> tags, links, or anywhere you need a permanent URL
<img src="/api/uploadx/f/abc123-photo.png" />

// Or build the URL from a file key
const publicUrl = \`/api/uploadx/f/\${file.key}\`;`}
        />
        <P>
          The handler sets proper <C>Content-Type</C>, <C>ETag</C>, and <C>Cache-Control</C> headers
          automatically. Images display inline, PDFs render in the browser, and other files are
          served with their original content type.
        </P>
      </Section>

      {/* ── React Components ─────────────────────────────────────────── */}
      <Section id="react" title="React components">
        <P>Generate upload components bound to your file router:</P>
        <CodeBlock
          filename="src/lib/uploadx-components.ts"
          code={`import { generateUploadButton, generateUploadDropzone } from "@uploadx-sdk/react";
import type { AppFileRouter } from "./uploadx";

export const UploadButton = generateUploadButton<AppFileRouter>();
export const UploadDropzone = generateUploadDropzone<AppFileRouter>();`}
        />
        <P>Then use them in any client component:</P>
        <CodeBlock
          filename="src/app/page.tsx"
          code={`"use client";

import { UploadDropzone } from "@/lib/uploadx-components";

export default function Home() {
  return (
    <UploadDropzone
      endpoint="imageUploader"
      onClientUploadComplete={(files) => {
        console.log("Uploaded:", files);
      }}
      onUploadError={(error) => {
        console.error("Error:", error);
      }}
    />
  );
}`}
        />
        <P>
          <strong className="text-zinc-950 dark:text-white">UploadButton</strong> renders a simple
          button with a hidden file input.{" "}
          <strong className="text-zinc-950 dark:text-white">UploadDropzone</strong> renders a
          drag-and-drop zone with a progress bar.
        </P>
      </Section>

      {/* ── useUploadX Hook ──────────────────────────────────────────── */}
      <Section id="hook" title="useUploadX hook">
        <P>
          For full control, use the hook directly instead of the pre-built components. The first
          argument is the route name, typed against your router:
        </P>
        <CodeBlock
          filename="src/components/custom-uploader.tsx"
          code={`"use client";

import { useUploadX } from "@uploadx-sdk/react";
import type { AppFileRouter } from "@/lib/uploadx";

export function CustomUploader() {
  const { startUpload, isUploading, progress } = useUploadX<AppFileRouter>("imageUploader", {
    onClientUploadComplete: (files) => {
      console.log("Done:", files);
    },
  });

  return (
    <div>
      <input
        type="file"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          await startUpload(files);
        }}
      />
      {isUploading && <p>Uploading... {progress}%</p>}
    </div>
  );
}`}
        />
        <P>
          The hook returns <C>startUpload</C>, <C>isUploading</C>, <C>progress</C> (0-100), and{" "}
          <C>routeConfig</C> (file type constraints).
        </P>
      </Section>

      {/* ── Server API ───────────────────────────────────────────────── */}
      <Section id="server-api" title="Server-side API">
        <P>
          Use <C>UploadxAPI</C> on the server to list, delete, or generate download URLs for files:
        </P>
        <CodeBlock
          code={`import { UploadxAPI } from "@uploadx-sdk/core/server";

// Create instance (auto-fetches config from dashboard via token)
const api = await UploadxAPI.create();

// List all files in the bucket
const files = await api.listFiles();

// Generate a signed download URL (valid 1 hour)
const url = await api.generateSignedURL("file-key", 3600);

// Delete files
await api.deleteFiles(["file-key-1", "file-key-2"]);`}
        />
        <P>Example: create an API route for file management in your app:</P>
        <CodeBlock
          filename="src/app/api/files/route.ts"
          code={`import { NextResponse } from "next/server";
import { UploadxAPI } from "@uploadx-sdk/core/server";

let api: UploadxAPI | null = null;
async function getApi() {
  if (!api) api = await UploadxAPI.create();
  return api;
}

export async function GET() {
  const files = await (await getApi()).listFiles();
  return NextResponse.json(files);
}

export async function DELETE(request: Request) {
  const { keys } = await request.json();
  await (await getApi()).deleteFiles(keys);
  return NextResponse.json({ ok: true });
}`}
        />
      </Section>

      {/* ── HTTP API ─────────────────────────────────────────────────── */}
      <Section id="http-api" title="HTTP API">
        <P>
          Everything the SDK does goes through a plain HTTP API you can call yourself — from a
          backend, a script, or any language without an UploadX SDK. Authenticate with an API token
          as a Bearer header:
        </P>
        <CodeBlock
          lang="bash"
          code={`# List files for the app the token belongs to
curl https://uploadx.crafter.run/api/files \\
  -H "Authorization: Bearer $UPLOADX_TOKEN"

# Delete files by storage key
curl -X DELETE https://uploadx.crafter.run/api/files \\
  -H "Authorization: Bearer $UPLOADX_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"keys":["1712345678901-photo.png"]}'`}
        />
        <P>
          The full reference — every endpoint, schema, and response, with a built-in request
          playground — lives at <A href="/docs/api">/docs/api</A>. The OpenAPI document itself is
          served from <A href="/api/openapi">/api/openapi</A> if you want to generate a client from
          it.
        </P>
        <a
          href="/docs/api"
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          Open the API reference
          <ArrowUpRightIcon className="h-3.5 w-3.5" />
        </a>
      </Section>

      {/* ── CLI ──────────────────────────────────────────────────────── */}
      <Section id="cli" title="Command line interface">
        <P>
          Everything in the dashboard can also be driven from a terminal. Install the CLI globally —
          the command is <C>uploadx</C>:
        </P>
        <CodeBlock lang="bash" code="npm install -g @uploadx-sdk/cli" />
        <P>Or run it without installing:</P>
        <CodeBlock lang="bash" code="npx @uploadx-sdk/cli --help" />
        <P>
          Sign in once per machine. The CLI prints a code, you approve it in a browser — the browser
          does not have to be on the same machine, so this works over SSH:
        </P>
        <CodeBlock
          lang="bash"
          code={`uploadx login

# Point a project at an app, then upload
uploadx init
uploadx files upload ./dist --recursive --prefix build/`}
        />
        <P>Day-to-day commands:</P>
        <CodeBlock
          lang="bash"
          code={`uploadx apps list                        # every app in your org
uploadx tokens create "CI" --output-env  # mint a token straight into .env.local
uploadx files list --search logo --json  # --json on any read command
uploadx files delete <key> --yes`}
        />
        <Callout title="Running in CI">
          There is no browser in CI, so set <C>UPLOADX_TOKEN</C> to an app token instead — the same
          one the SDK uses. That covers the <C>files</C> commands.
        </Callout>

        <H3>Teaching a coding agent to use it</H3>
        <P>
          If you work with Claude Code, Cursor or another agent, install the UploadX skill. It
          teaches the agent the commands, the two authentication modes, and the fact that{" "}
          <C>uploadx login</C> needs a human — so it asks you instead of hanging on a device code:
        </P>
        <CodeBlock
          lang="bash"
          code="npx skills@latest add crafter-station/uploadx --skill=uploadx"
        />
        <P>
          Add <C>--global</C> to install it for every project rather than just the current one.
        </P>
      </Section>

      <div className="mt-6 grid gap-3 border-t border-zinc-200 pt-8 sm:grid-cols-2 dark:border-zinc-800">
        <div className="hidden sm:block" />
        <NextPageLink
          href="/docs/migracion-s3"
          label="Migración a S3"
          description="Moving hosted apps from MinIO to AWS S3 (in Spanish)."
        />
      </div>
      <p className="mt-10 text-sm text-zinc-500">
        Something unclear or wrong?{" "}
        <a
          href={`${GITHUB_URL}/issues`}
          target="_blank"
          rel="noreferrer"
          className="text-zinc-700 underline underline-offset-2 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
        >
          Open an issue on GitHub
        </a>
        .
      </p>
    </DocShell>
  );
}
