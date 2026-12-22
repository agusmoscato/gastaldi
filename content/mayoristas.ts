import data from "./data/mayoristas.json";
import { rubros } from "./rubros";

type Raw = {
  portada: { titulo: string; bajada: string };
  beneficios: { items: { titulo: string; texto: string }[] };
  whatsapp: { texto: string; boton: string; mensaje: string };
  formulario: { titulo: string; rubros: string[] | null; extra: string[] };
};
const d = data as unknown as Raw;

/** Opciones del formulario: los rubros elegidos en el panel (null = todos los activos) + las extra. Las mismas valida el PHP (scripts/gen-php-data.mjs). */
const opciones = [...new Set([...(Array.isArray(d.formulario.rubros) ? rubros.filter((r) => d.formulario.rubros!.includes(r.id)) : rubros).map((r) => r.nombre), ...(d.formulario.extra ?? [])])];

/** Contenido de Venta mayorista (content/data/mayoristas.json, lo reemplaza el panel al publicar). */
export const mayoristas = { ...d, beneficios: d.beneficios.items, formulario: { titulo: d.formulario.titulo, opciones } };
