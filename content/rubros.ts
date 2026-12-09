import type { Img } from "./media";
import { media } from "./media";

export type Rubro = {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string;
  /** Se asigna sola si existe media-raw/fotos/rubros/<slug>.jpg (ver README). Sin foto: panel de chapa. */
  imagen?: Img;
  orden: number;
};

/**
 * Orden = prioridad comercial de estos meses. Para sumar "Campo": agregar un objeto acá (y sus productos).
 * TODO: preguntar qué productos de campo mostrar.
 */
const base: Omit<Rubro, "orden" | "imagen">[] = [
  { id: "molduras", slug: "molduras-y-terminaciones", nombre: "Molduras y terminaciones", descripcion: "Molduras, zócalos y detalles para terminar cada ambiente." },
  { id: "seco", slug: "construccion-en-seco", nombre: "Construcción en seco / Drywall", descripcion: "Perfilería, PVC, placas de yeso y masillas." },
  { id: "hierros", slug: "hierros-y-mallas", nombre: "Hierros y mallas", descripcion: "Barras, mallas y hierros para estructuras y losas." },
  { id: "chapas", slug: "chapas", nombre: "Chapas", descripcion: "Chapas para techos, cerramientos y trabajos a medida." },
  { id: "perfileria", slug: "perfileria", nombre: "Perfilería", descripcion: "Perfiles, tubos y caños estructurales." },
  { id: "porcelanatos", slug: "porcelanatos-y-ceramicas", nombre: "Porcelanatos y cerámicas", descripcion: "Terminaciones para pisos y paredes." },
  { id: "pisos", slug: "pisos", nombre: "Pisos", descripcion: "Pisos para interior y exterior." },
  { id: "aislantes", slug: "aislantes", nombre: "Aislantes", descripcion: "Aislación térmica e hidrófuga para obra." },
  { id: "maderas", slug: "maderas", nombre: "Maderas nativas, fenólicos y OSB", descripcion: "Maderas nativas, placas fenólicas y OSB." },
  { id: "melamina", slug: "melamina", nombre: "Melamina", descripcion: "Placas melamínicas para muebles y revestimientos." },
  { id: "sanitarios", slug: "sanitarios", nombre: "Sanitarios", descripcion: "Inodoros, bidets, lavatorios y accesorios." },
  { id: "griferias", slug: "griferias", nombre: "Griferías", descripcion: "Griferías para baño y cocina." },
  { id: "aberturas", slug: "aberturas", nombre: "Aberturas", descripcion: "Puertas y ventanas para interior y exterior." },
  { id: "plomeria", slug: "plomeria", nombre: "Plomería", descripcion: "Caños, conexiones, tanques y termotanques." },
  { id: "tromen", slug: "tromen", nombre: "Tromen", descripcion: "Calefacción, parrillas y línea gourmet." },
  { id: "corralon", slug: "corralon-de-materiales", nombre: "Corralón de materiales", descripcion: "Materiales de construcción tradicional." },
];

export const rubros: Rubro[] = base.map((r, i) => ({ ...r, orden: i + 1, imagen: media.rubros[r.slug] }));
