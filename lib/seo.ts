import type { Metadata } from "next";
import { siteConfig as s } from "@/content/site.config";
import { media } from "@/content/media";

/** Imagen general para compartir (npm run media). Cada página puede tener la suya desde el panel (SEO → Imagen para compartir). */
export const OG_DEFAULT = media.og ?? "/brand/og-default.png";

/** Metadatos completos por página: title/description únicos, canonical, Open Graph y Twitter con la imagen compartida. */
export function pageMeta({ title, description, path, og }: { title: string; description: string; path: string; og?: string }): Metadata {
  const OG_IMAGE = og ?? OG_DEFAULT;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "es_AR", siteName: s.nombre, url: path, title, description, images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: `${s.nombre}: corralón en ${s.direccion.localidad}` }] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}

import seo from "@/content/data/seo.json";
import ogData from "@/content/data/og.json";
import { panelCrop, type PanelRef } from "@/content/panel-media";
const og = (k: keyof typeof ogData) => panelCrop(ogData[k] as PanelRef | null, 1200, 630);

/** Título y descripción de cada página: se editan desde el panel (content/data/seo.json). */
export const PAGES = {
  inicio: { path: "/", ...seo.inicio, og: og("inicio") },
  nosotros: { path: "/nosotros/", ...seo.nosotros, og: og("nosotros") },
  productos: { path: "/productos/", ...seo.productos, og: og("productos") },
  mayoristas: { path: "/mayoristas/", ...seo.mayoristas, og: og("mayoristas") },
  contacto: { path: "/contacto/", ...seo.contacto, og: og("contacto") },
} as const;

export const abs = (path: string) => `${s.url}${path}`;

export const breadcrumb = (items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
});
