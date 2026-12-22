/**
 * Datos de contacto del negocio: ÚNICA fuente para todo el sitio.
 * Los valores viven en content/data/site.json. Ese archivo lo reemplaza el panel (/admin) al publicar:
 * no lo edites a mano si el panel está en uso.
 * Pendientes de validar con el cliente: ver PENDIENTES.md.
 */
import data from "./data/site.json";

export const siteConfig = {
  ...data,
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://egastaldi.com.ar",
};

export type SiteConfig = typeof siteConfig;
