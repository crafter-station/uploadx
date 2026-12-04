import { readFile } from "node:fs/promises";
import path from "node:path";
import { Markdown, slugify } from "@/lib/markdown";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Migración de MinIO a AWS S3 — UploadX",
  description:
    "Plan de migración de UploadX de MinIO a AWS S3, app por app: qué tiene que hacer cada cliente, cómo se verifica y cómo se revierte.",
};

// The page and the download are the same file, so they can never disagree.
const MARKDOWN_PATH = "/docs/migracion-s3.md";

export default async function S3MigrationPage() {
  const source = await readFile(path.join(process.cwd(), "public", MARKDOWN_PATH), "utf8");
  const sections = [...source.matchAll(/^## (.+)$/gm)].map((m) => m[1]);

  return (
    <div className="flex gap-10">
      <aside className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-20 space-y-6">
          <nav className="space-y-1">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              En esta página
            </p>
            {sections.map((title) => (
              <a
                key={title}
                href={`#${slugify(title)}`}
                className="block rounded-md px-3 py-1.5 text-sm text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
              >
                {title}
              </a>
            ))}
          </nav>
          <DownloadLink />
        </div>
      </aside>

      <article className="min-w-0 max-w-3xl flex-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        <div className="mb-6 lg:hidden">
          <DownloadLink />
        </div>
        <Markdown source={source} />
      </article>
    </div>
  );
}

function DownloadLink() {
  return (
    <a
      href={MARKDOWN_PATH}
      download="uploadx-migracion-s3.md"
      className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path
          d="M8 2v8m0 0L4.5 6.5M8 10l3.5-3.5M2.5 13.5h11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Descargar en Markdown
    </a>
  );
}
