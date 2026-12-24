"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import Section, { PUBLIC_BUTTON, SectionHeading } from "./Section";

const SHOWN = 6;
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** What people call through this gateway this week. Hidden while there is nothing to show. */
export default function LiveSection() {
  const [data, setData] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/ranking/models?period=7d&sort=tokens&limit=${SHOWN}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => setData(payload))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const models = data?.models || [];
  const total = Number(data?.totalTokens) || 0;
  if (!models.length || !total) return null;
  const top = Number(models[0].totalTokens) || 1;

  return (
    <Section id="ranking" labelledBy="ranking-title">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <SectionHeading id="ranking-title" title="Used most this week">
          <span>{COMPACT.format(total)}</span> <span>tokens in the last 7 days, by model.</span>
        </SectionHeading>
        <Button asChild variant="outline" className={PUBLIC_BUTTON}><Link href="/ranking">Full ranking<ArrowRight /></Link></Button>
      </div>
      <ol className="mt-8 grid gap-1.5 sm:hidden">
        {models.map((model) => {
          const tokens = Number(model.totalTokens) || 0;
          return (
            <li key={model.model} className="relative overflow-hidden rounded-md bg-card">
              <span aria-hidden className="absolute inset-y-0 left-0 bg-white/12" style={{ width: `${(tokens / top) * 100}%` }} />
              <span className="relative flex h-10 items-center justify-between gap-3 px-3.5 text-sm">
                <span className="truncate font-medium" data-i18n-skip="true">{model.model}</span>
                <span className="tabular-nums text-muted-foreground">{((tokens / total) * 100).toFixed(0)}%</span>
              </span>
            </li>
          );
        })}
      </ol>
      <ol className="mt-10 hidden h-56 items-end gap-3 sm:flex">
        {models.map((model) => {
          const tokens = Number(model.totalTokens) || 0;
          return (
            <li key={model.model} className="flex h-full min-w-0 flex-1 flex-col justify-end">
              <span className="mb-1.5 text-xs tabular-nums text-muted-foreground">{((tokens / total) * 100).toFixed(0)}%</span>
              <span aria-hidden className="block w-full rounded-t-sm border border-b-0 border-white/10 bg-linear-to-b from-white/22 to-white/4" style={{ height: `${Math.max(3, (tokens / top) * 74)}%` }} />
              <span className="mt-2 truncate border-t border-grid-line pt-2 font-mono text-xs" title={model.model} data-i18n-skip="true">{model.model}</span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
