import type { ReactNode } from "react";

/**
 * A small Markdown renderer for the docs pages we write ourselves: headings,
 * paragraphs, bullet, numbered and task lists, tables, fenced code, and inline
 * code, bold, italic and links. It builds React elements, never raw HTML.
 */

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;

function inline(text: string): ReactNode[] {
  return text
    .split(INLINE)
    .filter(Boolean)
    .map((part, i) => {
      const key = `${i}-${part}`;
      if (part.startsWith("`") && part.endsWith("`") && part.length > 1) {
        return (
          <code
            key={key}
            className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.85em] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={key} className="font-semibold text-zinc-900 dark:text-zinc-100">
            {inline(part.slice(2, -2))}
          </strong>
        );
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return <em key={key}>{inline(part.slice(1, -1))}</em>;
      }
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      if (link && /^(https?:\/\/|\/|#)/.test(link[2])) {
        return (
          <a
            key={key}
            href={link[2]}
            className="text-red-600 underline underline-offset-2 dark:text-red-400"
          >
            {inline(link[1])}
          </a>
        );
      }
      return part;
    });
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = `b${i}`;

    if (line.trim() === "") {
      i++;
      continue;
    }

    if (line.startsWith("```")) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i++;
      blocks.push(
        <pre
          key={key}
          className="my-5 overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-300"
        >
          <code>{body.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const text = heading[2];
      const level = heading[1].length;
      i++;
      if (level === 1) {
        blocks.push(
          <h1
            key={key}
            className="mb-3 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white"
          >
            {inline(text)}
          </h1>,
        );
      } else if (level === 2) {
        blocks.push(
          <h2
            key={key}
            id={slugify(text)}
            className="mt-12 mb-4 scroll-mt-20 border-b border-zinc-200 pb-2 text-xl font-semibold text-zinc-900 dark:border-zinc-800 dark:text-zinc-100"
          >
            {inline(text)}
          </h2>,
        );
      } else {
        blocks.push(
          <h3
            key={key}
            className="mt-8 mb-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100"
          >
            {inline(text)}
          </h3>,
        );
      }
      continue;
    }

    if (line.trimStart().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trimStart().startsWith("|")) rows.push(cells(lines[i++]));
      const [head, , ...body] = rows;
      blocks.push(
        <div
          key={key}
          className="my-5 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
              <tr>
                {head.map((c) => (
                  <th key={c} className="px-4 py-2.5 font-semibold">
                    {inline(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {body.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((c, ci) => (
                    <td key={`${ci}-${c}`} className="px-4 py-2.5 align-top">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const bullet = /^[-*]\s+/;
    const numbered = /^\d+\.\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const marker = ordered ? numbered : bullet;
      const items: string[] = [];
      while (i < lines.length && marker.test(lines[i])) items.push(lines[i++].replace(marker, ""));
      const isTask = !ordered && items.every((it) => /^\[[ xX]\]\s/.test(it));
      if (isTask) {
        blocks.push(
          <ul key={key} className="my-4 space-y-2">
            {items.map((it) => (
              <li key={it}>
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    defaultChecked={/^\[[xX]\]/.test(it)}
                    className="mt-1 h-4 w-4 shrink-0 accent-red-500"
                  />
                  <span>{inline(it.slice(4))}</span>
                </label>
              </li>
            ))}
          </ul>,
        );
      } else {
        const List = ordered ? "ol" : "ul";
        blocks.push(
          <List
            key={key}
            className={`my-4 space-y-1.5 pl-6 ${ordered ? "list-decimal" : "list-disc"} marker:text-zinc-400`}
          >
            {items.map((it) => (
              <li key={it}>{inline(it)}</li>
            ))}
          </List>,
        );
      }
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,3}\s|```|\||[-*]\s|\d+\.\s)/.test(lines[i].trimStart())
    ) {
      para.push(lines[i++].trim());
    }
    blocks.push(
      <p key={key} className="my-4">
        {inline(para.join(" "))}
      </p>,
    );
  }

  return <>{blocks}</>;
}
