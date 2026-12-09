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

export const PAGES = {
  inicio: { path: "/", title: "Corralón en San Andrés de Giles | Gastaldi Campo y Construcción", description: "Corralón en San Andrés de Giles, Ruta 7 km 98: hierros, chapas, construcción en seco, maderas, pisos, sanitarios y aberturas. Consultá por WhatsApp." },
  nosotros: { path: "/nosotros/", title: "Nosotros: corralón familiar en Giles | Gastaldi Campo", description: "Empresa familiar de San Andrés de Giles, sobre la Ruta 7 km 98. Materiales de construcción y para el campo, con depósito propio y atención personalizada." },
  productos: { path: "/productos/", title: "Materiales de construcción en San Andrés de Giles | Gastaldi", description: "Molduras, construcción en seco, hierros, chapas, pisos, sanitarios, aberturas y más en Giles. Corte láser. Consultá precio y disponibilidad por WhatsApp." },
  mayoristas: { path: "/mayoristas/", title: "Venta mayorista de materiales en Giles | Gastaldi Campo", description: "Venta mayorista para constructoras, arquitectos y corralones de San Andrés de Giles y la zona. Precio por volumen, logística y asesoramiento. Pedí cotización." },
  contacto: { path: "/contacto/", title: "Contacto y cómo llegar: Ruta 7 km 98, Giles | Gastaldi", description: "Gastaldi Campo y Construcción: Ruta 7 km 98, San Andrés de Giles. Horarios, mapa, dos líneas de WhatsApp y formulario de consulta. Respondemos a la brevedad." },
} as const;

export const abs = (path: string) => `${s.url}${path}`;

export const breadcrumb = (items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
});
