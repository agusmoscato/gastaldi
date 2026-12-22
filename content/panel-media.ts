import type { Img, Vid, VidPair } from "./media";
import raw from "./media.panel.generated.json";

/** Cómo llega una foto del panel en los JSON de content/data. */
export type PanelRef = { media: string; alt?: string; foco?: { x: number; y: number } };
/** Video del panel: claves de las versiones ya generadas (escritorio y celular). */
export type PanelVidRef = { desktop?: string; mobile?: string };

/** Generado por scripts/panel-media.mjs. Vacío si no corrió (el build usa las fotos y videos de npm run media). */
const gen = raw as unknown as { images?: Record<string, Img>; videos?: Record<string, Vid> };

/** Foto del panel lista para <Photo>, o undefined si todavía no se procesó. */
export function panelImg(ref?: PanelRef | null): Img | undefined {
  const g = ref && gen.images?.[ref.media];
  if (!g) return undefined;
  return { base: g.base, w: g.w, h: g.h, widths: g.widths, ...(ref.alt ? { alt: ref.alt } : {}), ...(ref.foco ? { pos: `${ref.foco.x}% ${ref.foco.y}%` } : {}) };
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
