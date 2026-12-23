"use client";

import PropTypes from "prop-types";
import { ExternalLink } from "lucide-react";

const FIELDS = {
  mode: { label: "Mode" },
  defaultModel: { label: "Model", code: true },
  baseUrl: { label: "Endpoint", code: true, isLink: true },
  costPerQuery: { label: "Cost per call", format: (value) => (value === 0 ? "Free" : `$${value.toFixed(4)}`) },
  pricingUrl: { label: "Pricing", format: () => "View pricing", isLink: true },
  freeTier: { label: "Free tier" },
  freeMonthlyQuota: {
    label: "Free quota",
    format: (value) => (value === 0 ? "None" : value >= 999999 ? "Unlimited" : `${value.toLocaleString()} a month`),
  },
  searchTypes: { label: "Types", format: (value) => value.join(", ") },
  formats: { label: "Formats", format: (value) => value.join(", ") },
  maxMaxResults: { label: "Max results" },
  maxCharacters: { label: "Max characters", format: (value) => value.toLocaleString() },
};

const LINK_CLASS = "rounded-sm font-medium underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60";

/** What a media provider offers and costs, as label and value pairs. */
export default function ProviderInfoCard({ config, provider, title = "About this provider" }) {
  if (!config) return null;

  const rows = Object.entries(FIELDS).filter(([key]) => config[key] !== undefined && config[key] !== null && config[key] !== "");
  const keyUrl = provider?.notice?.apiKeyUrl;
  const linkUrl = keyUrl || provider?.website;
  const notice = provider?.notice?.text;

  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {linkUrl ? (
          <a href={linkUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 text-sm ${LINK_CLASS}`}>
            {keyUrl ? "Get an API key" : "Provider website"}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        ) : null}
      </div>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {rows.map(([key, { label, format, code, isLink }]) => {
          const text = format ? format(config[key]) : config[key];
          const valueClass = code ? "font-mono text-[13px] [overflow-wrap:anywhere]" : "break-words";
          return (
            <div key={key} className={`grid min-w-0 grid-cols-[8rem_1fr] items-baseline gap-3 ${code ? "sm:col-span-2" : ""}`}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0">
                {isLink && /^https?:\/\//.test(config[key]) ? (
                  <a href={config[key]} target="_blank" rel="noopener noreferrer" className={`${valueClass} ${LINK_CLASS}`}>{text}</a>
                ) : <span className={valueClass}>{text}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      {notice ? <p className="mt-4 max-w-[75ch] text-sm text-muted-foreground">{notice}</p> : null}
    </section>
  );
}

ProviderInfoCard.propTypes = {
  config: PropTypes.object,
  provider: PropTypes.object,
  title: PropTypes.string,
};
