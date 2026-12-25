import { getSiteOrigin } from "@/lib/publicSite";

export default async function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/dashboard", "/login", "/v1"] },
    sitemap: `${await getSiteOrigin()}/sitemap.xml`,
  };
}
