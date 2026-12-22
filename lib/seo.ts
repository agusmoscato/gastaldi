import type { Metadata } from "next";
import { siteConfig as s } from "@/content/site.config";
import { media } from "@/content/media";

export const OG_IMAGE = media.og ?? "/brand/og-default.png";

/** Metadatos completos por página: title/description únicos, canonical, Open Graph y Twitter con la imagen compartida. */
export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "es_AR", siteName: s.nombre, url: path, title, description, images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: `${s.nombre}: corralón en ${s.direccion.localidad}` }] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}

import seo from "@/content/data/seo.json";

/** Título y descripción de cada página: se editan desde el panel (content/data/seo.json). */
export const PAGES = {
  inicio: { path: "/", ...seo.inicio },
  nosotros: { path: "/nosotros/", ...seo.nosotros },
  productos: { path: "/productos/", ...seo.productos },
  mayoristas: { path: "/mayoristas/", ...seo.mayoristas },
  contacto: { path: "/contacto/", ...seo.contacto },
} as const;

export const abs = (path: string) => `${s.url}${path}`;

export const breadcrumb = (items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
});
