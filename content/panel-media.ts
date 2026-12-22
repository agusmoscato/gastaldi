import type { Img, Vid, VidPair } from "./media";
import raw from "./media.panel.generated.json";

/** Cómo llega una foto del panel en los JSON de content/data. */
export type PanelRef = { media: string; alt?: string; foco?: { x: number; y: number } };
/** Video del panel: claves de las versiones ya generadas (escritorio y celular). */
export type PanelVidRef = { desktop?: string; mobile?: string };

/** Generado por scripts/panel-media.mjs. Vacío si no corrió (el build usa las fotos y videos de npm run media). */
const gen = raw as unknown as { images?: Record<string, Img & { crops?: Record<string, string> }>; videos?: Record<string, Vid> };

/** Foto del panel lista para <Photo>, o undefined si todavía no se procesó. */
export function panelImg(ref?: PanelRef | null): Img | undefined {
  const g = ref && gen.images?.[ref.media];
  if (!g) return undefined;
  return { base: g.base, w: g.w, h: g.h, widths: g.widths, ...(ref.alt ? { alt: ref.alt } : {}), ...(ref.foco ? { pos: `${ref.foco.x}% ${ref.foco.y}%` } : {}) };
}
/** Recorte fijo generado al publicar (p. ej. la imagen para compartir de 1200×630 en el punto de foco), o undefined. */
export function panelCrop(ref: PanelRef | null | undefined, w: number, h: number): string | undefined {
  if (!ref) return undefined;
  const x = Math.round(ref.foco?.x ?? 50), y = Math.round(ref.foco?.y ?? 50);
  return gen.images?.[ref.media]?.crops?.[`${w}x${h}@${x},${y}`];
}
/** Galería: null = nunca se editó en el panel → la de npm run media. Una lista (aunque vacía) manda. */
export function panelGallery<T extends PanelRef>(refs: T[] | null | undefined, fallback: Img[]): (Img & Omit<T, keyof PanelRef>)[] {
  if (refs == null) return fallback as (Img & Omit<T, keyof PanelRef>)[];
  return refs.flatMap(({ media, alt, foco, ...rest }) => { const i = panelImg({ media, alt, foco }); return i ? [{ ...i, ...rest }] : []; });
}
/** Par de videos del panel, o undefined si no hay ninguno generado (el build usa los de npm run media). */
export function panelPair(ref?: PanelVidRef | null): VidPair | undefined {
  const d = ref?.desktop ? gen.videos?.[ref.desktop] : undefined, m = ref?.mobile ? gen.videos?.[ref.mobile] : undefined;
  return d || m ? { desktop: d, mobile: m } : undefined;
}
