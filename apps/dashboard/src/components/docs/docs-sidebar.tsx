"use client";

import { ArrowUpRightIcon, GITHUB_URL, GitHubIcon, Wordmark } from "@/components/site/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type NavLink = { href: string; label: string; external?: boolean; badge?: string };
type NavGroup = { title: string; links: NavLink[] };

/** Sections of the getting-started guide, in page order. Shared with the scroll spy. */
export const GUIDE_SECTIONS = [
  { id: "installation", label: "Installation" },
  { id: "env", label: "Environment" },
  { id: "file-router", label: "File router" },
  { id: "route-handler", label: "Route handler" },
  { id: "file-serving", label: "File serving" },
  { id: "react", label: "React components" },
  { id: "hook", label: "useUploadX hook" },
  { id: "server-api", label: "Server API" },
  { id: "http-api", label: "HTTP API" },
  { id: "cli", label: "CLI and agent skill" },
] as const;

const anchor = (id: string) => `/docs#${id}`;

const NAV: NavGroup[] = [
  {
    title: "Getting started",
    links: [
      { href: "/docs", label: "Introduction" },
      { href: anchor("installation"), label: "Installation" },
      { href: anchor("env"), label: "Environment" },
    ],
  },
  {
    title: "Server",
    links: [
      { href: anchor("file-router"), label: "File router" },
      { href: anchor("route-handler"), label: "Route handler" },
      { href: anchor("file-serving"), label: "File serving" },
      { href: anchor("server-api"), label: "Server API" },
    ],
  },
  {
    title: "Client",
    links: [
      { href: anchor("react"), label: "React components" },
      { href: anchor("hook"), label: "useUploadX hook" },
    ],
  },
  {
    title: "Tools",
    links: [
      { href: anchor("http-api"), label: "HTTP API" },
      { href: anchor("cli"), label: "CLI and agent skill" },
      { href: "/docs/api", label: "API reference", external: true },
    ],
  },
  {
    title: "Guides",
    links: [{ href: "/docs/migracion-s3", label: "Migración a S3", badge: "ES" }],
  },
];

/** Which guide section is in view, for highlighting the sidebar. */
function useActiveSection(enabled: boolean): string | null {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setActive(null);
      return;
    }
    const sections = GUIDE_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (sections.length === 0) return;

    const update = () => {
      const line = 120;
      let current: string | null = null;
      for (const el of sections) {
        if (el.getBoundingClientRect().top - line <= 0) current = el.id;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 4;
      if (atBottom) current = sections[sections.length - 1].id;
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [enabled]);

  return active;
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const onGuide = pathname === "/docs";
  const activeSection = useActiveSection(onGuide);

  const isActive = (link: NavLink) => {
    if (link.href === "/docs") return onGuide && activeSection === null;
    if (link.href.startsWith("/docs#")) return onGuide && link.href === anchor(activeSection ?? "");
    return pathname === link.href;
  };

  return (
    <nav aria-label="Documentation" className="space-y-6">
      {NAV.map((group) => (
        <div key={group.title}>
          <p className="mb-1.5 px-2 text-xs font-medium text-zinc-400 dark:text-zinc-500">
            {group.title}
          </p>
          <ul className="space-y-0.5">
            {group.links.map((link) => {
              const active = isActive(link);
              const className = `flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 ${
                active
                  ? "bg-red-500/10 font-medium text-red-600 dark:text-red-400"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-white"
              }`;
              const body = (
                <>
                  <span className="truncate">{link.label}</span>
                  {link.badge ? (
                    <span className="rounded border border-zinc-200 px-1 font-mono text-[10px] leading-4 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                      {link.badge}
                    </span>
                  ) : null}
                  {link.external ? (
                    <ArrowUpRightIcon className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60" />
                  ) : null}
                </>
              );
              return (
                <li key={link.href}>
                  {link.external ? (
                    // A route handler, not a page: a full navigation, not a client transition.
                    <a href={link.href} className={className} onClick={onNavigate}>
                      {body}
                    </a>
                  ) : (
                    <Link
                      href={link.href}
                      className={className}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                    >
                      {body}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarFooter() {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900/60">
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noreferrer"
        aria-label="UploadX on GitHub"
        className="rounded-md p-2 text-zinc-500 transition hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        <GitHubIcon className="h-4 w-4" />
      </a>
      <Link
        href="/dashboard"
        className="flex-1 rounded-md px-2 py-1.5 text-center text-sm text-zinc-600 transition hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        Dashboard
      </Link>
      <ThemeToggle />
    </div>
  );
}

export function DocsSidebar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Close the drawer whenever the route changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[268px] shrink-0 flex-col border-r border-zinc-200 bg-zinc-50/70 lg:flex dark:border-zinc-800/80 dark:bg-zinc-950">
        <div className="flex items-center gap-2 px-5 pt-5 pb-4">
          <Wordmark className="text-[1.05rem]" />
          <span className="rounded border border-zinc-200 px-1.5 text-[11px] leading-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            Docs
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 [scrollbar-width:thin]">
          <NavList />
        </div>
        <div className="p-3">
          <SidebarFooter />
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-zinc-200 bg-white/85 px-4 backdrop-blur-md lg:hidden dark:border-zinc-800 dark:bg-[#0a0a0a]/85">
        <Wordmark className="text-[1.05rem]" />
        <span className="rounded border border-zinc-200 px-1.5 text-[11px] leading-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          Docs
        </span>
        <div className="flex-1" />
        <ThemeToggle />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation"
          aria-expanded={open}
          aria-controls="docs-mobile-nav"
          className="rounded-md p-2 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
            className="h-[18px] w-[18px]"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </header>

      {/* Mobile drawer */}
      <div
        id="docs-mobile-nav"
        className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
      >
        <button
          type="button"
          aria-label="Close navigation"
          tabIndex={open ? 0 : -1}
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px] transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
        />
        <div
          className={`absolute inset-y-0 left-0 flex w-[min(300px,85vw)] flex-col border-r border-zinc-200 bg-white shadow-xl transition-transform duration-200 ease-out dark:border-zinc-800 dark:bg-zinc-950 ${open ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="flex h-14 items-center justify-between px-5">
            <Wordmark className="text-[1.05rem]" />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
              tabIndex={open ? 0 : -1}
              className="rounded-md p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
                className="h-4 w-4"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
            {open ? <NavList onNavigate={() => setOpen(false)} /> : null}
          </div>
          <div className="p-3">
            <SidebarFooter />
          </div>
        </div>
      </div>
    </>
  );
}
