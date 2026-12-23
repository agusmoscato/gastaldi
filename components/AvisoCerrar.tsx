"use client";
/** Cerrar el aviso: queda cerrado en este dispositivo hasta que cambie el texto. */
export function AvisoCerrar({ texto }: { texto: string }) {
  return (
    <button type="button" aria-label="Cerrar aviso"
      onClick={() => { try { localStorage.setItem("aviso-cerrado", texto); } catch {} document.documentElement.setAttribute("data-aviso", "off"); }}
      className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center text-2xl leading-none hover:bg-white/10"><span aria-hidden="true">×</span></button>
  );
}
