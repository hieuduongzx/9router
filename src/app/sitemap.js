import { PUBLIC_PATHS, getSiteOrigin } from "@/lib/publicSite";

export default async function sitemap() {
  const origin = await getSiteOrigin();
  return PUBLIC_PATHS.map((path) => ({ url: `${origin}${path === "/" ? "" : path}`, changeFrequency: "daily" }));
}
