"use client";

import { useEffect, useState } from "react";

export type TocItem = { id: string; label: string };

/** "On this page" list with the section in view highlighted. */
export function Toc({ items, title = "On this page" }: { items: TocItem[]; title?: string }) {
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);

  useEffect(() => {
    const els = items
      .map((i) => document.getElementById(i.id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;
    const update = () => {
      let current = els[0].id;
      for (const el of els) if (el.getBoundingClientRect().top - 120 <= 0) current = el.id;
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 4) {
        current = els[els.length - 1].id;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [items]);

  return (
    <nav aria-label={title}>
      <p className="mb-3 flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          className="h-3.5 w-3.5"
        >
          <path d="M4 6h16M4 12h10M4 18h13" />
        </svg>
        {title}
      </p>
      <ul className="border-l border-zinc-200 dark:border-zinc-800">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className={`-ml-px block border-l py-1.5 pl-4 text-sm transition-colors ${
                active === item.id
                  ? "border-red-500 text-zinc-950 dark:text-white"
                  : "border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
