"use client";
import { useEffect, useId, useRef, useState } from "react";
import { lista, avisar } from "@/lib/lista-store";
import { MAX, cantidad } from "@/lib/lista";
import { trackLista } from "@/lib/analytics";

type Props = { rubro: string; producto?: string; base: string; thumb?: string; variantes?: string[]; otro?: boolean };

/** Cantidad con − y +; el número también se puede escribir. */
export function Stepper({ value, onChange, label, id }: { value: number; onChange: (n: number) => void; label: string; id?: string }) {
  const [edit, setEdit] = useState<string | null>(null);   // lo que se está tipeando; si no, el valor
  const txt = edit ?? String(value);
  return (
    <div className="flex h-11 items-stretch border-2 border-carbon/25 bg-white" role="group" aria-label={label}>
      <button type="button" className="w-11 text-xl font-bold disabled:opacity-35" aria-label="Uno menos" disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
      <input id={id} type="text" inputMode="numeric" pattern="[0-9]*" aria-label="Cantidad" value={txt} maxLength={4}
        onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setEdit(v); if (v) onChange(cantidad(v)); }}
        onBlur={() => setEdit(null)} className="w-14 min-w-0 border-x-2 border-carbon/15 text-center text-base font-semibold outline-none focus:bg-hueso" />
      <button type="button" className="w-11 text-xl font-bold disabled:opacity-35" aria-label="Uno más" disabled={value >= MAX.cant} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

/** «Agregar a mi consulta» (producto) o «Agregar otro producto de este rubro» (ítem libre): se despliega cantidad y medida. */
export function AddToList({ rubro, producto, base, thumb, variantes, otro }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [cant, setCant] = useState(1);
  const [medida, setMedida] = useState("");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState(0);
  const id = useId(), btn = useRef<HTMLButtonElement>(null), primero = useRef<HTMLInputElement>(null);
  useEffect(() => { if (abierto) primero.current?.focus(); }, [abierto]);
  useEffect(() => { if (!ok) return; const t = setTimeout(() => setOk(0), 1800); return () => clearTimeout(t); }, [ok]);

  function agregar(e: React.FormEvent) {
    e.preventDefault();
    if (otro && !texto.trim()) { setError("Escribí qué producto buscás."); primero.current?.focus(); return; }
    const n = lista.agregar({ base, rubro, ...(otro ? { otro: texto } : { producto }), cant, medida, thumb });
    if (!n) { setError(`Tu consulta ya tiene ${MAX.items} productos. Mandala y armá otra.`); return; }
    trackLista("add_to_list", { rubro, producto: otro ? "otro" : producto ?? "" });
    avisar(`Agregaste ${cant} × ${otro ? texto.trim() : producto} a tu consulta. ${n === 1 ? "Tenés 1 producto" : `Tenés ${n} productos`} en la lista.`);
    setAbierto(false); setCant(1); setMedida(""); setTexto(""); setError(""); setOk((n) => n + 1);
    btn.current?.focus();
  }

  return (
    <div className={otro ? "mt-3" : ""}>
      <button ref={btn} type="button" aria-expanded={abierto} aria-controls={`${id}-f`} onClick={() => { setAbierto(!abierto); setError(""); }}
        className={`btn w-full ${otro ? "btn-line !min-h-11 border-carbon/30 text-sm sm:w-auto" : "btn-line !min-h-11 border-carbon/30 text-[0.95rem]"} ${ok ? "lista-ok" : ""}`}>
        {ok ? <><Check /> Agregado a tu consulta</> : otro ? `+ Agregar otro producto de ${rubro.toLowerCase()}` : "+ Agregar a mi consulta"}
      </button>
      {abierto && (
        <form id={`${id}-f`} onSubmit={agregar} noValidate className="lista-form mt-3 grid gap-3 border-2 border-carbon/15 bg-hueso p-3 sm:max-w-md">
          {otro && (
            <div>
              <label htmlFor={`${id}-t`} className="mb-1 block text-sm font-semibold">¿Qué producto de {rubro.toLowerCase()} buscás?</label>
              <input ref={primero} id={`${id}-t`} value={texto} onChange={(e) => { setTexto(e.target.value); setError(""); }} maxLength={MAX.texto} required aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined}
                className="h-11 w-full border-2 border-carbon/25 bg-white px-3 text-base outline-none focus:border-brand" placeholder="Ej.: lana de vidrio para techo 50 m²" />
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="mb-1 block text-sm font-semibold">Cantidad</span>
              <Stepper value={cant} onChange={setCant} label={`Cantidad de ${otro ? "este producto" : producto}`} />
            </div>
            <div className="min-w-0 flex-1 basis-40">
              <label htmlFor={`${id}-m`} className="mb-1 block text-sm font-semibold">Medida o detalle <span className="font-normal text-muted">(opcional)</span></label>
              <input ref={otro ? undefined : primero} id={`${id}-m`} value={medida} onChange={(e) => setMedida(e.target.value)} maxLength={MAX.medida} list={variantes?.length ? `${id}-v` : undefined}
                className="h-11 w-full border-2 border-carbon/25 bg-white px-3 text-base outline-none focus:border-brand" />
              {variantes && variantes.length > 0 && <datalist id={`${id}-v`}>{variantes.map((v) => <option key={v} value={v} />)}</datalist>}
            </div>
          </div>
          {error && <p id={`${id}-e`} role="alert" className="text-sm font-semibold text-[#a4161a]">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn btn-dark !min-h-11 flex-1">Agregar</button>
            <button type="button" className="btn !min-h-11 underline" onClick={() => { setAbierto(false); btn.current?.focus(); }}>Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
const Check = () => <svg viewBox="0 0 24 24" className="lista-check size-5" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7" /></svg>;
