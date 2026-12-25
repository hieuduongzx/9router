import { headers } from "next/headers";

import { getPublicOrigin } from "@/lib/auth/oidc";

/** Pages anyone can open, in the order a search engine should care about them. */
export const PUBLIC_PATHS = ["/", "/models", "/ranking"];

const LOOPBACK = /\/\/(?:localhost|127\.|0\.0\.0\.0|\[::1\])/;

/** Address this server is reached at. It is only known per request. */
export async function getSiteOrigin() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost";
  const origin = getPublicOrigin({ headers: requestHeaders, url: `http://${host}/` });
  // BASE_URL is often left at the example's localhost, which helps no crawler.
  if (LOOPBACK.test(origin) && !LOOPBACK.test(`//${host}`)) {
    return `${requestHeaders.get("x-forwarded-proto") || "https"}://${host}`;
  }
  return origin;
}
