import type { Metadata } from "next";
import { Media } from "@/components/Placeholder";
import { Photo } from "@/components/Photo";
import { Window } from "@/components/Window";
import { LoopVideo } from "@/components/LoopVideo";
import { Ubicacion, FinalCta, SectionTitle } from "@/components/Sections";
import { media, hasVid } from "@/content/media";
import { pageMeta, PAGES, breadcrumb } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";

export const metadata: Metadata = pageMeta(PAGES.nosotros);

const wrap = "mx-auto max-w-7xl px-4 md:px-8";

export default function Nosotros() {
  const local = media.fotos.local[0];
  const deposito = media.fotos.deposito[0];
  const dron = media.fotos.dron[0];
  const equipo = media.fotos.equipo;
  const hayVideoLocal = hasVid(media.local.desktop) || hasVid(media.local.mobile);

  return (
    <>
      <JsonLd data={breadcrumb([["Inicio", "/"], ["Nosotros", "/nosotros/"]])} />
      <section className="on-dark hatch bg-carbon text-white">
        <div className={`${wrap} py-14 md:py-20`}><h1 className="display text-[2.3rem] min-[400px]:text-5xl md:text-7xl">Nosotros</h1></div>
      </section>

      <section className={`${wrap} grid grid-cols-1 gap-12 py-16 lg:grid-cols-2 lg:py-24`}>
        <div className="max-w-xl space-y-5 text-lg">
          <h2 data-fx="title" className="display text-4xl md:text-5xl">Una empresa familiar</h2>
          {/* TODO VALIDAR CON EL CLIENTE (ver PENDIENTES.md): historia — 1970, Enrique Humberto Gastaldi, ampliaciones de los 80 y 2010. Base tomada del sitio actual, sin confirmar. */}
          <p>Gastaldi nació en 1970, cuando Enrique Humberto Gastaldi empezó a trabajar la madera en el mismo predio donde hoy está el corralón. En los años 80 sumó materiales de construcción, y desde 2010 incorporó hierros, chapas, instalaciones, construcción en seco y calefacción.</p>
          <p>Hoy la empresa sigue en manos de la familia, con atención personalizada y asesoramiento para cada obra.</p>
        </div>
        <div data-fx="zoom" className="relative aspect-[4/3] overflow-hidden bg-carbon">
          <Media img={local} alt={local?.alt ?? "Foto del local de Gastaldi (pendiente)"} label="El local" sizes="(min-width:1024px) 50vw, 100vw" />
        </div>
      </section>

      {hayVideoLocal && (
        <section className="on-dark bg-carbon py-16 text-white md:py-24">
          <div className={wrap}>
            <SectionTitle dark>El local por dentro</SectionTitle>
            <LoopVideo pair={media.local} className="mx-auto aspect-[9/16] max-h-[80svh] md:aspect-video md:max-h-none" />
          </div>
        </section>
      )}

      <section className="bg-arena py-16 md:py-24">
        {dron && deposito && (
          <div className={`${wrap} mb-12`}><Window img={dron} alt={dron.alt ?? "Vista aérea"} overlay="bg-carbon/15" className="h-[60vh] min-h-[18rem] sm:h-[65vh]" />
            {media.fotos.dron.length > 1 && (
              <ul className="mt-3 grid grid-cols-2 gap-3">
                {media.fotos.dron.slice(1, 3).map((p) => (<li key={p.base} data-fx="zoom" className="relative aspect-[4/5] overflow-hidden bg-carbon sm:aspect-[4/3]"><Photo img={p} alt={p.alt ?? "Vista aérea"} fill sizes="(min-width:1280px) 600px, 50vw" /></li>))}
              </ul>
            )}
          </div>
        )}
        <div className={`${wrap} grid grid-cols-1 gap-10 lg:grid-cols-2`}>
          <div data-fx="zoom" className="relative aspect-[4/3] overflow-hidden bg-carbon">
            <Media img={deposito ?? dron} alt={(deposito ?? dron)?.alt ?? "Foto del depósito (pendiente)"} label="Depósito" sizes="(min-width:1024px) 50vw, 100vw" />
          </div>
          <div className="max-w-xl space-y-4 text-lg">
            <h2 className="display text-4xl md:text-5xl">El local y el depósito</h2>
            {/* TODO: dimensión del local/depósito (m²). */}
            <p>Un solo local sobre la Ruta 7, con depósito propio para tener stock de todos los rubros.</p>
            <h2 className="display pt-6 text-4xl md:text-5xl">Zona de entrega</h2>
            {/* TODO VALIDAR CON EL CLIENTE (ver PENDIENTES.md): "Zona de entrega" no está confirmada; listar localidades reales. */}
            <p>Entregamos en San Andrés de Giles y la zona. Consultanos por tu localidad.</p>
          </div>
        </div>
      </section>

      {equipo.length > 0 && (
        <section className="bg-hueso py-16 md:py-24"><div className={wrap}>
          <SectionTitle>El equipo</SectionTitle>
          {/* Sin nombres ni contacto individual. TODO: confirmar con el cliente si quieren mostrar nombres. */}
          <ul className={`grid grid-cols-1 gap-3 ${equipo.length === 1 ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
            {equipo.map((p) => (<li key={p.base} data-fx="zoom" className="relative aspect-[4/3] overflow-hidden bg-carbon"><Photo img={p} alt={p.alt ?? "El equipo de Gastaldi"} fill sizes={equipo.length === 1 ? "(min-width:1280px) 1200px, 100vw" : "(min-width:1024px) 33vw, 100vw"} /></li>))}
          </ul>
        </div></section>
      )}

      <Ubicacion />
      <FinalCta />
    </>
  );
}
