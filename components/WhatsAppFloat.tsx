"use client";
import { useEffect, useRef, useState } from "react";
import { siteConfig } from "@/content/site.config";
import { waLink } from "@/lib/whatsapp";
import { trackWhatsApp } from "@/lib/analytics";
import { WaIcon } from "./Icons";

export function WhatsAppFloat() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [pulse, setPulse] = useState(false);
  // Un único pulso a los 8 s (sin loop). No se dispara con reduced motion (CSS lo anula).
  useEffect(() => { const t = setTimeout(() => setPulse(true), 8000); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onClick); };
  }, [open]);

  return (
    <div ref={box} className="wa-in fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 md:bottom-6 md:right-6">
      <div role="dialog" aria-label="Elegí una línea de WhatsApp" aria-hidden={!open}
        className={`w-64 origin-bottom-right border-t-4 border-brand bg-white p-4 shadow-2xl transition duration-200 ease-[var(--ease-out)] ${open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"}`}>
        <p className="display mb-3 text-xl">Escribinos por WhatsApp</p>
        <ul className="space-y-2">
          {siteConfig.whatsapp.lineas.map((l) => (
            <li key={l.id}>
              <a tabIndex={open ? 0 : -1} href={waLink({}, l.numero)} target="_blank" rel="noopener noreferrer" onClick={() => trackWhatsApp({ origen: `flotante-${l.id}` })}
                className="flex min-h-12 items-center justify-between gap-3 border border-carbon/15 px-3 font-semibold hover:border-brand hover:bg-hueso">
                <span>{l.etiqueta}</span><span className="text-sm font-normal text-muted">{l.visible}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      <button type="button" aria-expanded={open} aria-label="WhatsApp: elegir línea" onClick={() => setOpen(!open)}
        className={`relative isolate grid size-14 place-items-center rounded-full bg-brand text-white shadow-xl ${pulse ? "wa-pulse" : ""} transition-transform duration-150 ease-[var(--ease-out)] active:scale-95 hover:bg-brand-dark md:size-16`}>
        <WaIcon className="size-8" />
      </button>
    </div>
  );
}
