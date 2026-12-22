"use client";
import { useState } from "react";
import type { Img, Vid, VidPair } from "@/content/media";
import { Photo } from "./Photo";
import { useVideoChoice } from "@/lib/useVideoChoice";

function Poster({ m, d, eager }: { m?: Vid; d?: Vid; eager?: boolean }) {
  const desk = d ?? m, mob = m ?? d;
  if (!desk?.posterWebp) return null;
  return (
    <picture>
      {mob?.posterAvif && <source media="(max-width: 767px), (orientation: portrait)" type="image/avif" srcSet={mob.posterAvif} />}
      {mob?.posterWebp && <source media="(max-width: 767px), (orientation: portrait)" type="image/webp" srcSet={mob.posterWebp} />}
      {desk.posterAvif && <source type="image/avif" srcSet={desk.posterAvif} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={desk.posterWebp} alt="" width={desk.w} height={desk.h} fetchPriority={eager ? "high" : undefined} decoding="async" className="absolute inset-0 -z-20 size-full object-cover max-md:origin-bottom max-md:scale-[1.22]" />
    </picture>
  );
}

/**
 * Fondo del hero: poster (siempre) + video (solo si corresponde). Sin archivos cargados no renderiza nada.
 * `respaldo` (imagen elegida en el panel) reemplaza al póster: es lo que se ve mientras carga el video o si no carga.
 */
export function HeroVideo({ pair, respaldo }: { pair: VidPair; respaldo?: Img }) {
  const v = useVideoChoice(pair);
  const [ready, setReady] = useState(false);
  return (
    <div className="hero-media absolute inset-0 -z-20">
      {respaldo ? <Photo img={respaldo} alt="" fill priority className="-z-20 max-md:origin-bottom max-md:scale-[1.22]" /> : <Poster m={pair.mobile} d={pair.desktop} eager />}
      {v && (
        <video key={v.mp4 ?? v.webm} onPlaying={() => setReady(true)} autoPlay muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1} className={`absolute inset-0 -z-20 size-full object-cover max-md:origin-bottom max-md:scale-[1.22] transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
          {v.webm && <source src={v.webm} type="video/webm" />}
          {v.mp4 && <source src={v.mp4} type="video/mp4" />}
        </video>
      )}
    </div>
  );
}
