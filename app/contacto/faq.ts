import { siteConfig as s } from "@/content/site.config";

/** Solo respuestas ya conocidas. NO agregar envíos ni garantía hasta que el cliente los confirme (ver PENDIENTES.md). */
export const faqs: { q: string; a: string }[] = [
  { q: "¿Por qué no tienen precios en la web?", a: "Porque el precio depende de la cantidad y del lugar de entrega. Escribinos por WhatsApp y te cotizamos al momento." },
  { q: "¿Dónde están?", a: `En ${s.direccion.calle}, ${s.direccion.localidad}, ${s.direccion.provincia}.` },
  { q: "¿Cuál es el horario?", a: s.horarios.confirmados ? `${s.horarios.dias}, de ${s.horarios.tramos.join(" y de ")} hs.` : "Consultanos por WhatsApp los días y horarios de atención.", },
  { q: "¿Venden por mayor?", a: "Sí. Tenemos precio por volumen para constructoras, arquitectos y otros corralones. Pedí tu cotización desde la página Mayoristas." },
  { q: "¿Hacen cortes láser a medida?", a: "Sí. Cortamos chapa laminada de todos los espesores, hasta 12 mm, según tu diseño y con material propio. Consultanos por WhatsApp." },
];
