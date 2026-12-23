import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { Reveal } from "@/components/Reveal";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { pageMeta, PAGES, breadcrumb } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { mayoristas as m } from "@/content/mayoristas";

export const metadata: Metadata = pageMeta(PAGES.mayoristas);


export default function Mayoristas() {
  return (
    <>
      <JsonLd data={breadcrumb([["Inicio", "/"], ["Venta mayorista", "/mayoristas/"]])} />
      <section className="on-dark hatch bg-carbon text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
          <h1 className="display text-[2.3rem] min-[400px]:text-5xl md:text-7xl">{m.portada.titulo}</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/75">{m.portada.bajada}</p>
        </div>
      </section>
      <section className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-4 py-16 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:py-24">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <ul className="border-t-4 border-carbon">
            {m.beneficios.map((b, i) => (<li key={i} className="border-b border-carbon/20 py-6 md:py-8"><Reveal><h2 className="display text-[1.85rem] min-[400px]:text-4xl md:text-6xl">{b.titulo}</h2><p className="mt-2 text-lg text-muted">{b.texto}</p></Reveal></li>))}
          </ul>
          <p className="mt-8 text-lg">{m.whatsapp.texto}</p>
          <WhatsAppButton origen="mayoristas" mensaje={m.whatsapp.mensaje} className="btn btn-wa mt-4">{m.whatsapp.boton}</WhatsAppButton>
        </div>
        <div>
          <h2 className="display mb-4 text-4xl">{m.formulario.titulo}</h2>
          <ContactForm kind="quote" opciones={m.formulario.opciones} />
        </div>
      </section>
    </>
  );
}
