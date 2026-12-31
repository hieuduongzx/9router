"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowRight, Braces, Check, Copy } from "lucide-react";

import BrandMark from "@/shared/components/BrandMark";
import ProviderIcon from "@/shared/components/ProviderIcon";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";

const CLIENTS = [
  { name: "Claude Code", icon: "claude" },
  { name: "Codex", icon: "codex" },
  { name: "Cursor", icon: "cursor" },
  { name: "Your code" },
];

/** What the address answers, for a server nobody has called yet. */
const ENDPOINTS = [
  ["Chat", "/chat/completions"],
  ["Embeddings", "/embeddings"],
  ["Images", "/images/generations"],
  ["Speech", "/audio/speech"],
];

const ROWS = 4;
/** Rows share the height equally, so a row's centre is a fixed share of it. */
const centre = (index, count) => ((index + 0.5) / count) * 100;

function Wires({ count, inward, widths }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full" fill="none">
      {Array.from({ length: count }, (_, index) => {
        const y = centre(index, count);
        const d = inward ? `M0 ${y} C60 ${y} 40 50 100 50` : `M0 50 C60 50 40 ${y} 100 ${y}`;
        return <path key={index} d={d} vectorEffect="non-scaling-stroke" stroke={inward ? "var(--input)" : "var(--chip-requests)"} strokeWidth={widths?.[index] ?? 1.5} />;
      })}
    </svg>
  );
}
Wires.propTypes = { count: PropTypes.number.isRequired, inward: PropTypes.bool, widths: PropTypes.arrayOf(PropTypes.number) };

const ROW = "flex h-11 min-w-0 items-center gap-2 rounded-md border bg-card px-2.5 text-xs font-medium sm:px-3";

/**
 * What the gateway does, drawn with what it knows: the address to call and the
 * models people called this week, each line as thick as its share.
 */
export default function GatewayDrawing({ week }) {
  const { baseUrl } = useGatewayBaseUrl();
  const { copied, copy } = useCopyToClipboard();
  const called = week.total > 0 ? week.models.slice(0, ROWS) : [];
  const live = called.length > 0;
  const top = Number(called[0]?.requests) || 1;
  const count = live ? called.length : ENDPOINTS.length;

  return (
    <div className="mx-auto w-full max-w-[440px]">
      <div className="grid h-[212px] grid-cols-[auto_1.5rem_auto_1.5rem_minmax(0,1fr)] sm:grid-cols-[auto_2.25rem_auto_2.25rem_minmax(0,1fr)]">
        <ul className="grid auto-rows-fr items-center">
          {CLIENTS.map((client) => (
            <li key={client.name} className={ROW}>
              {client.icon ? (
                <ProviderIcon providerId={client.icon} alt="" size={18} className="shrink-0 max-sm:hidden" />
              ) : (
                <span aria-hidden className="flex size-[18px] shrink-0 items-center justify-center rounded-sm bg-secondary max-sm:hidden"><Braces className="size-3" /></span>
              )}
              <span className="truncate">{client.name}</span>
            </li>
          ))}
        </ul>
        <Wires count={CLIENTS.length} inward />
        <div className="flex items-center">
          <span className="flex size-12 items-center justify-center rounded-lg border border-input bg-secondary sm:size-14">
            <BrandMark className="size-6" />
          </span>
        </div>
        <Wires count={count} widths={live ? called.map((model) => 1 + 3 * (Number(model.requests) / top)) : undefined} />
        <ul className="grid auto-rows-fr items-center">
          {live
            ? called.map((model) => (
                <li key={model.model} className={ROW}>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate" title={model.model} data-i18n-skip="true">{model.model}</span>
                    <span className="block truncate font-normal text-muted-foreground"><span className="tabular-nums">{((Number(model.requests) / week.total) * 100).toFixed(0)}%</span> <span>of requests</span></span>
                  </span>
                </li>
              ))
            : ENDPOINTS.map(([label, path]) => (
                <li key={path} className={ROW}>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate">{label}</span>
                    <span className="block truncate font-mono text-[11px] font-normal text-muted-foreground" data-i18n-skip="true">{path}</span>
                  </span>
                </li>
              ))}
        </ul>
      </div>

      <div className="mt-6 flex items-center gap-2 rounded-md border bg-code py-1 pl-3 pr-1">
        <code className="min-w-0 flex-1 truncate text-xs text-code-foreground" data-i18n-skip="true">{baseUrl || "/v1"}</code>
        <button
          type="button"
          onClick={() => copy(baseUrl, "address")}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5"
        >
          {copied === "address" ? <Check aria-hidden /> : <Copy aria-hidden />}
          <span>{copied === "address" ? "Copied" : "Copy address"}</span>
        </button>
      </div>
      {live ? (
        <p className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>Models called most in the last 7 days</span>
          <Link href="/ranking" className="touch-target inline-flex items-center gap-1 rounded-xs font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            <span>Full ranking</span>
            <ArrowRight aria-hidden className="size-3" />
          </Link>
        </p>
      ) : null}
    </div>
  );
}

GatewayDrawing.propTypes = {
  week: PropTypes.shape({ models: PropTypes.array.isRequired, total: PropTypes.number.isRequired }).isRequired,
};
