"use client";
import { useEffect, useState } from "react";
import { siteConfig } from "@/content/site.config";

const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()); // AAAA-MM-DD
const KEY = "aviso-cerrado";

/** Barra fina de aviso (ej. vacaciones). Solo visible entre `desde` y `hasta` de site.config.ts. Cerrable. */
export function AvisoBar() {
  const { texto, desde, hasta, activo } = siteConfig.aviso;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!activo || !texto || !desde || !hasta) return;
    const d = hoy();
    if (d < desde || d > hasta) return;
    if (sessionStorage.getItem(KEY) === texto) return;
    setShow(true);
  }, [texto, desde, hasta, activo]);
  if (!show) return null;
  return (
    <div role="region" aria-label="Aviso" className="on-dark relative bg-brand-ink text-white">
      <p className="mx-auto max-w-7xl px-14 py-2.5 text-center text-sm font-semibold leading-snug">{texto}</p>
      <button type="button" aria-label="Cerrar aviso" onClick={() => { sessionStorage.setItem(KEY, texto); setShow(false); }}
        className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center text-2xl leading-none hover:bg-white/10"><span aria-hidden="true">×</span></button>
    </div>
  );
}
