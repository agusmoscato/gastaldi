"use client";
import { listaActiva } from "@/content/lista";
import { abrir, useLista } from "@/lib/lista-store";
import { ListIcon } from "../Icons";

/** Botón del header: siempre visible (con la lista prendida); el número aparece cuando hay productos. */
export function ListaButton() {
  const n = useLista().items.length;
  if (!listaActiva) return null;
  return (
    <button id="lista-btn" type="button" onClick={(e) => abrir(e.currentTarget)} aria-haspopup="dialog"
      aria-label={n ? `Mi consulta: ${n} ${n === 1 ? "producto" : "productos"}` : "Mi consulta (vacía)"}
      className="relative grid size-12 place-items-center lg:flex lg:w-auto lg:gap-2 lg:px-2 lg:font-semibold">
      <ListIcon className="size-7" />
      <span className="max-lg:sr-only text-[0.95rem]" aria-hidden="true">Mi consulta</span>
      {n > 0 && <span key={n} aria-hidden="true" className="lista-badge absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-bold text-white lg:static lg:h-6 lg:min-w-6">{n}</span>}
    </button>
  );
}
