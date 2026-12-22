import Link from "next/link";
import { siteConfig as s } from "@/content/site.config";
import { rubros } from "@/content/rubros";
import { marcas } from "@/content/marcas";
import { testimonios } from "@/content/testimonios";
import { galeria } from "@/content/galeria";
import { media } from "@/content/media";
import { Photo } from "./Photo";
import { Gallery } from "./Gallery";
import { LASER_MSG } from "@/lib/whatsapp";
import { WhatsAppButton } from "./WhatsAppButton";
import { Reveal } from "./Reveal";

/** "Dieciséis rubros…": el número sale de la cantidad real de rubros activos (los edita el panel). */
const LETRAS = ["Cero", "Un", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez", "Once", "Doce", "Trece", "Catorce", "Quince", "Dieciséis", "Diecisiete", "Dieciocho", "Diecinueve", "Veinte", "Veintiún", "Veintidós", "Veintitrés", "Veinticuatro", "Veinticinco", "Veintiséis", "Veintisiete", "Veintiocho", "Veintinueve", "Treinta"];
const enLetras = (n: number) => LETRAS[n] ?? String(n);
import { Media } from "./Placeholder";
import { AdviceIcon, ArrowIcon, BoxIcon, CalendarIcon, ChatIcon, GridIcon, PinIcon, TruckIcon, VolumeIcon, WarehouseIcon } from "./Icons";
import { HeroWatch } from "./HeroWatch";
import { Window } from "./Window";
import Image from "next/image";
import { HeroVideo } from "./HeroVideo";
import { ScrollCue } from "./ScrollCue";
import { JsonLd } from "./JsonLd";
import { abs } from "@/lib/seo";
import { Horarios } from "./Horarios";

const TITULO = "Todo para el campo y la construcción".split(" ");

export function SectionTitle({ children, sub, dark }: { children: React.ReactNode; sub?: string; dark?: boolean }) {
  return (
    <div className="mb-10 max-w-3xl md:mb-14">
      <h2 data-fx="title" className="display text-[1.85rem] min-[400px]:text-4xl md:text-6xl">{children}</h2>
      {sub && <p className={`mt-4 text-lg ${dark ? "text-white/75" : "text-muted"}`}>{sub}</p>}
    </div>
  );
}
const wrap = "mx-auto max-w-7xl px-4 md:px-8";

export function Hero() {
  return (
    <section className="on-dark hatch relative isolate overflow-hidden bg-carbon text-white">
      <HeroWatch />
      <HeroVideo />
      {/* Velo general suave: el video se ve. El degradado fuerte va solo detrás del texto (abajo en celular, abajo a la izquierda en escritorio). */}
      <div className="absolute inset-0 -z-10 bg-carbon/10" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-carbon/90 via-carbon/50 via-40% to-transparent to-70% md:hidden" />
      <div className="absolute inset-0 -z-10 hidden bg-[radial-gradient(ellipse_75%_92%_at_15%_84%,rgb(17_17_17/0.85),rgb(17_17_17/0.45)_55%,transparent_80%)] md:block" />
      <div className={`hero-copy ${wrap} flex min-h-[calc(100svh-8.5rem)] flex-col justify-end pb-7 pt-16 md:min-h-[calc(100svh-5rem)] md:pb-20 md:pt-24`}>
        <p className="hero-in mb-3 inline-flex items-center gap-2 text-[13px] font-semibold tracking-wide text-arena [text-shadow:0_1px_10px_rgb(0_0_0/.7)] md:mb-5 md:text-sm" style={{ "--d": "50ms" } as React.CSSProperties}><PinIcon className="size-4 shrink-0 md:size-5" />Ruta 7 km 98 · San Andrés de Giles</p>
        <h1 className="display max-w-6xl text-[clamp(1.5rem,8.2vw,2.3rem)] sm:text-6xl lg:text-8xl">{TITULO.map((w, i) => (<span key={i}><span className="w" style={{ "--i": i } as React.CSSProperties}>{w}</span>{" "}</span>))}</h1>
        <p className="hero-in mt-4 max-w-xl text-base text-white/85 md:mt-6 md:text-xl" style={{ "--d": "650ms" } as React.CSSProperties}>Corralón de materiales con todo en un solo lugar. Consultá disponibilidad y precio por WhatsApp.</p>
        <div className="hero-in mt-5 flex flex-col gap-2.5 sm:flex-row md:mt-8 md:gap-3" style={{ "--d": "800ms" } as React.CSSProperties}>
          <WhatsAppButton origen="hero" className="btn btn-wa !min-h-12 text-base md:!min-h-14 md:text-lg" />
          <Link href="/productos" className="btn btn-line !min-h-12 text-base md:!min-h-14 md:text-lg">Ver productos <ArrowIcon className="size-5" /></Link>
        </div>
      </div>
      <ScrollCue />
    </section>
  );
}

/** Franja de datos clave bajo el hero. "Desde 1970" solo con siteConfig.mostrarDesde1970 (apagado hasta que el cliente lo confirme). */
export function Franja() {
  const items: [React.ReactNode, string, string][] = [
    [<GridIcon key="g" className="size-7" />, `${rubros.length} rubros`, "en un solo lugar"],
    [<WarehouseIcon key="w" className="size-7" />, "Depósito propio", "con stock"],
    [<ChatIcon key="c" className="size-7" />, "WhatsApp", "dos líneas de atención"],
    [<PinIcon key="p" className="size-7" />, "Ruta 7 km 98", "San Andrés de Giles"],
    ...(s.mostrarDesde1970 ? [[<CalendarIcon key="y" className="size-7" />, "Desde 1970", "empresa familiar"] as [React.ReactNode, string, string]] : []),
  ];
  return (
    <section aria-label="Datos clave" className="on-dark bg-brand-ink text-white">
      <ul className={`${wrap} grid grid-cols-2 gap-x-4 gap-y-5 py-6 md:py-7 ${items.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"} lg:gap-x-8`}>
        {items.map(([ic, t, d]) => (
          <li key={t} className="flex items-center gap-3">
            <span className="shrink-0 text-arena">{ic}</span>
            <span className="min-w-0 leading-tight"><span className="display block text-[0.95rem] [text-wrap:balance] md:text-lg">{t}</span><span className="block text-xs text-white/70 md:text-sm">{d}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RubroGrid() {
  return (
    <section className="bg-hueso py-20 md:py-28">
      <div className={wrap}>
        <SectionTitle sub={`${enLetras(rubros.length)} rubros en un solo corralón. Tocá uno para ver los productos.`}>Todo lo que necesitás para tu obra</SectionTitle>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
          {rubros.map((r, i) => (
            <li key={r.id}>
              <Reveal delay={(i % 4) * 70}>
                <Link href={`/productos#${r.slug}`} className="card group relative block aspect-[4/5] overflow-hidden bg-carbon text-white">
                  <Media img={r.imagen} alt={`Rubro ${r.nombre}`} label={r.nombre.split(" ")[0]} className="card-img" sizes="(min-width:768px) 25vw, 50vw" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-carbon to-transparent p-2.5 pt-16 md:p-4">
                    <h3 className="display text-[clamp(0.65rem,3.6vw,1.25rem)] leading-tight [hyphens:none] [overflow-wrap:normal] md:text-lg lg:text-[clamp(1rem,1.7vw,1.5rem)]">{r.nombre}</h3>
                    <span className="card-go mt-2 flex items-center gap-1 text-sm font-semibold text-arena">Consultar <ArrowIcon className="size-4" /></span>
                  </div>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function LaserBlock() {
  return (
    <section id="corte-laser" className="on-dark hatch bg-brand-ink py-20 text-white md:py-28">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Service", serviceType: "Corte láser de chapa", name: "Corte láser de chapa a medida", description: "Corte láser de chapa laminada de todos los espesores, hasta 12 mm, según el diseño del cliente y con material propio.", provider: { "@id": `${s.url}/#negocio` }, areaServed: s.areaServed, url: abs("/productos/#corte-laser") }} />
      <div className={`${wrap} grid grid-cols-1 gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center`}>
        <div>
          <p className="mb-3 text-sm font-bold tracking-widest text-arena">SERVICIO DESTACADO</p>
          <h2 data-fx="title" className="display text-[1.85rem] min-[400px]:text-4xl md:text-6xl">Corte láser de chapa</h2>
          <p className="mt-6 max-w-xl text-lg text-white/85">Cortamos chapa laminada de todos los espesores, hasta 12 mm, según tu diseño y con material propio. Tenemos un catálogo de chapas decorativas como inspiración, pero hacemos lo que vos pidas.</p>
          <div className="mt-8"><WhatsAppButton mensaje={LASER_MSG} rubro="Corte láser" origen="laser" className="btn !min-h-14 bg-white text-carbon hover:bg-arena">Consultá tu diseño por WhatsApp</WhatsAppButton></div>
        </div>
        <div className="space-y-px">
          {media.fotos.laser[0] && <div data-fx="zoom" className="relative aspect-[16/10] overflow-hidden bg-carbon"><Photo img={media.fotos.laser[0]} alt={media.fotos.laser[0].alt ?? "Chapa decorativa calada"} fill sizes="(min-width:1024px) 40vw, 100vw" /></div>}
        <dl className="grid grid-cols-2 gap-px bg-white/20 text-center">
          {[["Hasta 12 mm", "de espesor"], ["Tu diseño", "o el de nuestro catálogo"], ["Material propio", "chapa laminada"], ["A medida", "cantidades a pedido"]].map(([t, d]) => (
            <div key={t} className="bg-brand-ink p-6"><dt className="display text-xl sm:text-2xl md:text-3xl">{t}</dt><dd className="mt-1 text-sm text-white/70">{d}</dd></div>
          ))}
        </dl>
        </div>
      </div>
    </section>
  );
}

// TODO: validar con cliente (puntos tomados del sitio actual y del brief).
const porque: [React.ReactNode, string, string][] = [
  [<BoxIcon key="a" className="size-9" />, "Todo en un solo lugar", "Construcción tradicional y en seco, terminaciones y campo, en el mismo corralón."],
  [<AdviceIcon key="b" className="size-9" />, "Asesoramiento", "Personal capacitado para ayudarte a elegir el material justo."],
  /* TODO VALIDAR CON EL CLIENTE (ver PENDIENTES.md): "Entrega en obra" no está confirmada. */
  [<TruckIcon key="c" className="size-9" />, "Entrega en obra", "Consultanos por la entrega en tu zona."],
  [<VolumeIcon key="d" className="size-9" />, "Venta mayorista", "Precio por volumen para constructoras, arquitectos y corralones."],
];
export function WhyGastaldi() {
  return (
    <section className="bg-arena py-20 md:py-28">
      <div className={wrap}>
        <SectionTitle>Por qué Gastaldi</SectionTitle>
        <ul className="grid grid-cols-1 gap-px bg-carbon/20 sm:grid-cols-2 xl:grid-cols-4">
          {porque.map(([ic, t, d]) => (
            <li key={t} className="bg-arena p-6 md:p-8"><span className="mb-4 block text-brand">{ic}</span><h3 className="display text-xl">{t}</h3><p className="mt-3 text-carbon/80">{d}</p></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Marcas() {
  if (!marcas.length) return null;
  return (
    <section className="bg-hueso py-16 md:py-20"><div className={wrap}>
      <SectionTitle>Marcas con las que trabajamos</SectionTitle>
      <ul className="grid grid-cols-2 items-center gap-6 md:grid-cols-4 lg:grid-cols-6">
        {marcas.map((m) => (<li key={m.nombre} className="relative h-16"><Image src={m.logo} alt={m.nombre} fill className="object-contain" sizes="160px" /></li>))}
      </ul>
    </div></section>
  );
}

export function Galeria() {
  if (!galeria.length) return null;
  return (
    <section className="on-dark bg-carbon py-20 text-white md:py-28"><div className={wrap}>
      <SectionTitle dark>Conocé el corralón</SectionTitle>
      <Gallery photos={galeria} />
    </div></section>
  );
}

export function Opiniones() {
  if (!testimonios.length) return null;
  return (
    <section className="bg-hueso py-20 md:py-28"><div className={wrap}>
      <SectionTitle>Lo que dicen nuestros clientes</SectionTitle>
      <ul className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {testimonios.map((t) => (<li key={t.nombre}><figure className="border-l-4 border-brand bg-white p-6"><blockquote>{t.texto}</blockquote><figcaption className="mt-3 font-bold">{t.nombre}</figcaption></figure></li>))}
      </ul>
    </div></section>
  );
}

export function Ubicacion() {
  const d = s.direccion;
  return (
    <section className="bg-hueso py-20 md:py-28">
      <div className={`${wrap} grid grid-cols-1 gap-8 lg:grid-cols-2`}>
        <div>
          <SectionTitle>Visitanos en San Andrés de Giles</SectionTitle>
          <address className="text-xl not-italic">{d.calle}<br />{d.localidad}, {d.provincia}</address>
          <Horarios className="mt-4 text-lg" strong />
          <a href={d.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-dark mt-8"><PinIcon className="size-5" />Cómo llegar</a>
        </div>
        <div className="aspect-[4/3] w-full bg-arena lg:aspect-auto lg:min-h-80">
          <iframe title="Mapa: ubicación de Gastaldi en Ruta 7 km 98" src={d.mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="size-full border-0" />
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  const bg = media.fotos.cta[0] ?? media.fotos.dron[0];
  const body = (
    <div className={`${wrap} flex flex-col items-start gap-8 py-16 md:flex-row md:items-center md:justify-between md:py-24`}>
      <h2 data-fx="title" className="display max-w-2xl text-[1.85rem] min-[400px]:text-4xl md:text-6xl">¿Qué necesitás para tu obra?</h2>
      <WhatsAppButton origen="cta-final" className="btn !min-h-14 bg-white text-carbon hover:bg-arena">Consultar por WhatsApp</WhatsAppButton>
    </div>
  );
  if (!bg) return <section className="on-dark hatch relative isolate overflow-hidden bg-brand text-white">{body}</section>;
  return <section aria-label="Consultanos"><Window img={bg} overlay="bg-carbon/75">{body}</Window></section>;
}

/** Franja de transición con efecto ventana: solo una aérea del predio y la dirección (dato confirmado). */
export function PredioBand() {
  const bg = media.fotos.dron[0];
  if (!bg) return null;
  return (
    <section aria-label="Ubicación del predio">
      <Window img={bg} alt="" overlay="bg-carbon/55" className="grid h-[55vh] min-h-[22rem] place-items-center">
        <p className="display px-6 text-center text-[clamp(1.5rem,6.2vw,3.75rem)] [text-shadow:0_2px_24px_rgb(0_0_0/.55)]" data-fx="title">Ruta 7 km 98 · San Andrés de Giles</p>
      </Window>
    </section>
  );
}
