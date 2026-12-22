/** Lista de consulta por WhatsApp: prendida/apagada y textos del mensaje (content/data/lista.json, lo reemplaza el panel). */
import data from "./data/lista.json";
import { siteConfig } from "./site.config";
import type { Textos } from "@/lib/lista";

export const listaActiva: boolean = data.estado.activa !== false;
export const listaTextos: Textos = data.mensaje;
/** Líneas para mandar la lista: la principal primero. */
export const listaLineas = [...siteConfig.whatsapp.lineas].sort((a, b) => Number(b.numero === siteConfig.whatsapp.whatsappPrimary) - Number(a.numero === siteConfig.whatsapp.whatsappPrimary));
