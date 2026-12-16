import type { ReactNode } from "react";
import type { Img } from "@/content/media";
import { Photo } from "./Photo";

/**
 * Sección "ventana": la foto queda quieta y la sección se desliza por encima.
 * Técnica: la sección recorta con clip-path: inset(0) y la foto va con position: fixed dentro (sin background-attachment).
 * Funciona en iOS Safari y Chrome Android. Fallback (sin clip-path, o con reduced motion): foto normal, estática, dentro de la sección.
 * La foto es un <picture> AVIF/WebP optimizado. El velo oscuro (overlay) mantiene el contraste AA del texto.
 */
export function Window({ img, alt = "", overlay = "bg-carbon/70", className = "", children, sizes = "100vw" }: { img: Img; alt?: string; overlay?: string; className?: string; children?: ReactNode; sizes?: string }) {
  return (
    <div className={`win on-dark relative isolate overflow-hidden bg-carbon text-white ${className}`}>
      <div className="win-img -z-20"><Photo img={img} alt={alt} fill sizes={sizes} /></div>
      <div className={`absolute inset-0 -z-10 ${overlay}`} />
      {children}
    </div>
  );
}
