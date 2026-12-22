import data from "./data/inicio.json";
import { media, type Img, type VidPair } from "./media";
import { panelImg, panelGallery, panelPair, type PanelRef, type PanelVidRef } from "./panel-media";

export type IconName = "grid" | "warehouse" | "chat" | "pin" | "calendar" | "box" | "advice" | "truck" | "volume";
type Raw = {
  portada: { ubicacion: string; titulo: string; subtitulo: string; botonWhatsapp: string; botonProductos: string; video: PanelVidRef | null; respaldo: PanelRef | null };
  franja: { items: { icono: string; titulo: string; bajada: string; activo: boolean }[] };
  ventana: { frase: string; imagen: PanelRef | null };
  laser: { activo: boolean; titulo: string; texto: string; cajas: { titulo: string; bajada: string }[]; boton: string; imagen: PanelRef | null };
  porque: { items: { icono: string; titulo: string; texto: string }[] };
  galeria: { titulo: string; fotos: PanelRef[] | null };
  cta: { titulo: string; boton: string; imagen: PanelRef | null };
};
const d = data as unknown as Raw;

/**
 * Contenido de Inicio (content/data/inicio.json, lo reemplaza el panel al publicar).
 * Foto o video sin cargar en el panel → la de npm run media (media-raw), como antes.
 */
export const inicio = {
  portada: { ...d.portada, video: (panelPair(d.portada.video) ?? media.hero) as VidPair, respaldo: panelImg(d.portada.respaldo) },
  franja: d.franja.items.filter((i) => i.activo).map((i) => ({ ...i, icono: i.icono as IconName })),
  ventana: { frase: d.ventana.frase, imagen: panelImg(d.ventana.imagen) ?? media.fotos.dron[0] as Img | undefined },
  laser: { ...d.laser, imagen: panelImg(d.laser.imagen) ?? media.fotos.laser[0] as Img | undefined },
  porque: d.porque.items.map((i) => ({ ...i, icono: i.icono as IconName })),
  galeria: { titulo: d.galeria.titulo, fotos: panelGallery(d.galeria.fotos, media.fotos.galeria) },
  cta: { ...d.cta, imagen: panelImg(d.cta.imagen) ?? (media.fotos.cta[0] ?? media.fotos.dron[0]) as Img | undefined },
};
