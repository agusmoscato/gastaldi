import type { MetadataRoute } from "next";
export const dynamic = "force-static";
import { siteConfig } from "@/content/site.config";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/"] }, sitemap: `${siteConfig.url}/sitemap.xml` };
}
