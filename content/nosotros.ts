import data from "./data/nosotros.json";
import { media, type Img, type VidPair } from "./media";
import { panelImg, panelGallery, panelPair, type PanelRef, type PanelVidRef } from "./panel-media";
import { safeHtml } from "@/lib/richtext";

type Bloque = { activo: boolean; titulo: string; texto: string };
type Raw = {
  historia: { titulo: string; html: string };
  fotos: { local: PanelRef | null; deposito: PanelRef | null; aereas: PanelRef[] | null };
  video: { activo: boolean; titulo: string; video: PanelVidRef | null };
  local: Bloque; zona: Bloque;
  equipo: { activo: boolean; titulo: string; fotos: (PanelRef & { nombre?: string })[] | null };
};
const d = data as unknown as Raw;
/** Texto con renglones en blanco → párrafos. */
const parrafos = (t: string) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

/** Contenido de Nosotros (content/data/nosotros.json, lo reemplaza el panel al publicar). Sin foto/video en el panel → los de npm run media. */
export const nosotros = {
  historia: { titulo: d.historia.titulo, html: safeHtml(d.historia.html) },
  local: panelImg(d.fotos.local) ?? (media.fotos.local[0] as Img | undefined),
  deposito: panelImg(d.fotos.deposito) ?? (media.fotos.deposito[0] as Img | undefined),
  aereas: panelGallery(d.fotos.aereas, media.fotos.dron),
  video: { activo: d.video.activo, titulo: d.video.titulo, pair: (panelPair(d.video.video) ?? media.local) as VidPair },
  bloqueLocal: { ...d.local, parrafos: parrafos(d.local.texto) },
  zona: { ...d.zona, parrafos: parrafos(d.zona.texto) },
  equipo: { activo: d.equipo.activo, titulo: d.equipo.titulo, fotos: panelGallery(d.equipo.fotos, media.fotos.equipo) as (Img & { nombre?: string })[] },
};
