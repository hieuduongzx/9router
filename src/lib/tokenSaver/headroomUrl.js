import { DEFAULT_HEADROOM_URL } from "@/lib/headroom/detect";

/**
 * Address of the compression service for one account.
 *
 * The server itself calls this address with the conversation in the body, so only
 * an administrator may choose it. For anyone else a stored value is ignored (older
 * versions accepted one) and the server-wide address is used.
 */
export function resolveHeadroomUrl({ role, prefs, settings } = {}) {
  const own = role === "admin" ? prefs?.headroomUrl : null;
  return own || settings?.headroomUrl || DEFAULT_HEADROOM_URL;
}

/** True for an absolute http(s) address. */
export function isHttpUrl(value) {
  if (typeof value !== "string") return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
