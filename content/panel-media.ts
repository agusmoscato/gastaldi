import type { Img } from "./media";
import raw from "./media.panel.generated.json";

/** Cómo llega una foto del panel en rubros.json / productos.json. */
export type PanelRef = { media: string; alt?: string; foco?: { x: number; y: number } };

/** Generado por scripts/panel-media.mjs (variantes AVIF/WebP de las fotos subidas al panel). Vacío si no corrió. */
const gen = raw as unknown as Record<string, Img>;

/** Foto del panel lista para <Photo>, o undefined si todavía no se procesó (el build usa la de npm run media). */
export function panelImg(ref?: PanelRef): Img | undefined {
  const g = ref && gen[ref.media];
  if (!g) return undefined;
  return { base: g.base, w: g.w, h: g.h, widths: g.widths, ...(ref.alt ? { alt: ref.alt } : {}), ...(ref.foco ? { pos: `${ref.foco.x}% ${ref.foco.y}%` } : {}) };
}
