"use client";

import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";

import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import { cn } from "@/shared/utils/cn";
import { formatRate } from "@/shared/utils/rates";

const TURN_MS = 2600;
/** When in a turn the cursor presses the toggle; matches `reel-press` in globals.css. */
const PRESS_MS = 900;
const STEP = 62;
const MAX_CARDS = 14;
/** The wheel needs cards above, below and one entering on each side. */
const MIN_CARDS = 7;

function Toggle({ on }) {
  return (
    <span className={cn("flex h-4 w-7 shrink-0 items-center rounded-[4px] p-0.5 transition-colors duration-200", on ? "bg-live" : "bg-white/15")}>
      <span className={cn("size-3 rounded-[2px] transition-transform duration-200 ease-snappy", on ? "translate-x-3 bg-live-foreground" : "bg-white")} />
    </span>
  );
}
Toggle.propTypes = { on: PropTypes.bool };

/**
 * Which models, at which price: the published list turning past, each switched
 * on for a key. `fallback` takes its place while no price is published.
 */
export default function ModelReel({ models, loading, fallback = null }) {
  const cards = useMemo(() => {
    const priced = models.filter((model) => model.pricing?.input != null).slice(0, MAX_CARDS);
    if (!priced.length) return [];
    const copies = Math.ceil(MIN_CARDS / priced.length);
    return Array.from({ length: copies }, (_, copy) => priced.map((model) => ({ ...model, slot: `${model.id}-${copy}` }))).flat();
  }, [models]);
  const [active, setActive] = useState(0);
  const [pressed, setPressed] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!cards.length || held) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const still = setTimeout(() => setPressed(true), 0);
      return () => clearTimeout(still);
    }
    const press = setTimeout(() => setPressed(true), PRESS_MS);
    const turn = setTimeout(() => {
      setPressed(false);
      setActive((index) => (index + 1) % cards.length);
    }, TURN_MS);
    return () => {
      clearTimeout(press);
      clearTimeout(turn);
    };
  }, [active, cards.length, held]);

  if (!loading && !cards.length) return fallback;
  const count = cards.length;

  return (
    <div aria-hidden className="reel relative mx-auto h-[310px] w-full max-w-[330px]" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
      {loading
        ? [-2, -1, 0, 1, 2].map((offset) => (
            <div key={offset} className="absolute inset-x-1.5 top-1/2 -mt-7 h-14 rounded-md border bg-card" style={{ transform: `translateY(${offset * STEP}px) rotateX(${offset * -14}deg)` }} />
          ))
        : cards.map((model, index) => {
            // Signed distance from the front card, the short way round the wheel.
            const ahead = (index - active + count) % count;
            const offset = ahead > count / 2 ? ahead - count : ahead;
            const near = Math.abs(offset);
            const front = offset === 0;
            return (
              <div
                key={model.slot}
                className={cn(
                  "reel-card absolute inset-x-1.5 top-1/2 -mt-7 flex h-14 items-center gap-3 rounded-md border px-3.5",
                  front ? "z-10 border-white/20 bg-secondary" : "border-border bg-card",
                )}
                style={{
                  transform: `translateY(${offset * STEP}px) rotateX(${offset * -14}deg) scale(${front ? 1.03 : 1 - near * 0.012})`,
                  opacity: near > 2 ? 0 : [1, 0.94, 0.79][near],
                }}
              >
                <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-6" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold">{model.id}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    <span className="font-medium text-forecast-foreground">{formatRate(model.pricing.input)}</span> <span>per 1M input</span>
                  </span>
                </span>
                <span className="relative">
                  <Toggle on={offset < 0 || (front && pressed)} />
                  {front ? (
                    <svg key={active} viewBox="0 0 20 24" className="reel-cursor absolute left-3.5 top-2 z-20 h-5 w-4 drop-shadow motion-reduce:hidden">
                      <path d="M2 1.5v17l4.4-4 2.7 6.6 3.1-1.3-2.7-6.4 6-.5L2 1.5Z" fill="white" stroke="black" strokeWidth="1.4" strokeLinejoin="round" />
                    </svg>
                  ) : null}
                </span>
              </div>
            );
          })}
    </div>
  );
}

ModelReel.propTypes = { models: PropTypes.array.isRequired, loading: PropTypes.bool, fallback: PropTypes.node };
