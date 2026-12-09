import raw from "./media.generated.json";

/** Imagen optimizada por `npm run media`: archivos `${base}-${ancho}.avif|webp` en /public. */
export type Img = { base: string; w: number; h: number; widths: number[]; alt?: string };
/** Video optimizado: MP4 + WebM + poster. */
export type Vid = { mp4?: string; webm?: string; posterAvif?: string; posterWebp?: string; w?: number; h?: number };
export type VidPair = { desktop?: Vid; mobile?: Vid };
export type Logo = { src: string; w: number; h: number; tipo: "svg" | "png" };

export type Media = {
  logo: Logo | null;
  favicon: string | null;
  appleTouch: string | null;
  og: string | null;
  hero: VidPair;
  local: VidPair;
  fotos: Record<"local" | "deposito" | "equipo" | "galeria" | "dron", Img[]>;
  rubros: Record<string, Img>;
  productos: Record<string, Img>;
};

/** Generado por scripts/media.mjs. No editar a mano. */
export const media = raw as unknown as Media;
export const hasVid = (v?: Vid) => !!(v && (v.mp4 || v.webm));
