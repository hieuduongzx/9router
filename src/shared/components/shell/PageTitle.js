"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";

import ProviderIcon from "../ProviderIcon";
import { getPageMeta } from "@/shared/constants/pageMeta";

const SLOT_ID = "page-actions";
const noop = () => () => {};

/** Where you are, printed in the top bar: parents as links, then this page. */
export function PageCrumbs() {
  const { title, titleIsName, breadcrumbs } = getPageMeta(usePathname());
  if (!title) return null;
  const parents = breadcrumbs.slice(0, -1);
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
      {parents.map((crumb) => (
        <span key={`${crumb.label}-${crumb.href}`} className="flex shrink-0 items-center gap-1.5 text-muted-foreground max-sm:hidden">
          <Link href={crumb.href} className="rounded-sm outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
            {crumb.label}
          </Link>
          <ChevronRight aria-hidden className="size-3" />
        </span>
      ))}
      <span aria-current="page" className="min-w-0 truncate" data-i18n-skip={titleIsName ? "true" : undefined}>
        {parents.length ? breadcrumbs[breadcrumbs.length - 1].label : title}
      </span>
    </nav>
  );
}

/**
 * The one page heading. The shell prints it from `pageMeta`, so pages never
 * render their own `h1`; they mount controls into its right side with
 * `<PageActions>`.
 */
export default function PageTitle() {
  const { title, titleIsName, quiet, description, breadcrumbs } = getPageMeta(usePathname());
  if (!title) return null;
  if (quiet) return <h1 className="sr-only">{title}</h1>;
  const current = breadcrumbs[breadcrumbs.length - 1];

  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="font-display flex min-w-0 items-center gap-2.5 text-xl leading-7">
          {current?.image ? (
            <ProviderIcon
              src={current.image}
              alt=""
              size={24}
              className="size-6 shrink-0 rounded-sm object-contain"
              fallbackText={String(current.label).slice(0, 2).toUpperCase()}
            />
          ) : null}
          <span className="min-w-0 break-words" data-i18n-skip={titleIsName ? "true" : undefined}>{title}</span>
        </h1>
        {description ? <p className="mt-0.5 max-w-[70ch] text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div id={SLOT_ID} className="flex shrink-0 flex-wrap items-center gap-2 empty:hidden" />
    </div>
  );
}

/**
 * Page-level actions, rendered on the title row. The primary action goes last.
 *
 *   <PageActions><PeriodDropdown … /><Button>Create key</Button></PageActions>
 */
export function PageActions({ children }) {
  const slot = useSyncExternalStore(noop, () => document.getElementById(SLOT_ID), () => null);
  return slot ? createPortal(children, slot) : null;
}

PageActions.propTypes = { children: PropTypes.node };
