import type { Img } from "./media";
import { media } from "./media";

export type Producto = {
  id: string;
  rubroId: string;
  nombre: string;
  descripcion: string;
  /** Medidas o variantes. Dejar vacío si no hay datos confirmados. */
  variantes?: string[];
  /** Se asigna sola si existe media-raw/fotos/productos/<id>.jpg (ver README). */
  imagen?: Img;
  destacado: boolean;
};

import data from "./data/productos.json";

/** Los productos viven en content/data/productos.json (lo reemplaza el panel al publicar). Solo los activos; el orden es el del archivo. */
export const productos: Producto[] = data
  .filter((p) => p.activo !== false)
  .map(({ id, rubroId, nombre, descripcion, destacado, ...rest }) => ({
    id, rubroId, nombre, descripcion, destacado,
    ...("variantes" in rest && rest.variantes ? { variantes: rest.variantes as string[] } : {}),
    imagen: media.productos[id],
  }));
