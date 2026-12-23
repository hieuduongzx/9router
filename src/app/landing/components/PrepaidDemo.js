"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { cn } from "@/shared/utils/cn";
import { formatRate, tokensForBalance } from "@/shared/utils/rates";
import BrandMark from "@/shared/components/BrandMark";
import EmptyState from "@/shared/components/EmptyState";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import PunchMeter from "@/shared/components/PunchMeter";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";

/** Example balances, not plans: any amount can be loaded. */
const CARDS = [
  { usd: 5, tone: "bg-denom-sky" },
  { usd: 10, tone: "bg-denom-yellow" },
  { usd: 20, tone: "bg-denom-coral" },
  { usd: 50, tone: "bg-denom-pink" },
];
const ROWS = 8;

/** Resting places in the fan, front card first. */
const FAN = [
  "z-40 rotate-[-5deg]",
  "z-30 translate-x-[7%] -translate-y-[27%] rotate-[1deg]",
  "z-20 translate-x-[13%] -translate-y-[51%] rotate-[6deg]",
  "z-10 translate-x-[17%] -translate-y-[73%] rotate-[11deg]",
];

function CardFan({ picked, onPick, address }) {
  const start = CARDS.findIndex((card) => card.usd === picked);
  return (
    <div role="group" aria-label="Example balance" className="relative mx-auto mt-[46%] aspect-[1.586] w-[82%] max-w-[430px] lg:mt-[34%]">
      {CARDS.map((card, index) => {
        const place = (index - start + CARDS.length) % CARDS.length;
        const front = place === 0;
        return (
          <button
            key={card.usd}
            type="button"
            aria-pressed={front}
            aria-label={`$${card.usd} balance`}
            onClick={() => onPick(card.usd)}
            className={cn(
              "@container absolute inset-0 flex flex-col justify-between rounded-xl p-[6%] text-left text-denom-ink outline-none",
              "transition-transform duration-500 ease-snappy focus-visible:ring-4 focus-visible:ring-white",
              card.tone,
              FAN[place],
            )}
          >
            <span className="flex w-full items-start justify-between">
              <span className={cn("font-denom origin-top-left text-[27cqw] transition-transform duration-500 ease-snappy", front ? "" : "scale-[0.42]")}>${card.usd}</span>
              <BrandMark tone="current" className={cn("size-[13cqw] origin-top-right transition-transform duration-500 ease-snappy [--mark-line:white]", front ? "" : "scale-[0.7]")} />
            </span>
            <span className="block w-full">
              <span className="mb-[4cqw] block truncate font-mono text-[max(3.6cqw,11px)]" data-i18n-skip="true">{address || " "}</span>
              <PunchMeter used={0} cells={24} onCard label="Unused balance" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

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
    <section aria-labelledby="rate-board" className="overflow-hidden rounded-xl bg-card text-card-foreground">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <h2 id="rate-board" className="font-display text-2xl">
          What ${picked} buys today
        </h2>
        <div role="group" aria-label="Example balance" className="flex gap-1.5">
          {CARDS.map((card) => (
            <button
              key={card.usd}
              type="button"
              aria-pressed={picked === card.usd}
              onClick={() => onPick(card.usd)}
              className={cn(
                "h-9 min-w-14 rounded-md px-3 text-sm font-bold outline-none transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/60",
                picked === card.usd ? cn(card.tone, "text-denom-ink") : "bg-secondary text-secondary-foreground hover:bg-accent",
              )}
            >
              ${card.usd}
            </button>
          ))}
        </div>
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
                <TableCell className="max-md:col-span-2 max-md:p-0">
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
                <TableCell numeric className="text-base font-bold max-md:p-0 max-md:text-left">
                  <span className="block text-xs font-medium text-muted-foreground md:hidden">Input tokens</span>
                  {tokensForBalance(picked, model.pricing?.input)}
                </TableCell>
                <TableCell numeric className="text-base font-bold max-md:p-0 max-md:text-left">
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

/** Hero and rate board share one state: the card on top sets the board's balance. */
export default function PrepaidDemo() {
  const [picked, setPicked] = useState(10);
  const { display } = useGatewayBaseUrl();

  return (
    <>
      <section className="on-field overflow-hidden bg-field pb-40 text-field-foreground">
        <div className="mx-auto grid w-full max-w-[1280px] items-center gap-8 px-5 pt-8 sm:px-8 lg:grid-cols-[1.12fr_1fr] lg:gap-6 lg:pt-10">
          <div>
            <h1 className="font-denom text-[clamp(2.85rem,6.4vw,5.5rem)]">
              Load a balance.
              <br />
              Call any model.
            </h1>
            <p className="mt-6 max-w-[48ch] text-pretty text-lg text-field-muted">
              Prepaid access to AI models through one OpenAI-compatible API. Every call is charged to your balance at that model&rsquo;s published rate.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="card" size="lg">
                <Link href="/login?mode=register">Create an account</Link>
              </Button>
              <Button asChild variant="field" size="lg">
                <Link href="/models">See all rates</Link>
              </Button>
            </div>
          </div>
          <CardFan picked={picked} onPick={setPicked} address={display} />
        </div>
      </section>
      <div className="relative z-10 mx-auto -mt-24 w-full max-w-[1280px] px-3 sm:px-8">
        <RateBoard picked={picked} onPick={setPicked} />
      </div>
    </>
  );
}
