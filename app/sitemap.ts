import type { MetadataRoute } from "next";
import { siteConfig } from "@/content/site.config";
import { PAGES } from "@/lib/seo";
export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return Object.values(PAGES).map((p) => ({ url: `${siteConfig.url}${p.path}`, lastModified: now, changeFrequency: "monthly", priority: p.path === "/" ? 1 : 0.8 }));
}
