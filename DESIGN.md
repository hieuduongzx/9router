---
name: Router2k
description: Precision Telemetry Control Plane — a flat, hairline, high-contrast developer dashboard for a local AI routing gateway, built on shadcn/ui + Radix with OKLCH tokens.
---

# Design System: Router2k

## Overview

Router2k is a local AI routing gateway. The dashboard is dense with numbers, status and structured tables — a routing-inspection surface, not a marketing site. The direction is a **Precision Telemetry Control Plane**: calm, crisp and high-signal, in the family of Linear, Vercel's dashboard, Raycast and OpenRouter. Every pixel helps an engineer read routing health, latency, token spend and credential state at a glance; nothing is there to decorate.

The system is built on **shadcn/ui + Radix** primitives restyled onto shadcn's token set, so the product has:

- a real primitive layer (focus traps, listbox/tab/dialog semantics, keyboard support, return focus, scroll lock)
- one icon system (lucide)
- one sidebar, one nav config that the rail and the ⌘K palette both read
- tokens that match the shadcn contract (`--background`, `--primary`, `--radius`, …) so any shadcn block drops in unchanged

This document is the single source of truth. Where older notes, comments or markup disagree with it, this document wins and the markup is debt.

## The rules (non-negotiable)

1. **Flat + hairline elevation. Zero glassmorphism.**
   - No `backdrop-blur` on headers, navbars, sheets or modals. Chrome is a solid `bg-background` / `bg-card` with a 1px `border-border` hairline.
   - **Static cards have no drop shadow.** They separate from the page by surface contrast — the off-white `--background` canvas against the white `--card` plane — plus a 1px border.
   - **Floating layers** (dialog, sheet, popover, dropdown, command palette, chart tooltip) get exactly one subtle elevation shadow (`shadow-md` / `shadow-lg`) so layers separate cleanly.
   - No gradients-as-decoration, no colourful icon tiles, no pill-shaped buttons.
2. **Colour means data or status — never decoration.** The primary action is monochrome (near-black in light mode, near-white in dark). Saturated colour is reserved for data-role chips, chart series and semantic status.
3. **Contrast is a contract.** Every text/background token pair meets WCAG AA (≥ 4.5:1) in both themes. Never fade `text-muted-foreground` with `/70` or `/80` opacity — pick a token instead.
4. **Inter for UI, Plex Mono for data.** Mono is never a heading face.
5. **Shell isolation is sacred.** `/dashboard/*` is the user shell, `/admin/*` the admin shell, and the avatar menu is the only switch (see *Layout shell*).

## Tokens

Two layers, both in `src/app/globals.css`:

1. **shadcn contract** (`--background`, `--card`, `--primary`, `--ring`, `--radius`, …). All values are OKLCH on a cool graphite hue (260). This is the only layer primitives and new code read.
2. **Compatibility aliases** (`--color-surface`, `--color-text-muted`, `--color-bg`, …) declared in `@theme inline`. They point the codebase's older markup at layer 1 so it inherits the theme. They are an adapter, not a second palette, and **must not appear in new code**. They are removed once the page sweeps (redesign phases 3–6) stop reading them.

### Surfaces

| Token | Light | Dark |
| --- | --- | --- |
| `--background` (app canvas) | `oklch(0.985 0.002 260)` soft off-white | `oklch(0.13 0.004 260)` obsidian |
| `--card` (elevated plane) | `oklch(1 0 0)` pure white | `oklch(0.175 0.005 260)` graphite |
| `--popover` (floating) | `oklch(1 0 0)` | `oklch(0.195 0.005 260)` |
| `--sidebar` | `oklch(0.975 0.002 260)` | `oklch(0.15 0.004 260)` |
| `--muted` / `--secondary` | `oklch(0.955 0.003 260)` | `oklch(0.23 0.005 260)` |
| `--accent` (hover / active row) | `oklch(0.945 0.003 260)` | `oklch(0.245 0.006 260)` |
| `--border` (hairline) | `oklch(0.915 0.004 260)` | `oklch(1 0 0 / 10%)` |
| `--input` (interactive border) | `oklch(0.885 0.005 260)` | `oklch(1 0 0 / 14%)` |

### Text

| Token | Light | Dark | Floor |
| --- | --- | --- | --- |
| `--foreground` | `oklch(0.16 0.005 260)` ≈ `#111214` | `oklch(0.96 0.002 260)` ≈ `#f4f4f6` | — |
| `--muted-foreground` | `oklch(0.46 0.008 260)` ≈ `#585c65` | `oklch(0.68 0.01 260)` ≈ `#9a9ea8` | ≥ 5.5:1 on `--muted`, ≥ 6:1 on `--card` |

### Semantic status

`--success`, `--warning`, `--destructive`, `--info` are tuned to be readable as text on a card (≥ 4.5:1) in light mode and glare-free in dark mode. They are always used as a **subtle surface + border + text triple**:

```
bg-success/10 border-success/25 text-success
```

— the same shape `ui/badge` (`success` / `warning` / `info` / `error` variants) and `StatusPill` use. Solid fills (`bg-success`) are for dots, bars and progress only.

### Data-role chips

Which metric a number *is*, consistent across every stat tile, chart and legend. Used as fills (dots, bars, series), never as body text:

- **Tokens** — violet (`--chip-tokens`)
- **Requests** — amber (`--chip-requests`)
- **Cost** — emerald (`--chip-cost`)
- **Errors / danger** — red (`--chip-danger`)
- **Info / latency / neutral counts** — blue (`--chip-info`)

Categorical breakdowns (by model, by provider) use the fixed `--chart-1…5` ramp.

## Shape

One radius token, `--radius: 0.5rem` (8px), drives the whole scale via `@theme inline`:

| Element | Class | Size |
| --- | --- | --- |
| Controls — `Button`, `Input`, `Select`, `TabsList`, nav rows | `rounded-md` | 6px |
| Containers — `Card`, `.tile-grid`, table frame, `Alert` | `rounded-lg` | 8px |
| Floating layers — `Dialog`, `Popover`, `Command`, `DropdownMenu` | `rounded-xl` | 12px |
| Badges, status pills, technical tags | `rounded-md` | 6px |
| Status dots (6px) and avatars only | `rounded-full` | — |

The old brutalist "square containers + corner brackets" language (`CropFrame`, `.crop-frame`) is **retired**. It survives only on Landing and Login until phase 6 rebuilds them; do not add usages.

## Typography

Two faces, loaded via `next/font`:

- **Inter (`font-sans`)** — *all* UI copy: page and section headings, card titles, nav labels, buttons, form labels, table headers, body, descriptions, empty states. Display and page headings use `tracking-tight`. Card titles are `text-sm font-semibold`.
- **IBM Plex Mono (`font-mono`)** — *strictly* data and code: model IDs (`claude-opus-5-5`), URLs and endpoints (`/v1/chat/completions`), API keys, request/trace IDs, terminal snippets, HTTP status codes, and numeric metrics. Mono numbers are always `tabular-nums` (applied globally to `.font-mono`, `code`, `kbd`).

Mono is never a heading face — no `font-mono` on section, card or marketing headings. Uppercase tracked captions are used in exactly one place: the tiny group labels in the sidebar and command palette (`text-[11px] font-semibold uppercase tracking-wider text-muted-foreground`, full-strength colour).

## Motion

- Hover, focus and press transitions are `150ms` on `cubic-bezier(0.16, 1, 0.3, 1)` (the `ease-snappy` utility).
- `@media (prefers-reduced-motion: reduce)` collapses all non-essential animation and transitions globally; loading spinners keep spinning.
- Skeletons match the exact geometry of the loaded view (toolbar, tile grid, chart, table) — never a stack of generic grey rectangles — so content lands without layout shift.

## Icon system

One source of truth: `src/shared/components/ui/icon.js` exports `<Icon name="…" />` and maps the codebase's old Material Symbols ligature names to lucide components (`add` → `Plus`, `close` → `X`, …). An unmapped name renders nothing — `scripts/check-icon-map.mjs` reports any unrecognised name, so an unmapped icon never silently produces blank space. New code imports lucide icons directly.

## Layout shell

A single `<DashboardLayout variant="user|admin">` mounts:

- the **sidebar** (one component, one nav config in `src/shared/constants/dashboardNav.js`). On `lg+` it is a rail that collapses to 64px; below `lg` it is a Radix `Sheet` drawer with a real focus trap, Escape, scroll lock and return focus.
- the **header** — a solid bar (no blur) with title/breadcrumbs, an optional per-page search, a gateway endpoint pill (`/v1` base URL, one-click copy) on desktop, and the identity menu. While `/api/auth/status` loads, a skeleton holds the identity slot so nothing shifts.
- a **content scroll region** with consistent page padding, capped at `max-w-[1440px]` so wide monitors get room for dense tables and charts without stretching prose.

The admin shell is unmistakable: the rail shows an `Admin` badge beside the `Router2k` wordmark, and the collapsed rail keeps a shield badge on the brand mark. Active nav rows carry a 2px left indicator bar plus the accent fill.

### One switch between the two shells

Which shell you are in *is* which route group you are in: `/dashboard/*` is the user shell, `/admin/*` is the admin shell. The only control that changes it is the avatar dropdown — "Admin panel" from the user side, "My dashboard" from the admin side. The ⌘K palette exposes the same navigation as a convenience action; it does not hold any state of its own.

There used to be a second, persistent notion of the same thing: a header toggle wrote a `dashboard_view_mode` cookie while the avatar menu and the admin rail switched shells by plain navigation. With three switches and only one writing state, the URL and the cookie desynchronised silently. The cookie, the `POST /api/auth/view-mode` route and the header toggle are gone. `dashboardGuard` redirects admin-only dashboard paths to their `/admin` twin, and `useShellPath` prefixes links on pages reachable under both.

Routes that manage their own scrolling (`/dashboard/basic-chat`, `/dashboard/console-log`, …) opt out of the padded, width-capped region via a `FULL_BLEED_ROUTES` set in the layout.

## Command palette

⌘K / Ctrl+K opens `JumpToPalette`, built on `ui/command.js` (`cmdk` inside the Radix dialog). It lists **Navigation** (every visible rail route, grouped like the rail) and **Quick actions** (copy gateway base URL, theme light/dark/system, switch shell for admins, create API key). A footer shows `↑↓ Navigate · ↵ Open · Esc Close`.

## Route boundaries

`src/app/loading.js`, `src/app/error.js`, `src/app/not-found.js` and `src/app/global-error.js` give every navigation a spinner, an empty state, or a real error page instead of a blank surface.

## Components

`src/shared/components/` is split in two:

- **`ui/`** — the shadcn primitive layer: `Button`, `Card`, `Dialog`, `Sheet`, `Select`, `Tabs`, `Table`, `Tooltip`, `DropdownMenu`, `Popover`, `Command`, `Switch`, `Checkbox`, `Badge`, `Input`, `Label`, `Progress`, `Alert`, `Separator`, `Icon`, `Sonner`, `Skeleton`, `Avatar`, `Breadcrumb`. Each is the shadcn component, not a wrapper.
  - `Card` is flat (`rounded-lg border bg-card`, `py-4 gap-4`, `px-4 sm:px-5` slots, no shadow).
  - `Table` takes `dense` and `stickyHeader`; `TableHead`/`TableCell` take `numeric` (right-aligned mono tabular); `TableSortButton` + `ariaSort()` give sortable headers.
  - `Dialog`/`Sheet` overlays are a crisp `bg-black/55` with no blur; dialog content is `rounded-xl bg-popover shadow-lg`.
- **App components** used across pages: `PageHeader` (the in-page toolbar: title/description left, actions right, optional filter row), `StatTile` (inside `.tile-grid`; mono `text-2xl` headline, optional `href`, `trend`/`delta` badge, sparkline slot), `StatusPill`, `ChartTooltip` (the one Recharts tooltip body), `EmptyState`.
- **Legacy adapters** (`Card.js`, `Modal.js`, `Button.js`, `Badge.js`, …) translate older prop shapes (`isOpen`, `variant="primary"`, `icon="add"`) so existing call sites keep working. Don't add features to them; prefer `ui/*` in new code.

### Patterns

- **Stat rows** — a `.tile-grid` (flat, `rounded-lg`, 1px seams, no shadow) of 4–5 `StatTile`s. Only real series get a sparkline; a constant value (like a balance) never gets a fake flat one.
- **Card headers** — `CardHeader` with `border-b`, a `text-sm font-semibold` Inter title, and actions in `CardAction` or a right-aligned flex slot.
- **Period controls** sit *above* the data they filter, right-aligned in the page toolbar, with the refresh button beside them.
- **Charts** — Recharts with `CHART_GRID`/`CHART_TICK` from `src/shared/utils/chartTheme.js`, data-role colours, and `ChartTooltip`; never an inline `contentStyle` box.

## Accessibility

The Radix-driven primitives handle focus traps, roving focus, dialog/tab/listbox/separator semantics, return focus, scroll lock and outside-click dismissal. On top of that:

- Text contrast meets WCAG AA in both themes (see *Tokens*).
- Every interactive element shows a `focus-visible` ring (`ring-[3px] ring-ring/50`).
- Tables use `<caption>` (visually hidden where redundant) and `scope="col"` headers; sortable headers set `aria-sort`.
- Collapsed rail rows expose their label through a tooltip and an `sr-only` span.
- Motion respects `prefers-reduced-motion`.
