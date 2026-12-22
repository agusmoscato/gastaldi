"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { listaActiva } from "@/content/lista";
import { abrir, useLista, useListaUi } from "@/lib/lista-store";
import { ListIcon } from "../Icons";

// El cajón se descarga recién cuando alguien lo abre: no suma nada a la carga de la página.
const ListaDrawer = dynamic(() => import("./ListaDrawer"), { ssr: false });

/** Botón flotante (solo con productos en la lista), al lado del de WhatsApp sin taparlo, y la región que anuncia los cambios. */
export function ListaFloat() {
  const n = useLista().items.length;
  const ui = useListaUi();
  const [cargar, setCargar] = useState(false);
  useEffect(() => { if (ui.abierto) setCargar(true); }, [ui.abierto]);
  if (!listaActiva) return null;
  return (
    <>
      <p role="status" aria-live="polite" className="sr-only">{ui.aviso ? <span key={ui.n}>{ui.aviso}</span> : null}</p>
      {n > 0 && !ui.abierto && (
        <button type="button" onClick={(e) => abrir(e.currentTarget)} aria-haspopup="dialog" aria-label={`Ver mi consulta: ${n} ${n === 1 ? "producto" : "productos"}`}
          className="lista-float fixed bottom-4 right-[5.25rem] z-50 flex h-14 items-center gap-2 rounded-full bg-carbon pl-4 pr-3 font-semibold text-white shadow-xl md:bottom-6 md:right-[6.5rem] md:h-16 md:pl-5 md:pr-4">
          <ListIcon className="size-6" />
          <span className="max-[359px]:sr-only">Mi consulta</span>
          <span key={n} className="lista-badge grid h-7 min-w-7 place-items-center rounded-full bg-brand px-1.5 text-sm font-bold">{n}</span>
        </button>
      )}
      {cargar && <ListaDrawer />}
    </>
  );
}
