"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { formatRate, tokensForBalance } from "@/shared/utils/rates";
import EmptyState from "@/shared/components/EmptyState";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";

/** Example balances, not plans: any amount can be loaded. */
const AMOUNTS = [5, 10, 20, 50];
const ROWS = 8;

function RateBoard({ picked, onPick }) {
  const { models, loading, error } = usePublishedModels();
  // Priced models first: this board answers "what does it buy", and an unpriced row can't.
  const rows = useMemo(
    () =>
      [...models]
        .sort((a, b) => Number(Boolean(b.pricing)) - Number(Boolean(a.pricing)))
        .slice(0, ROWS),
    [models],
  );

  return (
    <section aria-labelledby="rate-board" className="overflow-hidden rounded-xl border bg-card text-card-foreground">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <h2 id="rate-board" className="font-display text-xl">
          What ${picked} buys today
        </h2>
        <SegmentedControl
          ariaLabel="Example balance"
          size="lg"
          value={picked}
          onChange={onPick}
          options={AMOUNTS.map((usd) => ({ value: usd, label: `$${usd}` }))}
        />
      </div>

      {loading ? (
        <div className="grid gap-3 px-6 pb-6" role="status" aria-label="Loading rates">
          {Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-11" />)}
        </div>
      ) : error ? (
        <EmptyState compact title="The rates did not load" description={`${error}. Reload the page to try again.`} className="pb-10" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No models are published yet"
          description="Rates appear here as soon as the administrator publishes a model."
          className="pt-4"
        />
      ) : (
        <Table className="max-md:block">
          <TableHeader className="max-md:hidden">
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead numeric>Input per 1M</TableHead>
              <TableHead numeric>Output per 1M</TableHead>
              <TableHead numeric>Input tokens for ${picked}</TableHead>
              <TableHead numeric>Output tokens for ${picked}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {rows.map((model) => (
              <TableRow key={model.id} className="max-md:grid max-md:grid-cols-2 max-md:gap-x-4 max-md:gap-y-1 max-md:px-5 max-md:py-3.5">
                <TableCell className="max-md:col-span-2 max-md:p-0!">
                  <span className="flex min-w-0 items-center gap-3">
                    <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-8" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{model.id}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">{model.provider}</span>
                    </span>
                  </span>
                </TableCell>
                <TableCell numeric className="max-md:hidden">{formatRate(model.pricing?.input)}</TableCell>
                <TableCell numeric className="max-md:hidden">{formatRate(model.pricing?.output)}</TableCell>
                <TableCell numeric className="text-[15px] font-semibold max-md:p-0! max-md:text-left">
                  <span className="block text-xs font-medium text-muted-foreground md:hidden">Input tokens</span>
                  {tokensForBalance(picked, model.pricing?.input)}
                </TableCell>
                <TableCell numeric className="text-[15px] font-semibold max-md:p-0! max-md:text-left">
                  <span className="block text-xs font-medium text-muted-foreground md:hidden">Output tokens</span>
                  {tokensForBalance(picked, model.pricing?.output)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {rows.length > 0 ? (
        <div className="flex flex-col gap-3 border-t px-5 py-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Each column spends the whole balance on one kind of token. A real call uses both.</p>
          <Button asChild variant="link" className="h-auto p-0">
            <Link href="/models">
              All {models.length} rates
              <ArrowRight />
            </Link>
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export default function RateSection() {
  const [picked, setPicked] = useState(10);

  return (
    <>
      <section className="mx-auto w-full max-w-[1200px] px-5 pb-16 pt-16 sm:px-8 sm:pb-20 sm:pt-28">
        <h1 className="font-display text-[clamp(2.75rem,7vw,5.25rem)] leading-[0.98] tracking-[-0.035em]">
          Load a balance.
          <br />
          Call any model.
        </h1>
        <p className="mt-7 max-w-[52ch] text-pretty text-lg text-muted-foreground">
          Prepaid access to AI models through one OpenAI-compatible API. Every call is charged to your balance at that model&rsquo;s published rate.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/login?mode=register">Create an account</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/models">See all rates</Link>
          </Button>
        </div>
      </section>
      <div className="mx-auto w-full max-w-[1200px] px-3 sm:px-8">
        <RateBoard picked={picked} onPick={setPicked} />
      </div>
    </>
  );
}
