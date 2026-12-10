import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "EchoRank — AI search tracker",
  description:
    "Track whether an AI assistant mentions your business when customers ask questions. Visibility score, trend, and competitor comparison.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-lg font-bold text-white">
              ⌁
            </span>
            <span className="text-lg font-bold">EchoRank</span>
            <span className="text-sm text-slate-500">AI search tracker</span>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
          EchoRank asks one AI assistant your customers&apos; questions and reports
          whether you get mentioned. Billing is not connected yet.
        </footer>
      </body>
    </html>
  );
}
