import { siteConfig } from "@/content/site.config";

export type WaContext = { rubro?: string; producto?: string; mensaje?: string };

export function waMessage({ rubro, producto, mensaje }: WaContext): string {
  if (mensaje) return mensaje;
  if (producto && rubro) return `Hola, quiero consultar por: ${producto} (${rubro}). Cantidad: __ · Entrega en: __`;
  if (producto) return `Hola, quiero consultar por: ${producto}. Cantidad: __ · Entrega en: __`;
  if (rubro) return `Hola, quiero consultar por productos de ${rubro}. Cantidad: __ · Entrega en: __`;
  return siteConfig.whatsapp.mensaje || "Hola, quiero hacer una consulta.";
}

export function waLink(ctx: WaContext = {}, numero: string = siteConfig.whatsapp.whatsappPrimary): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(waMessage(ctx))}`;
}

export const LASER_MSG = "Hola, quiero consultar por corte láser de chapa. Mi diseño: __ · Espesor: __ · Cantidad: __";
