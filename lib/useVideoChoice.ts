"use client";
import { useEffect, useState } from "react";
import { hasVid, type Vid, type VidPair } from "@/content/media";

/**
 * Elige UN solo video según el dispositivo (vertical en celular, horizontal en escritorio)
 * y no devuelve ninguno con ahorro de datos, conexión lenta o movimiento reducido (queda el poster).
 * Nunca se descargan los dos.
 */
export function useVideoChoice(pair: VidPair): Vid | undefined {
  const [choice, setChoice] = useState<Vid | undefined>();
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const slow = conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (slow || reduce) { setChoice(undefined); return; }
    const mq = matchMedia("(max-width: 767px), (orientation: portrait)");
    const pick = () => {
      const v = mq.matches ? (pair.mobile ?? pair.desktop) : (pair.desktop ?? pair.mobile);
      setChoice(hasVid(v) ? v : undefined);
    };
    // El video se pide recién cuando la página terminó de cargar: el poster ya es el LCP y el video no compite.
    let t: ReturnType<typeof setTimeout>;
    const start = () => { t = setTimeout(pick, 600); };
    if (document.readyState === "complete") start(); else window.addEventListener("load", start, { once: true });
    mq.addEventListener("change", pick);
    return () => { clearTimeout(t); window.removeEventListener("load", start); mq.removeEventListener("change", pick); };
  }, [pair]);
  return choice;
}
