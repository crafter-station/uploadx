"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { highlight } from "sugar-high";

export type CodeLang = "ts" | "tsx" | "bash" | "env" | "text";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Shell and dotenv snippets: sugar-high is a JS highlighter, so these get a light pass of our own. */
function highlightShell(code: string, lang: "bash" | "env"): string {
  return code
    .split("\n")
    .map((line) => {
      const commentAt = line.trimStart().startsWith("#") ? line.indexOf("#") : line.search(/\s#\s/);
      const body = commentAt === -1 ? line : line.slice(0, commentAt);
      const comment = commentAt === -1 ? "" : line.slice(commentAt);
      let html = escapeHtml(body);
      if (lang === "env") {
        html = html.replace(
          /^([A-Z0-9_]+)=(.*)$/,
          '<span style="color:var(--sh-property)">$1</span><span style="color:var(--sh-sign)">=</span><span style="color:var(--sh-string)">$2</span>',
        );
      } else {
        html = html.replace(
          /^(\s*)(npm|npx|bun|pnpm|uploadx|curl)\b/,
          '$1<span style="color:var(--sh-keyword)">$2</span>',
        );
      }
      if (comment) html += `<span class="sh-bash-comment">${escapeHtml(comment)}</span>`;
      return html;
    })
    .join("\n");
}

export function highlightCode(code: string, lang: CodeLang): string {
  if (lang === "ts" || lang === "tsx") return highlight(code);
  if (lang === "bash" || lang === "env") return highlightShell(code, lang);
  return escapeHtml(code);
}

export function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copy = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return { copied, copy };
}

export function CopyButton({ text, className = "" }: { text: string; className?: string }) {
  const { copied, copy } = useCopy(text);
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copied" : "Copy to clipboard"}
      title={copied ? "Copied" : "Copy"}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60 active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-3.5 w-3.5"
      >
        {copied ? (
          <path d="M20 6 9 17l-5-5" />
        ) : (
          <>
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </>
        )}
      </svg>
    </button>
  );
}

function langFromFilename(filename?: string): CodeLang | undefined {
  if (!filename) return undefined;
  if (filename.startsWith(".env")) return "env";
  if (filename.endsWith(".tsx")) return "tsx";
  if (filename.endsWith(".ts")) return "ts";
  return undefined;
}

/**
 * A code block in the docs style: optional filename bar, copy button, and
 * syntax highlighting that follows the light or dark theme.
 */
export function CodeBlock({
  code,
  filename,
  lang,
  className = "",
}: {
  code: string;
  filename?: string;
  lang?: CodeLang;
  className?: string;
}) {
  const resolved = lang ?? langFromFilename(filename) ?? "ts";
  const html = useMemo(() => highlightCode(code, resolved), [code, resolved]);

  return (
    <div
      className={`group/code my-5 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60 ${className}`}
    >
      {filename ? (
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 py-1.5 pr-2 pl-4 dark:border-zinc-800">
          <span className="truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
            {filename}
          </span>
          <CopyButton text={code} />
        </div>
      ) : null}
      <div className="relative">
        {filename ? null : (
          <CopyButton
            text={code}
            className="absolute top-2 right-2 bg-zinc-50/90 opacity-100 sm:opacity-0 sm:group-hover/code:opacity-100 sm:focus-visible:opacity-100 dark:bg-zinc-900/90"
          />
        )}
        <pre
          className={`overflow-x-auto py-3.5 pl-4 font-mono text-[13px] leading-[1.7] text-zinc-800 dark:text-zinc-200 ${filename ? "pr-4" : "pr-12"}`}
        >
          <code dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
      </div>
    </div>
  );
}

/** Several files in one block, switched by tabs. */
export function CodeTabs({
  files,
  className = "",
}: {
  files: { filename: string; code: string; lang?: CodeLang }[];
  className?: string;
}) {
  const [active, setActive] = useState(0);
  const file = files[active];
  const lang = file.lang ?? langFromFilename(file.filename) ?? "ts";
  const html = useMemo(() => highlightCode(file.code, lang), [file.code, lang]);

  return (
    <div
      className={`overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60 ${className}`}
    >
      <div className="flex items-center gap-2 border-b border-zinc-200 pr-2 dark:border-zinc-800">
        <div role="tablist" aria-label="Files" className="flex min-w-0 flex-1 overflow-x-auto">
          {files.map((f, i) => (
            <button
              key={f.filename}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`relative shrink-0 px-4 py-2.5 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500/60 ${
                i === active
                  ? "text-zinc-950 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-950 dark:text-white dark:after:bg-white"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-500 dark:hover:text-zinc-200"
              }`}
            >
              {f.filename.split("/").pop()}
            </button>
          ))}
        </div>
        <CopyButton text={file.code} />
      </div>
      <div className="border-b border-zinc-200 px-4 py-1.5 font-mono text-[11px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
        {file.filename}
      </div>
      <pre className="overflow-x-auto px-4 py-4 font-mono text-[13px] leading-[1.7] text-zinc-800 dark:text-zinc-200">
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </div>
  );
}

/** The one-line install command with a copy button. */
export function InstallCommand({ command }: { command: string }) {
  const { copied, copy } = useCopy(command);
  return (
    <button
      type="button"
      onClick={copy}
      className="group inline-flex max-w-full items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50 py-2.5 pr-3 pl-4 text-left font-mono text-[13px] text-zinc-700 transition hover:border-zinc-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60 active:scale-[0.99] dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
      aria-label={`Copy install command: ${command}`}
    >
      <span className="select-none text-zinc-400 dark:text-zinc-600">$</span>
      <span className="truncate">{command}</span>
      <span className="ml-1 shrink-0 text-xs text-zinc-400 transition group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-200">
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  );
}
