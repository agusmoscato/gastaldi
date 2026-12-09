"use client";
import { useEffect, useRef } from "react";
import type { VidPair, Vid } from "@/content/media";
import { useVideoChoice } from "@/lib/useVideoChoice";

/** Video decorativo en loop y sin sonido: solo reproduce mientras está visible en pantalla. */
export function LoopVideo({ pair, className = "" }: { pair: VidPair; className?: string }) {
  const v = useVideoChoice(pair);
  const ref = useRef<HTMLVideoElement>(null);
  const poster: Vid | undefined = pair.desktop ?? pair.mobile;
  const mob = pair.mobile ?? pair.desktop;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) el.play().catch(() => {}); else el.pause(); }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [v]);

  return (
    <div className={`relative overflow-hidden bg-carbon ${className}`}>
      {poster?.posterWebp && (
        <picture>
          {mob?.posterAvif && <source media="(max-width: 767px), (orientation: portrait)" type="image/avif" srcSet={mob.posterAvif} />}
          {mob?.posterWebp && <source media="(max-width: 767px), (orientation: portrait)" type="image/webp" srcSet={mob.posterWebp} />}
          {poster.posterAvif && <source type="image/avif" srcSet={poster.posterAvif} />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster.posterWebp} alt="" loading="lazy" decoding="async" width={poster.w} height={poster.h} className="absolute inset-0 size-full object-cover" />
        </picture>
      )}
      {v && (
        <video ref={ref} key={v.mp4 ?? v.webm} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} className="absolute inset-0 size-full object-cover">
          {v.webm && <source src={v.webm} type="video/webm" />}
          {v.mp4 && <source src={v.mp4} type="video/mp4" />}
        </video>
      )}
    </div>
  );
}
