import type { MetadataRoute } from "next";
export const dynamic = "force-static";
import { siteConfig } from "@/content/site.config";
import { STAGING } from "@/lib/staging";
export default function robots(): MetadataRoute.Robots {
  if (STAGING) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin/"] }, sitemap: `${siteConfig.url}/sitemap.xml` };
}
