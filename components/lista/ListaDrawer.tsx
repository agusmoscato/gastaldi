"use client";
/**
 * Cajón de la lista de consulta: desde la derecha en escritorio, hoja desde abajo en el celular.
 * Se carga recién la primera vez que se abre (next/dynamic desde ListaFloat), así no pesa en la carga de la página.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { avisar, cerrar, lista, useLista, useListaUi } from "@/lib/lista-store";
import { links, MAX, type Item } from "@/lib/lista";
import { listaLineas, listaTextos } from "@/content/lista";
import { trackLista } from "@/lib/analytics";
import { Stepper } from "./AddToList";
import { ListIcon, WaIcon } from "../Icons";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';
const nombreDe = (i: Item) => (i.otro ? `Otro: ${i.otro}` : i.producto ?? "");
const inp = "h-11 w-full border-2 border-carbon/25 bg-white px-3 text-base outline-none focus:border-brand";

export default function ListaDrawer() {
  const { items, datos } = useLista();
  const { abierto } = useListaUi();
  const [paso, setPaso] = useState<"lista" | "vista" | "vaciar">("lista");
  const [linea, setLinea] = useState(0);
  const [enviadas, setEnviadas] = useState<number[]>([]);
  const caja = useRef<HTMLDivElement>(null), titulo = useRef<HTMLHeadingElement>(null);
  const id = useId();

  // Al abrir: foco en el título, sin scroll de fondo, evento view_list. Esc cierra; Tab no sale del cajón.
  useEffect(() => {
    if (!abierto) return;
    setPaso("lista"); setEnviadas([]);
    trackLista("view_list", { items: items.length });
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    requestAnimationFrame(() => titulo.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); cerrar(); return; }
      if (e.key !== "Tab" || !caja.current) return;
      const f = [...caja.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1], act = document.activeElement;
      if (e.shiftKey && (act === first || act === titulo.current || !caja.current.contains(act))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (act === last || !caja.current.contains(act))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const numero = listaLineas[linea]?.numero ?? listaLineas[0]?.numero ?? "";
  const partes = useMemo(() => (paso === "vista" ? links(items, datos, listaTextos, numero) : []), [paso, items, datos, numero]);
  useEffect(() => { if (paso !== "lista") requestAnimationFrame(() => titulo.current?.focus()); }, [paso]);

  if (!abierto) return null;

  function quitar(it: Item) {
    lista.quitar(it.id);
    avisar(`Quitaste ${nombreDe(it)} de tu consulta.`);
    titulo.current?.focus();
  }
  function enviada(k: number) {
    if (!enviadas.length) trackLista("send_list_whatsapp", { items: items.length });
    const e = [...new Set([...enviadas, k])]; setEnviadas(e);
    if (e.length === partes.length) setTimeout(() => setPaso("vaciar"), 400);   // después de abrir WhatsApp, preguntar (nunca vacía sola)
  }

  const head = paso === "vista" ? "Revisá el mensaje" : paso === "vaciar" ? "¿Vaciar la lista?" : "Mi consulta";
  return (
    <div className="fixed inset-0 z-[60]">
      <div className="lista-fondo absolute inset-0 bg-carbon/60" onClick={cerrar} aria-hidden="true" />
      <div ref={caja} role="dialog" aria-modal="true" aria-label="Mi consulta"
        className="lista-sheet absolute inset-x-0 bottom-0 flex max-h-[90dvh] flex-col rounded-t-2xl bg-white shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[min(100%,28rem)] md:rounded-none">
        <div className="flex items-center justify-between gap-3 border-b border-carbon/15 px-4 py-3 md:px-6 md:py-4">
          <h2 ref={titulo} id={`${id}-h`} tabIndex={-1} className="display text-2xl outline-none md:text-3xl">{head}</h2>
          <button type="button" onClick={cerrar} className="grid size-11 shrink-0 place-items-center text-2xl" aria-label="Cerrar mi consulta">×</button>
        </div>

        {paso === "lista" && (
          <>
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-6">
              {items.length === 0 ? (
                <div className="py-10 text-center">
                  <ListIcon className="mx-auto size-12 text-muted" />
                  <p className="mt-3 font-semibold">Tu consulta está vacía.</p>
                  <p className="mt-1 text-sm text-muted">En Productos tocá «Agregar a mi consulta» y mandanos todo junto por WhatsApp.</p>
                  <a href="/productos/" onClick={cerrar} className="btn btn-dark mt-5">Ver productos</a>
                </div>
              ) : (
                <>
                  <ul aria-label="Productos de tu consulta" className="divide-y divide-carbon/10">
                    {items.map((it) => (
                      <li key={it.id} className="grid grid-cols-[3.5rem_1fr] gap-3 py-3">
                        {it.thumb ? <img src={it.thumb} alt="" width={56} height={56} loading="lazy" className="size-14 bg-carbon object-cover" /> : <span aria-hidden="true" className="hatch grid size-14 place-items-center bg-carbon-2 text-xs font-bold text-white/60">{it.rubro.slice(0, 3)}</span>}
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="break-words font-semibold leading-snug">{nombreDe(it)}</p>
                              <p className="text-sm text-muted">{it.rubro}</p>
                            </div>
                            <button type="button" onClick={() => quitar(it)} className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center text-muted hover:text-[#a4161a]" aria-label={`Quitar ${nombreDe(it)} de la consulta`}>
                              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Stepper value={it.cant} onChange={(n) => lista.cant(it.id, n)} label={`Cantidad de ${nombreDe(it)}`} />
                            <label className="sr-only" htmlFor={`${id}-m-${it.id}`}>Medida o detalle de {nombreDe(it)}</label>
                            <input id={`${id}-m-${it.id}`} value={it.medida ?? ""} onChange={(e) => lista.medida(it.id, e.target.value)} maxLength={MAX.medida} placeholder="Medida o detalle" className={`${inp} !w-auto min-w-0 flex-1 basis-32`} />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <fieldset className="mt-6 grid gap-3 border-t border-carbon/15 pt-5">
                    <legend className="float-left mb-1 w-full font-semibold">Tus datos <span className="font-normal text-muted">(opcional)</span></legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div><label htmlFor={`${id}-n`} className="mb-1 block text-sm font-semibold">Nombre</label><input id={`${id}-n`} autoComplete="given-name" value={datos.nombre} maxLength={60} onChange={(e) => lista.datos({ nombre: e.target.value })} className={inp} /></div>
                      <div><label htmlFor={`${id}-l`} className="mb-1 block text-sm font-semibold">Localidad</label><input id={`${id}-l`} autoComplete="address-level2" value={datos.localidad} maxLength={60} onChange={(e) => lista.datos({ localidad: e.target.value })} className={inp} /></div>
                    </div>
                    <div role="radiogroup" aria-label="Entrega" className="grid gap-2 sm:grid-cols-2">
                      {([["retiro", "Retiro en el local"], ["envio", "Envío a obra"]] as const).map(([v, l]) => (
                        <label key={v} className={`flex min-h-11 cursor-pointer items-center gap-2 border-2 px-3 text-sm font-semibold ${datos.entrega === v ? "border-brand bg-brand/5" : "border-carbon/20"}`}>
                          <input type="radio" name={`${id}-e`} value={v} checked={datos.entrega === v} onChange={() => lista.datos({ entrega: v })} className="size-4 accent-[var(--color-brand)]" />{l}
                        </label>
                      ))}
                    </div>
                    {datos.entrega === "envio" && <div><label htmlFor={`${id}-d`} className="mb-1 block text-sm font-semibold">Dirección o zona</label><input id={`${id}-d`} autoComplete="street-address" value={datos.direccion} maxLength={MAX.texto} onChange={(e) => lista.datos({ direccion: e.target.value })} className={inp} placeholder="Ej.: Ruta 41 km 5" /></div>}
                    <div><label htmlFor={`${id}-c`} className="mb-1 block text-sm font-semibold">Comentario</label><textarea id={`${id}-c`} rows={2} value={datos.comentario} maxLength={MAX.comentario} onChange={(e) => lista.datos({ comentario: e.target.value })} className={`${inp} h-auto py-2`} /></div>
                  </fieldset>

                  {listaLineas.length > 1 && (
                    <fieldset className="mt-5">
                      <legend className="mb-2 font-semibold">¿A qué línea la mandamos?</legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {listaLineas.map((l, k) => (
                          <label key={l.id} className={`flex min-h-11 cursor-pointer items-center gap-2 border-2 px-3 text-sm ${linea === k ? "border-brand bg-brand/5" : "border-carbon/20"}`}>
                            <input type="radio" name={`${id}-linea`} checked={linea === k} onChange={() => setLinea(k)} className="size-4 accent-[var(--color-brand)]" />
                            <span><span className="font-semibold">{l.etiqueta}</span> <span className="text-muted">{l.visible}</span></span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                </>
              )}
            </div>
            {items.length > 0 && (
              <div className="border-t border-carbon/15 px-4 py-3 md:px-6 md:py-4">
                <button type="button" onClick={() => setPaso("vista")} className="btn btn-wa w-full"><WaIcon className="size-5" />Enviar consulta por WhatsApp</button>
              </div>
            )}
          </>
        )}

        {paso === "vista" && (
          <>
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-6">
              <p className="text-sm text-muted">Así va a llegar a {listaLineas[linea]?.etiqueta ?? "WhatsApp"}. En WhatsApp lo podés cambiar antes de mandarlo.</p>
              {partes.length > 1 && <p role="alert" className="mt-3 border-l-4 border-[#b7791f] bg-[#fdf6e3] p-3 text-sm">El mensaje es largo para un solo link de WhatsApp, así que lo dividimos en {partes.length} partes. Mandalas en orden.</p>}
              {partes.map((p, k) => (
                <div key={k} className="mt-4">
                  {partes.length > 1 && <p className="mb-1 text-sm font-semibold">Parte {k + 1} de {partes.length}</p>}
                  <pre data-mensaje className="whitespace-pre-wrap break-words border-2 border-carbon/10 bg-hueso p-3 font-sans text-sm leading-relaxed">{p.texto}</pre>
                </div>
              ))}
            </div>
            <div className="grid gap-2 border-t border-carbon/15 px-4 py-3 md:px-6 md:py-4">
              {partes.map((p, k) => (
                <a key={k} href={p.url} target="_blank" rel="noopener noreferrer" onClick={() => enviada(k)} className={`btn w-full ${enviadas.includes(k) ? "btn-line" : "btn-wa"}`}>
                  <WaIcon className="size-5" />{partes.length > 1 ? `Enviar parte ${k + 1} de ${partes.length}` : "Enviar por WhatsApp"}{enviadas.includes(k) ? " ✓" : ""}
                </a>
              ))}
              <button type="button" onClick={() => setPaso("lista")} className="btn !min-h-11 underline">Volver a la lista</button>
            </div>
          </>
        )}

        {paso === "vaciar" && (
          <div className="px-4 py-6 md:px-6">
            <p>Si ya mandaste la consulta, podés vaciar la lista para empezar otra. Si no, queda guardada en este dispositivo por 7 días.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button type="button" className="btn btn-dark" onClick={() => { lista.vaciar(); avisar("Vaciaste tu consulta."); cerrar(); }}>Sí, vaciar</button>
              <button type="button" className="btn btn-line" onClick={() => setPaso("lista")}>No, dejarla</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
