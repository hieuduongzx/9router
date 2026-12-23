"use client";

import { useSyncExternalStore } from "react";

/**
 * The OpenAI-compatible base URL clients should point at: this dashboard's own
 * origin + `/v1` (the gateway and dashboard are one server; `next.config.mjs`
 * rewrites `/v1/*` to `/api/v1/*`).
 *
 * Read through `useSyncExternalStore` so the server render and hydration agree
 * (empty string) and the client fills it in without a setState-in-effect.
 * Returns `{ baseUrl, display }` — `display` drops the scheme for compact UI
 * like the header pill (`localhost:20128/v1`).
 */
const noopSubscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => "";

export function useGatewayBaseUrl() {
  const origin = useSyncExternalStore(noopSubscribe, getOrigin, getServerOrigin);
  if (!origin) return { baseUrl: "", display: "" };
  const baseUrl = `${origin}/v1`;
  return { baseUrl, display: baseUrl.replace(/^https?:\/\//, "") };
}
