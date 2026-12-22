import type { Img } from "./media";
import { media } from "./media";
import { panelImg, type PanelRef } from "./panel-media";

export type Rubro = {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string;
  /** Se asigna sola si existe media-raw/fotos/rubros/<slug>.jpg (ver README). Sin foto: panel de chapa. */
  imagen?: Img;
  orden: number;
};

import data from "./data/rubros.json";

/**
 * Los rubros viven en content/data/rubros.json (lo reemplaza el panel al publicar). Solo se muestran los activos, ordenados por `orden`.
 * La foto: la que se subió al panel (con su punto de foco) o, si no hay, la de media-raw (npm run media).
 */
export const rubros: Rubro[] = data
  .filter((r) => r.activo !== false)
  .sort((a, b) => a.orden - b.orden)
  .map((r) => ({ id: r.id, slug: r.slug, nombre: r.nombre, descripcion: r.descripcion, orden: r.orden, imagen: panelImg((r as { imagen?: PanelRef }).imagen) ?? media.rubros[r.slug] }));
