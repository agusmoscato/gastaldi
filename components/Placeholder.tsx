import type { Img } from "@/content/media";
import { Photo } from "./Photo";

/** Imagen de rubro/producto. Sin foto muestra un panel de chapa de marca para que nunca quede un hueco. */
export function Media({ img, alt, label, className = "", sizes = "(min-width:1024px) 33vw, 100vw", priority }: { img?: Img; alt: string; label: string; className?: string; sizes?: string; priority?: boolean }) {
  if (img) return <Photo img={img} alt={img.alt ?? alt} sizes={sizes} priority={priority} fill className={className} />;
  return (
    <div role="img" aria-label={alt} className={`hatch absolute inset-0 flex items-end bg-carbon-2 p-4 ${className}`}>
      <span aria-hidden="true" className="display text-3xl text-white/20 sm:text-4xl">{label}</span>
    </div>
  );
}
