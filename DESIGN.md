---
name: Router2k
description: Modern black and white console. Four neutral steps for depth, one blue accent for what is on, mono headlines on dark public pages.
---

# Design System: Router2k

## Overview

Black, white and the greys between, in the spirit of current developer consoles. The owner rejected a coloured theme first, and then a plain black and white one as "too bare": so depth, density and real features carry the design, not a brand hue and not emptiness.

Two modes:

- **Public pages** (everything outside `/dashboard` and `/admin`, sign-in included): **always dark**. A 1080px column drawn with thin rules (`Section`), light mono headlines, dot texture, real data (published models, prices, ranking).
- **Console** (`/dashboard/*`, `/admin/*`): light and dark, the person's choice. A rail on the canvas and an inset panel with a slim top bar.

## Colour rules

1. **Neutrals have zero chroma.** Four steps make depth: `canvas`, `background`, `card`, `popover`. The main action is `bg-primary` (black, white in dark).
2. **One accent, `live` (blue).** Only for what is on, selected in a comparison, or the next step: switches, the setup card, the one line that tracks a figure over time. Never a page, a heading, a plain button or bars.
3. **`forecast` (amber)** marks figures that have not happened yet, and the price in the model reel.
4. **Status colours** (`success`, `warning`, `destructive`, `info`) stay small and next to a word or a legend.
5. Provider logos keep their own colours on a white chip.

## Tokens (`src/app/globals.css`)

| Role | Utility |
| --- | --- |
| App frame behind the panel | `bg-canvas` |
| Page panel | `bg-background` |
| Card, sheet | `bg-card` |
| Panel inside a card, code chip | `bg-muted` |
| Pressable control | `bg-control shadow-lift` |
| Track, neutral chip, segmented control | `bg-secondary` |
| Hover and selection | `bg-accent` |
| Body text / supporting text | `text-foreground` / `text-muted-foreground` |
| Code surface, near-black in both themes | `bg-code`, `text-code-foreground`, `text-code-muted` |
| Rules / control outlines | `border-border` / `border-input` |
| On, next step | `bg-live`, `text-live-foreground` |
| Not yet happened | `text-forecast-foreground`, `bg-forecast` |
| Rules of the public grid | `border-grid-line` |
| Data series, a grey ramp | `chart-1` … `chart-5` in that order, or `CHART_COLORS` for tokens, requests, cost |

Light and dark both ship. Text pairs are at least 4.5:1 in both; never fade text with an opacity suffix. The names `surface`, `surface-2`, `text-main`, `text-muted`, `border-subtle`, `bg-bg`, `danger`, `brand-*` are legacy aliases: don't write them.

## Type

Inter for the interface, JetBrains Mono for code and for the public pages. The font variables sit on `<html>`; they must, because `--font-*` is resolved at `:root`.

- Scale: `text-xs` 12, `text-sm` 13, `text-base` 14, `text-lg` 16. Weights: medium 480, semibold 560, bold 620.
- `font-display`: figures and page titles in the console.
- `font-headline`: light mono for public headlines and ranking totals.
- `font-label uppercase`: public navigation and public buttons (`PUBLIC_BUTTON`) only. The console uses sentence case everywhere.
- `font-mono`: things a person copies (keys, URLs, commands). Figures are tabular already.
- No small label above a heading.

## Shape and depth

- Cards and panels `rounded-lg` (8px), controls `rounded-md` (6px), chips `rounded-sm` (4px), public buttons `rounded-sm`.
- Controls are 32px high, 36px on phones. Text fields are 16px on phones so iOS does not zoom.
- A card is `bg-card border` without a shadow. A pressable control has `shadow-lift`; floating layers have `shadow-float`.
- Don't put a card in a card.
- No coloured stripe on the side of a rounded box. No icon in a tinted square above a heading.

## Shell

- One shell, `shell/AppShell`, serves both panels: a rail with groups, search (Ctrl+K), an inset panel and a top bar with crumbs, status pills and the account menu. Administrators switch panel from the rail header. Phones get a drawer, and the user panel a five-item tab bar.
- Destinations come from `src/shared/constants/dashboardNav.js`, which also feeds the palette. `tab: true` puts one in the phone bar. Access is enforced by `dashboardGuard`, never by the menu.
- The shell prints title and description from `src/shared/constants/pageMeta.js`. **Pages never render their own `h1`.** Page-level controls go in `<PageActions>`, primary action last.
- Playground, chat and console log are full-bleed: they own their height and print no title.
- A page with a side column uses `AsideSection` for its blocks and `Panel` for titled cards.

## Components

Import primitives from `@/shared/components/ui/*`. The wrappers in `@/shared/components` (`Button`, `Card`, `Modal`, `Input`, `Select`, `Toggle`, `Badge`) keep an older prop shape and are fine to keep using.

- **Button**: one `default` per view. `outline` for secondary, `ghost` for tertiary and icon buttons, `destructive` only for the confirming button.
- **PunchMeter**: a slim bar for anything that runs out: key limits, balances, provider quota. Black, then warning at 80% and destructive at 95%; `tone="brand"` keeps it black.
- **Charts** (`src/shared/utils/chartTheme.js`): bars are ink; one line over time is `--chart-line` with a soft fill. Several series use the grey ramp with direct labels or a legend, plus a dash pattern or a gap, so they never rely on the shade alone.
- **StatTile** in `.tile-grid`: a strip of figures in one card. Three to five figures that lead to a decision; not a wall.
- **Table** (`ui/table`): `numeric` for figures, `TableSortButton` for sorting. Row actions sit in a final column, visible without hover (an overflow menu past two). When the card is narrow, hide secondary columns or stack; never clip the last column. Decide by the card's width (`@max-[60rem]:hidden`, the table is a size container), not the screen's, and give the name column `w-full min-w-* max-w-0` so it shrinks first. When rows can be on or off, group them with the live ones first and dim the off ones to 60% without colour (the one exception to "never fade text"). Hover or focus restores a row; its switch and actions are never dimmed.
- **Tabs**: underlined, for sections of a page. **SegmentedControl**: 2–5 exclusive choices such as a time range.
- **StatusPill / Badge**: a dot or tint and a word.
- **EmptyState**: what will appear here, and the action that makes it appear.
- **Skeleton** in the shape of the content while loading. A spinner only inside a button or on a refresh icon.
- **Alert** for an in-page problem: what happened and what to do. Toasts (`notify`) confirm finished actions.
- Icons: lucide, or `<Icon name>` which maps to lucide. Never icon-font markup, never emoji.

## Layout

- Playground keeps the selected key visible across chat and image creation.
  Stack the form above the canvas on narrow screens. Show the chosen aspect
  ratio before generation and the actual dimensions and format afterward.
  Keep View code next to the key picker in both modes. The example shares
  the form's model and options. Use a near-black code surface, soft wrapping
  on small screens and line numbers that stay out of copied text.
  With references attached, show the source and change the prompt and submit
  action to editing. Use a pixel landscape while the request is pending.
  Respect reduced motion and show elapsed time without estimating completion.
- Traffic charts use the same time range as their request links. Keep values
  available on tap and keyboard focus. The account diagram starts with keys
  and the system diagram starts with providers.
- App content is capped by the shell. Sections are 24px apart (`gap-6`), card padding is 20–24px.
- Lead with what the person came for. Rare settings go behind a disclosure, dialog or sheet.
- Forms: one column up to about 36rem, label above, hint below, errors beside the field. Settings read as rows: name and explanation left, control right.
- Everything works at 390px with no sideways page scroll. Touch targets are at least 36px, 44px on public pages; a control drawn smaller gets the `touch-target` utility.

## Motion

150ms colour changes, 200–300ms for things that move, `ease-snappy`. Motion shows a change of state; nothing loops except loading. `prefers-reduced-motion` turns it off.

## Words

Plain, short, specific. Buttons name the action ("Create key"), not "Submit". Errors say what to do next. Say "account", "balance", "key", "route", "provider", "model", "rate" and keep to them. No plans, tiers or claims the product doesn't have. New English strings need a Vietnamese entry in `public/i18n/literals/vi.json`; text that changes at runtime should be its own node, because translation matches whole text nodes.

## Accessibility

Every control has a name, a visible focus ring and keyboard access. `aria-pressed` on toggles, `aria-sort` on sorted columns, `role="status"` on loading, `role="alert"` on form errors. State is never colour alone.
