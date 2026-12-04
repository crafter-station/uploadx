import { readFile } from "node:fs/promises";
import path from "node:path";
import { DocShell, NextPageLink, actionClass } from "@/components/docs/doc-shell";
import { Toc } from "@/components/docs/toc";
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
  const sections = [...source.matchAll(/^## (.+)$/gm)].map((m) => ({
    id: slugify(m[1]),
    label: m[1],
  }));

  // Title and summary first, then (on narrow screens) the section list.
  const split = source.search(/^## /m);
  const intro = split === -1 ? source : source.slice(0, split);
  const body = split === -1 ? "" : source.slice(split);

  return (
    <DocShell
      rail={
        <div className="space-y-8">
          <Toc items={sections} title="En esta página" />
          <DownloadLink />
        </div>
      }
    >
      <div lang="es" className="text-[15px] text-zinc-600 dark:text-zinc-400">
        <p className="mb-3 text-sm font-medium text-red-600 dark:text-red-400">Guías</p>
        <Markdown source={intro} />
        {/* Below xl the right rail is hidden, so offer the same things inline. */}
        <div className="my-8 space-y-3 xl:hidden">
          <details className="group rounded-xl border border-zinc-200 dark:border-zinc-800">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-zinc-950 dark:text-white">
              En esta página
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="h-4 w-4 text-zinc-400 transition group-open:rotate-180"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <ul className="border-t border-zinc-200 px-4 py-2 dark:border-zinc-800">
              {sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="block py-1.5 text-sm text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
          <DownloadLink />
        </div>

        <Markdown source={body} />
      </div>

      <div className="mt-10 grid gap-3 border-t border-zinc-200 pt-8 sm:grid-cols-2 dark:border-zinc-800">
        <NextPageLink
          href="/docs"
          direction="previous"
          label="Getting started"
          description="Add file uploads to your Next.js app."
        />
      </div>
    </DocShell>
  );
}

function DownloadLink() {
  return (
    <a href={MARKDOWN_PATH} download="uploadx-migracion-s3.md" className={actionClass}>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="h-3.5 w-3.5"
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
