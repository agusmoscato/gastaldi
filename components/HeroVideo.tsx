"use client";
import { useState } from "react";
import { media, type Vid } from "@/content/media";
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

/** Fondo del hero: poster (siempre) + video (solo si corresponde). Sin archivos cargados no renderiza nada. */
export function HeroVideo() {
  const v = useVideoChoice(media.hero);
  const [ready, setReady] = useState(false);
  return (
    <div className="hero-media absolute inset-0 -z-20">
      <Poster m={media.hero.mobile} d={media.hero.desktop} eager />
      {v && (
        <video key={v.mp4 ?? v.webm} onPlaying={() => setReady(true)} autoPlay muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1} className={`absolute inset-0 -z-20 size-full object-cover max-md:origin-bottom max-md:scale-[1.22] transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
          {v.webm && <source src={v.webm} type="video/webm" />}
          {v.mp4 && <source src={v.mp4} type="video/mp4" />}
        </video>
      )}
    </div>
  );
}
