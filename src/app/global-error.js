"use client";

/**
 * Root error boundary. It replaces the root layout, so it brings its own
 * <html>, stylesheet and system font, and imports nothing that could have been
 * the thing that failed.
 */
import "./globals.css";

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en">
      <body>
        <main className="flex min-h-dvh flex-col items-start justify-center gap-5 bg-field px-6 text-field-foreground sm:px-16">
          <h1 className="text-4xl font-bold tracking-tight">This page stopped working.</h1>
          <p className="max-w-[52ch] text-lg text-field-muted">
            Try again. If it keeps happening, check the server console for the error below.
          </p>
          {error?.message ? (
            <p className="max-w-[70ch] break-words rounded-lg bg-field-sunken px-4 py-3 text-sm">{error.message}</p>
          ) : null}
          <button
            type="button"
            onClick={() => (typeof reset === "function" ? reset() : globalThis.location.reload())}
            className="h-11 rounded-md bg-denom-yellow px-6 text-[15px] font-semibold text-denom-ink outline-none focus-visible:ring-[3px] focus-visible:ring-white/60"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
