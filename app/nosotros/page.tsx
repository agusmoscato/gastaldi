import type { Metadata } from "next";
import { Media } from "@/components/Placeholder";
import { Photo } from "@/components/Photo";
import { Window } from "@/components/Window";
import { LoopVideo } from "@/components/LoopVideo";
import { Ubicacion, FinalCta, SectionTitle } from "@/components/Sections";
import { hasVid } from "@/content/media";
import { nosotros as n } from "@/content/nosotros";
import { pageMeta, PAGES, breadcrumb } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";

export const metadata: Metadata = pageMeta(PAGES.nosotros);

const wrap = "mx-auto max-w-7xl px-4 md:px-8";

export default function Nosotros() {
  const { local, deposito, aereas, bloqueLocal, zona } = n;
  const dron = aereas[0];
  const equipo = n.equipo.activo ? n.equipo.fotos : [];
  const hayVideoLocal = n.video.activo && (hasVid(n.video.pair.desktop) || hasVid(n.video.pair.mobile));

  return (
    <>
      <JsonLd data={breadcrumb([["Inicio", "/"], ["Nosotros", "/nosotros/"]])} />
      <section className="on-dark hatch bg-carbon text-white">
        <div className={`${wrap} py-14 md:py-20`}><h1 className="display text-[2.3rem] min-[400px]:text-5xl md:text-7xl">Nosotros</h1></div>
      </section>

      <section className={`${wrap} grid grid-cols-1 gap-12 py-16 lg:grid-cols-2 lg:py-24`}>
        <div className="max-w-xl space-y-5 text-lg">
          <h2 data-fx="title" className="display text-4xl md:text-5xl">{n.historia.titulo}</h2>
          {/* Texto del panel: HTML ya limpio (p, negrita, listas, links); lib/richtext lo revisa de nuevo y frena el build si trae otra cosa. */}
          <div className="rich space-y-5" dangerouslySetInnerHTML={{ __html: n.historia.html }} />
        </div>
        <div data-fx="zoom" className="relative aspect-[4/3] overflow-hidden bg-carbon">
          <Media img={local} alt={local?.alt ?? "Foto del local de Gastaldi (pendiente)"} label="El local" sizes="(min-width:1024px) 50vw, 100vw" />
        </div>
      </section>

      {hayVideoLocal && (
        <section className="on-dark bg-carbon py-16 text-white md:py-24">
          <div className={wrap}>
            <SectionTitle dark>{n.video.titulo}</SectionTitle>
            <LoopVideo pair={n.video.pair} className="mx-auto aspect-[9/16] max-h-[80svh] md:aspect-video md:max-h-none" />
          </div>
        </section>
      )}

      <section className="bg-arena py-16 md:py-24">
        {dron && deposito && (
          <div className={`${wrap} mb-12`}><Window img={dron} alt={dron.alt ?? "Vista aérea"} overlay="bg-carbon/15" className="h-[60vh] min-h-[18rem] sm:h-[65vh]" />
            {aereas.length > 1 && (
              <ul className="mt-3 grid grid-cols-2 gap-3">
                {aereas.slice(1, 3).map((p) => (<li key={p.base} data-fx="zoom" className="relative aspect-[4/5] overflow-hidden bg-carbon sm:aspect-[4/3]"><Photo img={p} alt={p.alt ?? "Vista aérea"} fill sizes="(min-width:1280px) 600px, 50vw" /></li>))}
              </ul>
            )}
          </div>
        )}
        <div className={`${wrap} grid grid-cols-1 gap-10 lg:grid-cols-2`}>
          <div data-fx="zoom" className="relative aspect-[4/3] overflow-hidden bg-carbon">
            <Media img={deposito ?? dron} alt={(deposito ?? dron)?.alt ?? "Foto del depósito (pendiente)"} label="Depósito" sizes="(min-width:1024px) 50vw, 100vw" />
          </div>
          {(bloqueLocal.activo || zona.activo) && (
            <div className="max-w-xl space-y-4 text-lg">
              {bloqueLocal.activo && <><h2 className="display text-4xl md:text-5xl">{bloqueLocal.titulo}</h2>{bloqueLocal.parrafos.map((t, i) => <p key={i}>{t}</p>)}</>}
              {zona.activo && <><h2 className={`display ${bloqueLocal.activo ? "pt-6 " : ""}text-4xl md:text-5xl`}>{zona.titulo}</h2>{zona.parrafos.map((t, i) => <p key={i}>{t}</p>)}</>}
            </div>
          )}
        </div>
      </section>

      {equipo.length > 0 && (
        <section className="bg-hueso py-16 md:py-24"><div className={wrap}>
          <SectionTitle>{n.equipo.titulo}</SectionTitle>
          {/* Nombre opcional, cargado en el panel. */}
          <ul className={`grid grid-cols-1 gap-3 ${equipo.length === 1 ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
            {equipo.map((p) => (<li key={p.base} data-fx="zoom" className="relative aspect-[4/3] overflow-hidden bg-carbon"><Photo img={p} alt={p.alt ?? "El equipo de Gastaldi"} fill sizes={equipo.length === 1 ? "(min-width:1280px) 1200px, 100vw" : "(min-width:1024px) 33vw, 100vw"} />{p.nombre && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-carbon/85 to-transparent px-4 pb-3 pt-12 font-semibold text-white">{p.nombre}</span>}</li>))}
          </ul>
        </div></section>
      )}

      <Ubicacion />
      <FinalCta />
    </>
  );
}
