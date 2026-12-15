import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { Reveal } from "@/components/Reveal";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { pageMeta, PAGES, breadcrumb } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";

export const metadata: Metadata = pageMeta(PAGES.mayoristas);

// TODO: validar beneficios con el cliente.
const beneficios = [
  ["Precio por volumen", "Cotizamos según cantidad y rubro."],
  ["Logística", "Coordinamos la entrega según tu localidad."],
  ["Asesoramiento", "Te ayudamos a armar el listado de materiales."],
];

export default function Mayoristas() {
  return (
    <>
      <JsonLd data={breadcrumb([["Inicio", "/"], ["Venta mayorista", "/mayoristas/"]])} />
      <section className="on-dark hatch bg-carbon text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
          <h1 className="display text-[2.3rem] min-[400px]:text-5xl md:text-7xl">Venta mayorista</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/75">Para constructoras, arquitectos y otros corralones.</p>
        </div>
      </section>
      <section className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-4 py-16 md:px-8 lg:grid-cols-[1fr_1.2fr] lg:py-24">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <ul className="border-t-4 border-carbon">
            {beneficios.map(([t, d]) => (<li key={t} className="border-b border-carbon/20 py-6 md:py-8"><Reveal><h2 className="display text-[1.85rem] min-[400px]:text-4xl md:text-6xl">{t}</h2><p className="mt-2 text-lg text-muted">{d}</p></Reveal></li>))}
          </ul>
          <p className="mt-8 text-lg">¿Preferís hablar directo? Mandanos tu listado por WhatsApp.</p>
          <WhatsAppButton origen="mayoristas" mensaje="Hola, quiero pedir una cotización mayorista. Rubro: __ · Pedido: __ · Entrega en: __" className="btn btn-wa mt-4">Pedir cotización por WhatsApp</WhatsAppButton>
        </div>
        <div>
          <h2 className="display mb-4 text-4xl">Pedí tu cotización</h2>
          <ContactForm kind="quote" />
        </div>
      </section>
    </>
  );
}
