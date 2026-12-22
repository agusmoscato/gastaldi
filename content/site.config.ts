/**
 * Datos de contacto del negocio: ÚNICA fuente para todo el sitio.
 * Los valores viven en content/data/site.json. Ese archivo lo reemplaza el panel (/admin) al publicar:
 * no lo edites a mano si el panel está en uso. Pendientes de validar con el cliente: ver PENDIENTES.md.
 */
import data from "./data/site.json";

const d = data.direccion;
/** Búsqueda en Google Maps por nombre + dirección: si la dirección cambia, el mapa y el link cambian con ella. */
const consulta = encodeURIComponent(`${data.nombre}, ${d.calle}, ${d.localidad}, ${d.provincia}`);

export type Horario = { dias: string; horas: string };
export type HorarioSchema = { dias: string[]; abre: string; cierra: string };

export const siteConfig = {
  ...data,
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://egastaldi.com.ar",
  direccion: {
    ...d,
    lat: typeof d.lat === "number" ? d.lat : null,
    lng: typeof d.lng === "number" ? d.lng : null,
    // Link propio del cliente si lo cargó; si no, el automático.
    mapsUrl: d.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${consulta}`,
    mapsEmbed: `https://www.google.com/maps?q=${consulta}&z=15&output=embed`,
  },
  horarios: data.horarios as { general: string; dias: unknown[]; resumen: Horario[]; schema: HorarioSchema[] },
  redes: { ...data.redes, instagramUser: data.redes.instagram.replace(/\/+$/, "").split("/").pop() ?? "" },
};

export type SiteConfig = typeof siteConfig;
