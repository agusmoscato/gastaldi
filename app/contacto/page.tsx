import { Photo } from "@/components/Photo";
import { media } from "@/content/media";
import type { Metadata } from "next";
import { siteConfig as s } from "@/content/site.config";
import { ContactForm } from "@/components/ContactForm";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { pageMeta, PAGES, breadcrumb } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { faqs } from "./faq";
import { PinIcon, InstagramIcon, FacebookIcon } from "@/components/Icons";

export const metadata: Metadata = pageMeta(PAGES.contacto);

export default function Contacto() {
  const d = s.direccion;
  return (
    <>
      <JsonLd data={breadcrumb([["Inicio", "/"], ["Contacto", "/contacto/"]])} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }} />
      <section className="on-dark hatch bg-carbon text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20"><h1 className="display text-[2.3rem] min-[400px]:text-5xl md:text-7xl">Contacto</h1></div>
      </section>
      <section className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-4 py-16 md:px-8 lg:grid-cols-2 lg:py-24">
        <div className="space-y-8">
          <div>
            <h2 className="display text-4xl">El local</h2>
            <address className="mt-2 text-lg not-italic">{d.calle}<br />{d.localidad}, {d.provincia}</address>
            <p className="mt-3">{s.horarios.confirmados && <><strong>{s.horarios.dias}</strong><br /></>}{s.horarios.tramos.join(" y ")} hs</p>
            <a href={d.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-dark mt-4"><PinIcon className="size-5" />Cómo llegar</a>
          </div>
          <div>
            <h2 className="display text-4xl">WhatsApp</h2>
            <div className="mt-3 flex flex-col items-stretch gap-3 sm:max-w-sm">
              {s.whatsapp.lineas.map((l) => (<WhatsAppButton key={l.id} numero={l.numero} origen={`contacto-${l.id}`}>{l.etiqueta} · {l.visible}</WhatsAppButton>))}
            </div>
          </div>
          <div>
            <h2 className="display text-4xl">Redes</h2>
            <ul className="mt-3 space-y-1">
              <li><a className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4" href={s.redes.instagram} target="_blank" rel="noopener noreferrer"><InstagramIcon className="size-5" />@{s.redes.instagramUser}</a></li>
              {s.googleBusinessUrl && <li><a className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4" href={s.googleBusinessUrl} target="_blank" rel="noopener noreferrer"><PinIcon className="size-5" />Google Business Profile</a></li>}
              {s.redes.facebook && <li><a className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4" href={s.redes.facebook} target="_blank" rel="noopener noreferrer"><FacebookIcon className="size-5" />Facebook</a></li>}
            </ul>
          </div>
          {media.fotos.contacto[0] && <div className="relative aspect-[16/9] overflow-hidden bg-carbon"><Photo img={media.fotos.contacto[0]} alt={media.fotos.contacto[0].alt ?? "Frente del local de Gastaldi"} fill sizes="(min-width:1024px) 50vw, 100vw" /></div>}
          <div className="aspect-[16/10] bg-arena">
            <iframe title="Mapa: ubicación de Gastaldi" src={d.mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="size-full border-0" />
          </div>
        </div>
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="display mb-4 text-4xl">Envianos tu consulta</h2>
          <ContactForm kind="contact" />
        </div>
      </section>
      <section aria-labelledby="faq" className="bg-arena py-16 md:py-24">
        <div className="mx-auto max-w-4xl px-4 md:px-8">
          <h2 id="faq" className="display text-[1.85rem] min-[400px]:text-4xl md:text-6xl">Preguntas frecuentes</h2>
          <div className="mt-8 border-t-4 border-carbon">
            {faqs.map((f) => (
              <details key={f.q} className="faq group border-b border-carbon/20">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-bold">{f.q}<span aria-hidden="true" className="faq-plus text-2xl">+</span></summary>
                <p className="pb-5 pr-8 text-lg text-carbon/80">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
