import { ArrowRightIcon } from "@/components/site/brand";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The content area of a docs page: a readable article column, plus an
 * optional right rail (table of contents, page actions) on wide screens.
 */
export function DocShell({
  children,
  rail,
}: {
  children: ReactNode;
  rail?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[1140px] gap-12 px-5 pt-8 pb-20 sm:px-8 lg:pt-14 xl:px-10">
      <article className={`mx-auto w-full min-w-0 max-w-[760px] flex-1 ${rail ? "xl:mx-0" : ""}`}>
        {children}
      </article>
      {rail ? (
        <aside className="hidden w-56 shrink-0 xl:block">
          <div className="sticky top-14 max-h-[calc(100dvh-7rem)] overflow-y-auto">{rail}</div>
        </aside>
      ) : null}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-10 border-b border-zinc-200 pb-8 dark:border-zinc-800">
      {eyebrow ? (
        <p className="mb-3 text-sm font-medium text-red-600 dark:text-red-400">{eyebrow}</p>
      ) : null}
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.025em] text-balance text-zinc-950 dark:text-white">
        {title}
      </h1>
      {description ? (
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-pretty text-zinc-600 dark:text-zinc-400">
          {description}
        </p>
      ) : null}
      {actions ? <div className="mt-6 flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Secondary button used for page actions such as "Copy page" or "Download". */
export const actionClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-white";

export function NextPageLink({
  href,
  label,
  description,
  direction = "next",
}: {
  href: string;
  label: string;
  description: string;
  direction?: "next" | "previous";
}) {
  return (
    <Link
      href={href}
      className={`group flex flex-col gap-1 rounded-xl border border-zinc-200 p-4 transition hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/60 ${direction === "next" ? "text-right" : ""}`}
    >
      <span className="text-xs text-zinc-500 dark:text-zinc-400">
        {direction === "next" ? "Next" : "Previous"}
      </span>
      <span
        className={`inline-flex items-center gap-1.5 font-medium text-zinc-950 dark:text-white ${direction === "next" ? "justify-end" : ""}`}
      >
        {label}
        {direction === "next" ? (
          <ArrowRightIcon className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        ) : null}
      </span>
      <span className="truncate text-sm text-zinc-500 dark:text-zinc-400">{description}</span>
    </Link>
  );
}
