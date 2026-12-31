"use client";

/**
 * Root error boundary. It replaces the root layout, so it brings its own
 * <html>, stylesheet and system font, and imports nothing that could have been
 * the thing that failed.
 */
import "./globals.css";

/** Same rule as the script in layout.js: public pages are dark, the console follows the person's choice. */
function wantsDark() {
  try {
    if (!/^\/(dashboard|admin)(\/|$)/.test(window.location.pathname)) return true;
    const theme = JSON.parse(window.localStorage.getItem("theme") || "null")?.state?.theme || "system";
    return theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  } catch {
    return false;
  }
}

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en" className={wantsDark() ? "dark" : undefined} suppressHydrationWarning>
      <body>
        <main className="flex min-h-dvh flex-col items-start justify-center gap-5 px-6 sm:px-16">
          <h1 className="text-3xl font-semibold tracking-tight">This page stopped working</h1>
          <p className="max-w-[52ch] text-lg text-muted-foreground">
            Your keys and balance are not affected. Try again, and if it keeps happening, send the message below to whoever runs this server.
          </p>
          {error?.message ? (
            <p className="max-w-[70ch] break-words rounded-lg bg-muted px-4 py-3 text-sm">{error.message}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => (typeof reset === "function" ? reset() : globalThis.location.reload())}
              className="h-11 rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
            >
              Try again
            </button>
            {/* A full load, not a client navigation: the app around this page is what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="flex h-11 items-center rounded-md border border-input bg-control px-6 text-base font-medium outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60">
              Home page
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
