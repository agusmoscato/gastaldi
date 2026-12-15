import type { Metadata } from "next";
import { rubros } from "@/content/rubros";
import { productos } from "@/content/productos";
import { ProductCatalog } from "@/components/ProductCatalog";
import { LaserBlock, FinalCta } from "@/components/Sections";
import { pageMeta, PAGES, breadcrumb, abs } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";

export const metadata: Metadata = pageMeta(PAGES.productos);

export default function Productos() {
  return (
    <>
      <JsonLd data={breadcrumb([["Inicio", "/"], ["Productos", "/productos/"]])} />
      {/* Lista de rubros. Sin Product/Offer: no hay precios y no se inventan ofertas. */}
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ItemList", name: "Rubros de Gastaldi Campo y Construcción", itemListElement: [...rubros].sort((a, b) => a.orden - b.orden).map((r) => ({ "@type": "ListItem", position: r.orden, name: r.nombre, url: abs(`/productos/#${r.slug}`) })) }} />
      <section className="on-dark hatch bg-carbon text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
          <h1 className="display text-[2.3rem] min-[400px]:text-5xl md:text-7xl">Productos</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/75">Elegí el rubro y consultanos por WhatsApp.</p>
          <p className="mt-6 max-w-2xl border-l-4 border-brand bg-white/10 p-4 text-lg font-semibold">Los precios dependen de la cantidad y del lugar de entrega. Consultanos por WhatsApp y te cotizamos al momento.</p>
        </div>
      </section>
      <ProductCatalog rubros={[...rubros].sort((a, b) => a.orden - b.orden)} productos={productos} />
      <LaserBlock />
      <FinalCta />
    </>
  );
}
