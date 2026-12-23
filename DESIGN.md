---
name: Router2k
description: Prepaid access to AI models, drawn as prepaid telephony. A booth-green field, flat denomination colours, one variable-width typeface, white borderless cards on a tinted canvas.
---

# Design System: Router2k

## Overview

The product works like a prepaid phone card: load a balance, hold one number (the API key), and every destination (a model) has a published rate. The interface takes its colour, its big printed figures and its one meter from that object. Everything else stays quiet so tables, forms and charts read fast.

Two modes:

- **Public pages** (`/`, `/models`, `/ranking`, `/login`, 404) persuade. Whole surfaces of green, very large expanded type, card colours.
- **App pages** (`/dashboard/*`, `/admin/*`) operate. Colour is confined to the shell, the primary action, status and data. Controls behave the way people already know.

## Three colour laws

1. **Booth green is the brand and the live line.** `bg-field` fills whole surfaces (public hero, sign-in, user bar, admin rail). `bg-primary` marks the primary action. Green is never a pale wash behind ordinary content.
2. **Denomination colours belong to cards.** `denom-yellow`, `-coral`, `-sky`, `-pink`, `-mint` are always flat, always carry `denom-ink`, and never mean a status. In the app they appear only on a `PrepaidCard` and on the yellow "add credit" action (`variant="card"`).
3. **Status colours never decorate.** `success`, `warning`, `destructive`, `info` say something about state, with a word next to them.

## Tokens (`src/app/globals.css`)

| Role | Utility |
| --- | --- |
| Page canvas (tinted) | `bg-background` |
| Card, sheet | `bg-card` |
| Panel inside a card, code chip | `bg-muted` |
| Track, neutral chip, segmented control | `bg-secondary` |
| Hover and selection | `bg-accent` |
| Body text / supporting text | `text-foreground` / `text-muted-foreground` |
| Green field and its text | `bg-field`, `bg-field-raised`, `bg-field-sunken`, `text-field-foreground`, `text-field-muted` |
| Rules / control outlines | `border-border` / `border-input` |
| Data series | `chart-1` … `chart-5` in that order, or `CHART_COLORS` for tokens, requests, cost |

Light and dark both ship. Text pairs are at least 4.5:1 in both; never fade text with an opacity suffix. The names `surface`, `surface-2`, `text-main`, `text-muted`, `border-subtle`, `bg-bg`, `danger`, `brand-*` are legacy aliases: don't write them.

## Type

One family, Archivo, used at three widths, plus Reddit Mono.

- `font-display`: expanded bold. Page titles (printed by the shell), figures in stat tiles, headings on public pages.
- `font-denom`: widest cut. Only a figure printed on a card, or a public headline.
- `font-narrow`: narrow cut for tight columns.
- Default width for everything else: 14px body in the app, 15–16px in prose, 13px for supporting text, 12px floor (11px only in the phone tab bar).
- `font-mono` is for things a person copies or types into code: keys, URLs, commands, header names, JSON. Not for model names, numbers, labels, dates or buttons. Figures are tabular everywhere already.
- Sentence case. No all-caps labels, no letterspaced captions, no small label above a heading.

## Shape and depth

- Cards `rounded-xl` (16px), panels and code `rounded-lg` (12px), controls `rounded-md` (10px), small chips `rounded-sm` (8px), status pills full.
- A card has **no border and no shadow**: white on the tinted canvas is the edge. Don't put a card in a card; use `bg-muted rounded-lg`, a rule, or space.
- Floating layers (dialog, sheet, menu, tooltip) use `shadow-float`. No blur, no gradients, no glow.
- No coloured stripe on the side of a rounded box. No icon in a tinted square above a heading.

## Shell

- **User** (`shell/UserShell`): one green bar with five destinations, the balance as a yellow card, and the account menu. Phones get the same five as a bottom tab bar. Wallet, Profile, Security, language and theme are in the account menu.
- **Admin** (`shell/AdminShell`): a green rail with groups Operate, Supply, Tools, System. Phones get a drawer.
- Both read `src/shared/constants/dashboardNav.js`, which also feeds the Ctrl+K palette. The account menu is the only visible switch between shells; access is enforced by `dashboardGuard`.
- The shell prints the page title and description from `src/shared/constants/pageMeta.js`. **Pages never render their own `h1`.** Page-level controls go in `<PageActions>`, which mounts them on the title row, primary action last.
- `basic-chat` and `console-log` are full-bleed: they own their height and print no title.

## Components

Import primitives from `@/shared/components/ui/*`. The wrappers in `@/shared/components` (`Button`, `Card`, `Modal`, `Input`, `Select`, `Toggle`, `Badge`) keep an older prop shape and are fine to keep using.

- **Button**: one `default` per view. `outline` for secondary, `ghost` for tertiary and icon buttons, `destructive` only for the confirming button, `card` for adding credit, `field` on green.
- **PrepaidCard**: the signature object, a balance or one key. At most one per app screen.
- **PunchMeter**: a row of holes punched as an allowance is used. For anything that runs out: key limits, balances, provider quota. Not for plain shares; use a bar.
- **StatTile** in `.tile-grid`: a strip of figures in one card. Three to five figures that lead to a decision; not a wall.
- **Table** (`ui/table`): `numeric` for figures, `TableSortButton` for sorting. Row actions sit in a final column, visible without hover (an overflow menu past two). On phones hide secondary columns or stack; never clip.
- **Tabs**: underlined, for sections of a page. **SegmentedControl**: 2–5 exclusive choices such as a time range.
- **StatusPill / Badge**: a dot or tint and a word.
- **EmptyState**: what will appear here, and the action that makes it appear.
- **Skeleton** in the shape of the content while loading. A spinner only inside a button or on a refresh icon.
- **Alert** for an in-page problem: what happened and what to do. Toasts (`notify`) confirm finished actions.
- Icons: lucide, or `<Icon name>` which maps to lucide. Never icon-font markup, never emoji.

## Layout

- App content is capped by the shell. Sections are 24px apart (`gap-6`), card padding is 20–24px.
- Lead with what the person came for. Rare settings go behind a disclosure, dialog or sheet.
- Forms: one column up to about 36rem, label above, hint below, errors beside the field. Settings read as rows: name and explanation left, control right.
- Everything works at 390px with no sideways page scroll. Touch targets are at least 36px, 44px on public pages.

## Motion

150ms colour changes, 200–300ms for things that move, `ease-snappy`. Motion shows a change of state; nothing loops except loading. `prefers-reduced-motion` turns it off.

## Words

Plain, short, specific. Buttons name the action ("Create key"), not "Submit". Errors say what to do next. Say "account", "balance", "key", "route", "provider", "model", "rate" and keep to them. No plans, tiers or claims the product doesn't have. New English strings need a Vietnamese entry in `public/i18n/literals/vi.json`; text that changes at runtime should be its own node, because translation matches whole text nodes.

## Accessibility

Every control has a name, a visible focus ring and keyboard access. `aria-pressed` on toggles, `aria-sort` on sorted columns, `role="status"` on loading, `role="alert"` on form errors. State is never colour alone.
