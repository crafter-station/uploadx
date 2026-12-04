import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  GITHUB_URL,
  GitHubIcon,
  Wordmark,
} from "@/components/site/brand";
import { CodeTabs, InstallCommand } from "@/components/site/code-block";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "UploadX — open-source file uploads for Next.js",
  description:
    "An open-source, self-hostable alternative to UploadThing. A typed file router, React components and a CLI, with files stored in MinIO or AWS S3.",
};

const INSTALL = "npm install @uploadx-sdk/core @uploadx-sdk/react";

const HERO_FILES = [
  {
    filename: "src/lib/uploadx.ts",
    code: `import {
  createUploadx,
  UploadxError,
  type FileRouter,
} from "@uploadx-sdk/core/server";

const f = createUploadx();

export const fileRouter = {
  avatar: f({ image: { maxFileSize: "4MB", maxFileCount: 1 } })
    .middleware(async ({ req }) => {
      // Runs on your server before any upload starts
      const userId = await getUserId(req); // your auth
      if (!userId) throw new UploadxError("UNAUTHORIZED");
      return { userId };
    })
    .onUploadComplete(({ metadata, file }) => {
      return { uploadedBy: metadata.userId, key: file.key };
    }),
} satisfies FileRouter;

export type AppFileRouter = typeof fileRouter;`,
  },
  {
    filename: "src/app/api/uploadx/route.ts",
    code: `import { createNextRouteHandler } from "@uploadx-sdk/core/next";
import { fileRouter } from "@/lib/uploadx";

export const { GET, POST } = createNextRouteHandler({
  router: fileRouter,
});`,
  },
  {
    filename: "src/app/settings/avatar.tsx",
    code: `"use client";

import { generateUploadDropzone } from "@uploadx-sdk/react";
import type { AppFileRouter } from "@/lib/uploadx";

const UploadDropzone = generateUploadDropzone<AppFileRouter>();

export function AvatarUpload() {
  return (
    <UploadDropzone
      endpoint="avatar"
      onClientUploadComplete={([file]) => {
        console.log("Stored as", file.key);
      }}
    />
  );
}`,
  },
  {
    filename: ".env.local",
    code: `UPLOADX_TOKEN=upx_live_your_token_here
UPLOADX_URL=https://uploadx.crafter.run`,
  },
];

const FLOW = [
  {
    title: "Your server says yes",
    body: "The client asks your route for an upload. Your middleware runs, the file type, size and count are checked against the route, and UploadX answers with presigned PUT URLs.",
  },
  {
    title: "The browser uploads to storage",
    body: "Files go straight from the browser to the bucket, with progress events along the way. The bytes never pass through your Next.js server.",
  },
  {
    title: "Your server finishes the job",
    body: "UploadX confirms each object exists in storage, then runs onUploadComplete. Whatever it returns is sent back to the client as serverData.",
  },
];

const PACKAGES = [
  {
    name: "@uploadx-sdk/core",
    version: "0.4.0",
    body: "File router, Next.js route handlers, the server-side UploadxAPI and the uploadFiles client.",
  },
  {
    name: "@uploadx-sdk/react",
    version: "0.2.2",
    body: "UploadButton, UploadDropzone and the useUploadX hook, typed against your router.",
  },
  {
    name: "@uploadx-sdk/cli",
    version: "0.1.2",
    body: "The uploadx command: apps, API tokens and files from a terminal or CI.",
  },
];

function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/80 backdrop-blur-md dark:border-zinc-800/70 dark:bg-[#0a0a0a]/80">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
        <div className="flex items-center gap-8">
          <Wordmark />
          <nav className="hidden items-center gap-6 text-sm text-zinc-600 sm:flex dark:text-zinc-400">
            <Link href="/docs" className="transition hover:text-zinc-950 dark:hover:text-white">
              Docs
            </Link>
            <a href="/docs/api" className="transition hover:text-zinc-950 dark:hover:text-white">
              API reference
            </a>
          </nav>
        </div>
        <div className="flex items-center gap-1">
          <Link
            href="/docs"
            className="px-2 text-sm text-zinc-600 transition hover:text-zinc-950 sm:hidden dark:text-zinc-400 dark:hover:text-white"
          >
            Docs
          </Link>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="UploadX on GitHub"
            className="rounded-md p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <GitHubIcon className="h-[18px] w-[18px]" />
          </a>
          <ThemeToggle />
          <Link
            href="/dashboard"
            className="ml-2 rounded-lg bg-zinc-950 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,rgb(0_0_0/0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgb(0_0_0/0.04)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_30%_0%,black,transparent)] dark:[background-image:linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)]"
      />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 pt-16 pb-20 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14 lg:pt-24 lg:pb-28">
        <div className="min-w-0">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
            Open source, MIT licensed
            <ArrowRightIcon className="h-3 w-3" />
          </a>
          <h1 className="mt-6 text-[2.6rem] leading-[1.05] font-semibold tracking-[-0.035em] text-balance text-zinc-950 sm:text-5xl lg:text-[3.5rem] dark:text-white">
            File uploads for Next.js, on storage you control.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-pretty text-zinc-600 sm:text-lg dark:text-zinc-400">
            UploadX is a self-hostable alternative to UploadThing. Declare a typed file router on
            your server, drop a React component on the client, and keep every file in your own MinIO
            or AWS S3 bucket.
          </p>
          <div className="mt-8">
            <InstallCommand command={INSTALL} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Get started
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-100 dark:hover:bg-zinc-900"
            >
              <GitHubIcon className="h-4 w-4" />
              GitHub
            </a>
            <Link
              href="/dashboard"
              className="px-2 text-sm font-medium text-zinc-600 transition hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              Open the dashboard
            </Link>
          </div>
        </div>

        <div className="relative min-w-0">
          <div
            aria-hidden="true"
            className="absolute -inset-x-6 -inset-y-8 -z-10 rounded-[2rem] bg-[radial-gradient(60%_50%_at_70%_30%,rgb(239_68_68/0.10),transparent)] dark:bg-[radial-gradient(60%_50%_at_70%_30%,rgb(239_68_68/0.14),transparent)]"
          />
          <CodeTabs
            files={HERO_FILES}
            className="bg-white shadow-[0_24px_60px_-24px_rgb(24_24_27/0.25)] dark:bg-zinc-950 dark:shadow-[0_24px_60px_-24px_rgb(0_0_0/0.8)]"
          />
        </div>
      </div>
    </section>
  );
}

function Flow() {
  return (
    <section className="border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-6 lg:py-24">
        <div className="max-w-2xl">
          <p className="font-mono text-xs text-red-600 dark:text-red-400">How an upload works</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-balance text-zinc-950 sm:text-4xl dark:text-white">
            Your server decides. Storage does the heavy lifting.
          </h2>
        </div>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200 md:grid-cols-3 dark:border-zinc-800 dark:bg-zinc-800">
          {FLOW.map((step, i) => (
            <li key={step.title} className="bg-white p-6 sm:p-7 dark:bg-[#0a0a0a]">
              <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500">0{i + 1}</span>
              <h3 className="mt-3 font-medium text-zinc-950 dark:text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Card({
  className = "",
  title,
  children,
  visual,
}: {
  className?: string;
  title: string;
  children: React.ReactNode;
  visual?: React.ReactNode;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col rounded-2xl border border-zinc-200 bg-zinc-50/60 p-6 sm:p-7 dark:border-zinc-800 dark:bg-zinc-900/40 ${className}`}
    >
      <h3 className="font-medium text-zinc-950 dark:text-white">{title}</h3>
      <div className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        {children}
      </div>
      {visual ? <div className="mt-6 flex-1">{visual}</div> : null}
    </div>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded border border-zinc-200 bg-white px-1 py-px font-mono text-[0.85em] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
      {children}
    </code>
  );
}

function EnvPanel({ label, lines }: { label: string; lines: [string, string][] }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="border-b border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        {label}
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[12.5px] leading-[1.8]">
        {lines.map(([k, v]) => (
          <div key={k}>
            <span style={{ color: "var(--sh-property)" }}>{k}</span>
            <span style={{ color: "var(--sh-sign)" }}>=</span>
            <span style={{ color: "var(--sh-string)" }}>{v}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}

function DropzoneMock() {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 px-4 py-6 text-center dark:border-zinc-700">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="h-6 w-6 text-zinc-400"
        >
          <path d="M12 16V4m0 0-4 4m4-4 4 4" />
          <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Drop images here</p>
      </div>
      <div className="mt-4 flex items-center gap-3 text-xs">
        <span className="truncate font-mono text-zinc-600 dark:text-zinc-300">team-photo.png</span>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div className="h-full w-[68%] rounded-full bg-red-500" />
        </div>
        <span className="font-mono text-zinc-400 tabular-nums">68%</span>
      </div>
    </div>
  );
}

function Terminal({ lines }: { lines: { cmd: string; note?: string }[] }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <pre className="overflow-x-auto px-4 py-3.5 font-mono break-words whitespace-pre-wrap text-[12.5px] leading-[1.9] text-zinc-800 dark:text-zinc-200">
        {lines.map((l) => (
          <div key={l.cmd}>
            {l.note ? <div className="text-zinc-400 dark:text-zinc-500"># {l.note}</div> : null}
            <span className="select-none text-zinc-400 dark:text-zinc-600">$ </span>
            {l.cmd}
          </div>
        ))}
      </pre>
    </div>
  );
}

function Features() {
  return (
    <section className="border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-6 lg:py-24">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-end">
          <div>
            <p className="font-mono text-xs text-red-600 dark:text-red-400">What you get</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-balance text-zinc-950 sm:text-4xl dark:text-white">
              The whole upload path, from button to bucket.
            </h2>
          </div>
          <p className="max-w-md text-zinc-600 lg:justify-self-end dark:text-zinc-400">
            Use the hosted instance with a single token, or run everything yourself. The code in
            your app is the same either way.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-6">
          <Card
            className="lg:col-span-4"
            title="Hosted or self-hosted, same code"
            visual={
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <EnvPanel
                  label="Hosted"
                  lines={[
                    ["UPLOADX_TOKEN", "upx_live_…"],
                    ["UPLOADX_URL", "https://uploadx.crafter.run"],
                  ]}
                />
                <EnvPanel
                  label="Direct (MinIO or S3-compatible)"
                  lines={[
                    ["MINIO_ENDPOINT", "localhost"],
                    ["MINIO_ACCESS_KEY", "…"],
                    ["MINIO_SECRET_KEY", "…"],
                    ["MINIO_BUCKET", "uploads"],
                  ]}
                />
              </div>
            }
          >
            In hosted mode the SDK holds only an API token: the dashboard signs URLs for your app
            and storage credentials never reach your code. In direct mode the SDK talks to your own
            MinIO with <Mono>MINIO_*</Mono> variables.
          </Card>

          <Card
            className="lg:col-span-2"
            title="Private bucket, signed URLs"
            visual={
              <div className="space-y-2 font-mono text-[12px]">
                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                  <span className="text-zinc-600 dark:text-zinc-300">s3://bucket</span>
                  <span className="text-zinc-400">private</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                  <span className="text-zinc-600 dark:text-zinc-300">CloudFront</span>
                  <span className="text-red-600 dark:text-red-400">signed, expiring</span>
                </div>
              </div>
            }
          >
            On the hosted instance files sit in a private AWS S3 bucket, and downloads are served
            through CloudFront signed URLs that expire.
          </Card>

          <Card
            className="lg:col-span-3"
            title="React components with progress"
            visual={<DropzoneMock />}
          >
            <Mono>UploadButton</Mono> and <Mono>UploadDropzone</Mono> read each route&apos;s limits
            from your server and show upload progress. Need your own UI? The <Mono>useUploadX</Mono>{" "}
            hook gives you <Mono>startUpload</Mono>, progress and state.
          </Card>

          <Card
            className="lg:col-span-3"
            title="A CLI, and a skill for your coding agent"
            visual={
              <Terminal
                lines={[
                  { cmd: "uploadx files upload ./dist --recursive --prefix build/" },
                  { cmd: 'uploadx tokens create "CI" --output-env' },
                  {
                    cmd: "npx skills@latest add crafter-station/uploadx --skill=uploadx",
                    note: "teach Claude Code or Cursor the commands",
                  },
                ]}
              />
            }
          >
            Manage apps, tokens and files from a terminal or CI. The agent skill teaches coding
            agents the commands and when to hand <Mono>uploadx login</Mono> back to you.
          </Card>

          <Card className="lg:col-span-2" title="A typed file router">
            Each route declares file types, size and count limits, checked on your server before any
            URL is signed. What your middleware returns arrives typed in{" "}
            <Mono>onUploadComplete</Mono>.
          </Card>
          <Card className="lg:col-span-2" title="A dashboard for your team">
            Teams come from Clerk organizations. Create apps, mint and revoke API tokens, and browse
            every file an app has stored.
          </Card>
          <Card className="lg:col-span-2" title="A plain HTTP API">
            Everything the SDK does is an HTTP call you can make from any language. The{" "}
            <a
              href="/docs/api"
              className="text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900 dark:text-zinc-100 dark:decoration-zinc-700 dark:hover:decoration-zinc-100"
            >
              API reference
            </a>{" "}
            is generated from an OpenAPI document.
          </Card>
        </div>
      </div>
    </section>
  );
}

function Packages() {
  return (
    <section className="border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-5 py-20 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:py-24">
        <div>
          <p className="font-mono text-xs text-red-600 dark:text-red-400">On npm</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-balance text-zinc-950 dark:text-white">
            Three packages. Take what you need.
          </h2>
          <p className="mt-4 max-w-sm text-zinc-600 dark:text-zinc-400">
            The core SDK works on its own. Add the React package for components, and the CLI for
            scripts and CI.
          </p>
        </div>
        <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {PACKAGES.map((pkg) => (
            <li key={pkg.name}>
              <a
                href={`https://www.npmjs.com/package/${pkg.name}`}
                target="_blank"
                rel="noreferrer"
                className="group flex items-start justify-between gap-6 py-5 transition"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-sm font-medium text-zinc-950 dark:text-white">
                      {pkg.name}
                    </span>
                    <span className="font-mono text-xs text-zinc-400 tabular-nums">
                      v{pkg.version}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">{pkg.body}</p>
                </div>
                <ArrowUpRightIcon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-zinc-900 dark:group-hover:text-white" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-6 lg:py-24">
        <div className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-zinc-50 px-6 py-14 sm:px-12 dark:border-zinc-800 dark:bg-zinc-900/40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-red-500/10 blur-3xl"
          />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-balance text-zinc-950 sm:text-4xl dark:text-white">
                Add uploads to your app in three files.
              </h2>
              <p className="mt-4 text-zinc-600 dark:text-zinc-400">
                A router, a route handler and a component. The guide walks through each one.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Read the docs
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-900"
              >
                Open the dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const links = [
    { href: "/docs", label: "Docs" },
    { href: "/docs/api", label: "API reference" },
    { href: "/docs/migracion-s3", label: "S3 migration" },
    { href: "/dashboard", label: "Dashboard" },
    { href: GITHUB_URL, label: "GitHub", external: true },
  ];
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <Wordmark className="text-base" />
          <p className="text-sm text-zinc-500">
            Open-source file uploads for Next.js. MIT licensed.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-500">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              {...(l.external ? { target: "_blank", rel: "noreferrer" } : {})}
              className="transition hover:text-zinc-950 dark:hover:text-white"
            >
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-white font-sans text-zinc-950 dark:bg-[#0a0a0a] dark:text-white">
      <Header />
      <main>
        <Hero />
        <Flow />
        <Features />
        <Packages />
        <ClosingCta />
      </main>
      <Footer />
    </div>
  );
}
