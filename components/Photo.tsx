import type { Img } from "@/content/media";
import { IMG_POS } from "@/content/media-pos";

/** Foto optimizada (AVIF/WebP responsive). Con `fill` ocupa el contenedor (relative). */
export function Photo({ img, alt, sizes = "100vw", priority = false, fill = false, className = "" }: { img: Img; alt: string; sizes?: string; priority?: boolean; fill?: boolean; className?: string }) {
  const set = (ext: string) => img.widths.map((w) => `${img.base}-${w}.${ext} ${w}w`).join(", ");
  const largest = img.widths[img.widths.length - 1];
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${img.base}-${largest}.webp`} alt={alt} width={img.w} height={img.h}
        loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async"
        className={fill ? `absolute inset-0 size-full object-cover ${className}` : className}
        style={img.pos ?? IMG_POS[img.base] ? { objectPosition: img.pos ?? IMG_POS[img.base] } : undefined}
      />
    </picture>
  );
}
