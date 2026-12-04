import { DocsSidebar } from "@/components/docs/docs-sidebar";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Docs — UploadX",
  description:
    "Add file uploads to a Next.js app with UploadX: file router, route handler, React components, server API, HTTP API and CLI.",
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-white font-sans text-zinc-950 lg:flex dark:bg-[#0a0a0a] dark:text-zinc-100">
      <DocsSidebar />
      <main id="docs-content" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  );
}
