"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Reveal } from "./Reveal";
import type { Rubro } from "@/content/rubros";
import type { Producto } from "@/content/productos";
import { WhatsAppButton } from "./WhatsAppButton";
import { Media } from "./Placeholder";
import { Photo } from "./Photo";
import { AddToList } from "./lista/AddToList";
import { listaActiva } from "@/content/lista";
import type { Img } from "@/content/media";

const corto = (r: Rubro) => r.nombre.split(" / ")[0];
const thumbOf = (img?: Img) => (img ? `${img.base}-${img.widths[0]}.webp` : undefined);

const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ProductCatalog({ rubros, productos }: { rubros: Rubro[]; productos: Producto[] }) {
  const [text, setText] = useState("");   // lo que se ve en el input (inmediato)
  const [q, setQ] = useState("");           // filtro aplicado (con View Transition si el navegador la soporta)
  const [active, setActive] = useState<string>(rubros[0]?.slug ?? "");
  const query = norm(q.trim());
  const nav = useRef<HTMLElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const chipRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const lockUntil = useRef(0);   // tras tocar un chip, el scroll-spy espera a que termine el desplazamiento

  function onSearch(v: string) {
    setText(v);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition?.bind(document);
    if (vt && !reduce) vt(() => flushSync(() => setQ(v))); else setQ(v);
  }

  const groups = useMemo(
    () => rubros.map((r) => {
      const rubroMatch = !!query && norm(r.nombre).includes(query);
      const items = productos
        .filter((p) => p.rubroId === r.id && (!query || rubroMatch || norm(`${p.nombre} ${p.descripcion} ${(p.variantes ?? []).join(" ")}`).includes(query)))
        .sort((a, b) => Number(b.destacado) - Number(a.destacado));   // destacados primero; el resto mantiene el orden del panel (sort estable)
      return { r, items, show: !query || rubroMatch || items.length > 0 };
    }),
    [rubros, productos, query],
  );
  const visible = groups.filter((g) => g.show);

  // Chip activo = rubro que está en pantalla (scroll-spy)
  useEffect(() => {
    const secs = visible.map(({ r }) => document.getElementById(r.slug)).filter(Boolean) as HTMLElement[];
    if (!secs.length) return;
    const io = new IntersectionObserver((es) => { if (Date.now() < lockUntil.current) return; const e = es.filter((x) => x.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (e) setActive(e.target.id); }, { rootMargin: "-25% 0px -65% 0px" });
    secs.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [visible.map((v) => v.r.id).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  // Indicador que se desliza entre chips (transform: translateX + scaleX)
  useLayoutEffect(() => {
    const chip = chipRefs.current[active], i = ind.current, n = nav.current;
    if (!chip || !i || !n) { if (i) i.style.opacity = "0"; return; }
    i.style.opacity = "1";
    i.style.transform = `translateX(${chip.offsetLeft}px) scaleX(${chip.offsetWidth})`;
    const target = chip.offsetLeft - (n.clientWidth - chip.offsetWidth) / 2;
    n.scrollTo({ left: Math.max(0, target), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [active, text, q]);

  return (
    <div>
      <div className="sticky top-16 z-30 border-b border-carbon/15 bg-hueso/95 backdrop-blur md:top-20">
        <div className="mx-auto max-w-7xl px-4 py-3 md:px-8">
          <label htmlFor="buscar" className="sr-only">Buscar producto o rubro</label>
          <input id="buscar" type="search" value={text} onChange={(e) => onSearch(e.target.value)} placeholder="Buscar producto o rubro…" autoComplete="off" spellCheck={false}
            className="h-12 w-full border-2 border-carbon/25 bg-white px-4 text-base outline-none focus:border-brand" />
          <nav ref={nav} aria-label="Rubros" className="chips -mx-4 mt-3 overflow-x-auto px-4 md:mx-0 md:px-0">
            <div className="relative flex w-max gap-2 pb-2">
              {visible.map(({ r }) => (
                <a key={r.id} ref={(el) => { chipRefs.current[r.slug] = el; }} href={`#${r.slug}`} onClick={() => { lockUntil.current = Date.now() + 1200; setActive(r.slug); }} aria-current={active === r.slug ? "true" : undefined} className="chip inline-flex min-h-11 shrink-0 items-center border border-carbon/25 bg-white px-4 text-sm font-semibold transition-colors duration-200 hover:border-brand hover:bg-brand hover:text-white">{r.nombre.split(" / ")[0]}</a>
              ))}
              <span ref={ind} aria-hidden="true" className="chip-ind" />
            </div>
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <p role="status" className="sr-only">{visible.length} rubros encontrados</p>
        {visible.length === 0 && (
          <div className="py-20 text-center">
            <p className="display text-4xl">No encontramos “{text}”</p>
            <p className="mt-3 text-muted">Puede que lo tengamos igual. Consultanos y te decimos.</p>
            <div className="mt-6 flex justify-center"><WhatsAppButton mensaje={`Hola, quiero consultar por: ${text}. Cantidad: __ · Entrega en: __`} origen="busqueda-sin-resultados" /></div>
          </div>
        )}
        {visible.map(({ r, items }, idx) => (
          <section key={r.id} id={r.slug} aria-labelledby={`h-${r.id}`} className="scroll-mt-56 border-b border-carbon/15 py-12 md:scroll-mt-60 md:py-16">
            {r.imagen && <div className="relative mb-8 aspect-[16/7] overflow-hidden bg-carbon md:aspect-[21/7]"><Photo img={r.imagen} alt={r.imagen.alt ?? `Rubro ${r.nombre}`} fill sizes="(min-width:1280px) 1200px, 100vw" priority={idx === 0} /></div>}
            <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="min-w-0">
                <h2 id={`h-${r.id}`} className="display text-[clamp(1.5rem,8vw,2.25rem)] min-[400px]:text-4xl md:text-4xl lg:text-5xl xl:text-6xl">{r.nombre}</h2>
                <p className="mt-2 max-w-xl text-muted">{r.descripcion} Consultanos por {r.slug === "tromen" ? r.nombre : r.nombre.split(" / ")[0].toLowerCase()} en Gastaldi, Ruta 7 km 98, San Andrés de Giles.</p>
                <p className="mt-2 max-w-xl text-sm font-semibold text-brand-dark">El precio depende de la cantidad y del lugar de entrega. Consultanos y te cotizamos al momento.</p>
              </div>
              <WhatsAppButton rubro={r.nombre} origen="rubro" consulta={corto(r)} className="btn btn-dark !h-auto py-2 md:max-w-[17rem] md:shrink-0">Consultar por {r.nombre.split(" / ")[0]}</WhatsAppButton>
            </div>
            {items.length > 0 && (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((p) => (
                  <li key={p.id} style={{ viewTransitionName: `p-${p.id}` }}><Reveal className="h-full"><div className="card flex h-full flex-col border border-carbon/15 bg-white">
                    <div className="relative aspect-[16/10] overflow-hidden bg-carbon">
                      <Media img={p.imagen ?? r.imagen} alt={p.nombre} label={r.nombre.split(" ")[0]} className="card-img" sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" priority={idx === 0} />
                      {p.destacado && <span className="display absolute left-0 top-0 bg-brand px-2.5 pb-0.5 pt-1 text-sm text-white">Destacado</span>}
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="display text-2xl sm:text-3xl break-words">{p.nombre}</h3>
                      <p className="mt-2 text-sm text-muted">{p.descripcion}</p>
                      {p.variantes && p.variantes.length > 0 && <p className="mt-2 text-sm"><span className="font-semibold">Medidas / variantes:</span> {p.variantes.join(" · ")}</p>}
                      <div className="mt-auto grid gap-2 pt-4">
                        <WhatsAppButton rubro={r.nombre} producto={p.nombre} origen="producto" consulta={corto(r)} className="btn btn-wa w-full">{listaActiva ? "Consultar ahora" : undefined}</WhatsAppButton>
                        {listaActiva && <AddToList rubro={corto(r)} producto={p.nombre} base={`p-${p.id}`} thumb={thumbOf(p.imagen ?? r.imagen)} variantes={p.variantes} />}
                      </div>
                    </div>
                  </div></Reveal></li>
                ))}
              </ul>
            )}
            <p className="mt-5 text-sm text-muted">¿Buscás otro producto de {r.nombre.split(" / ")[0].toLowerCase()}? Consultanos, aunque no esté en la lista.</p>
            {listaActiva && <AddToList otro rubro={corto(r)} base={`o-${r.id}`} thumb={thumbOf(r.imagen)} />}
          </section>
        ))}
      </div>
    </div>
  );
}
