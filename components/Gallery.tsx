"use client";
import { useRef, useState } from "react";
import type { Img } from "@/content/media";
import { Photo } from "./Photo";

/** Grilla + lightbox accesible: <dialog> modal (foco atrapado y Esc nativos), flechas, swipe y botones. */
export function Gallery({ photos }: { photos: Img[] }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const [i, setI] = useState(0);
  const n = photos.length;
  const go = (d: number) => setI((x) => (x + d + n) % n);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Transform que lleva el contenedor de la foto a la posición de la miniatura (zoom desde/hacia la miniatura). */
  const fromThumb = (idx: number) => {
    const t = thumbs.current[idx]?.getBoundingClientRect(), b = box.current?.getBoundingClientRect();
    if (!t || !b || !b.width || t.bottom < 0 || t.top > innerHeight) return null;
    return `translate(${t.left + t.width / 2 - (b.left + b.width / 2)}px, ${t.top + t.height / 2 - (b.top + b.height / 2)}px) scale(${t.width / b.width}, ${t.height / b.height})`;
  };
  const open = (idx: number) => {
    setI(idx); dlg.current?.showModal();
    if (reduce()) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const tf = fromThumb(idx);
      box.current?.animate([{ transform: tf ?? "scale(.96)", opacity: tf ? 1 : 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.23,1,.32,1)" });
      dlg.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
    }));
  };
  const close = () => {
    const d = dlg.current; if (!d || !d.open) return;
    if (reduce()) { d.close(); return; }
    const tf = fromThumb(i);
    const a = box.current?.animate([{ transform: "none", opacity: 1 }, { transform: tf ?? "scale(.96)", opacity: tf ? 1 : 0 }], { duration: 300, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" });
    d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
    const done = () => { d.close(); a?.cancel(); d.getAnimations().forEach((x) => x.cancel()); };
    if (a) a.onfinish = done; else done();
  };

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-4">
        {photos.map((p, idx) => (
          <li key={p.base}>
            <button type="button" ref={(el) => { thumbs.current[idx] = el; }} onClick={() => open(idx)} aria-label={`Ampliar foto ${idx + 1} de ${n}: ${p.alt ?? "foto"}`} data-fx="zoom" className="card group relative block aspect-[4/3] w-full overflow-hidden bg-carbon-2">
              <Photo img={p} alt={p.alt ?? ""} fill sizes="(min-width:768px) 33vw, 50vw" className="card-img" />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dlg}
        aria-label="Galería de fotos"
        onCancel={(e) => { e.preventDefault(); close(); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
        onClick={(e) => { if (e.target === dlg.current) close(); }}
        className="lb on-dark fixed inset-0 m-0 hidden h-dvh max-h-none w-dvw max-w-none overscroll-none bg-black/95 p-0 text-white open:flex open:flex-col backdrop:bg-black"
      >
        <div className="flex items-center justify-between px-4 py-2">
          <p role="status" aria-live="polite" className="text-sm font-semibold">{i + 1} / {n}</p>
          <button type="button" autoFocus onClick={close} aria-label="Cerrar galería" className="grid size-12 place-items-center text-3xl leading-none hover:bg-white/10"><span aria-hidden="true">×</span></button>
        </div>
        <div className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center overscroll-x-none px-2 md:px-16"
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => { if (touchX.current === null) return; const dx = e.changedTouches[0].clientX - touchX.current; touchX.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
          {n > 1 && <button type="button" onClick={() => go(-1)} aria-label="Foto anterior" className="absolute left-1 z-10 grid size-12 place-items-center bg-black/50 text-3xl hover:bg-white/20 md:left-4"><span aria-hidden="true">‹</span></button>}
          <div ref={box} className="relative size-full">
            {dlg.current?.open && (
              <picture>
                <source type="image/avif" srcSet={photos[i].widths.map((w) => `${photos[i].base}-${w}.avif ${w}w`).join(", ")} sizes="100vw" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${photos[i].base}-${photos[i].widths[photos[i].widths.length - 1]}.webp`} alt={photos[i].alt ?? ""} className="absolute inset-0 size-full object-contain" draggable={false} />
              </picture>
            )}
          </div>
          {n > 1 && <button type="button" onClick={() => go(1)} aria-label="Foto siguiente" className="absolute right-1 z-10 grid size-12 place-items-center bg-black/50 text-3xl hover:bg-white/20 md:right-4"><span aria-hidden="true">›</span></button>}
        </div>
        <p className="px-4 py-3 text-center text-sm text-white/70">{photos[i].alt}</p>
      </dialog>
    </>
  );
}
