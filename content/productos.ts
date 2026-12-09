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

// TODO: validar con cliente. Productos de ejemplo genéricos del rubro, sin marca ni medidas inventadas.
const p = (rubroId: string, nombre: string, descripcion: string): Producto => ({
  id: `${rubroId}-${nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`,
  rubroId, nombre, descripcion, destacado: true,
});

export const productos: Producto[] = [
  p("molduras", "Moldura de terminación", "Para terminaciones de cielorrasos, paredes y aberturas."),
  p("molduras", "Zócalo", "Terminación entre pared y piso."),
  p("hierros", "Hierro nervurado", "Barras para armado de estructuras."),
  p("hierros", "Malla electrosoldada", "Malla para losas, contrapisos y pisos."),
  p("chapas", "Chapa acanalada", "Para techos y cerramientos."),
  p("chapas", "Chapa lisa laminada", "Para trabajos a medida y corte láser."),
  p("perfileria", "Perfil C", "Perfil estructural para entramados y techos."),
  p("perfileria", "Tubo estructural", "Tubos para estructuras, rejas y portones."),
  p("seco", "Placa de yeso estándar", "Placa para cielorrasos y tabiques interiores."),
  p("seco", "Perfilería para placa de yeso", "Soleras y montantes para tabiquería."),
  p("seco", "Masilla para juntas", "Para tomado de juntas y terminación."),
  p("aislantes", "Aislante térmico en rollo", "Aislación para techos y paredes."),
  p("aislantes", "Lana de vidrio", "Aislación térmica y acústica."),
  p("maderas", "Madera nativa", "Tirantes, tablas y machimbres."),
  p("maderas", "Placa fenólica", "Para encofrados y trabajos exteriores."),
  p("maderas", "Placa OSB", "Para cerramientos, pisos y techos."),
  p("melamina", "Placa de melamina", "Para muebles y revestimientos."),
  p("melamina", "Cantos de melamina", "Cantos para terminación de placas."),
  p("pisos", "Piso flotante", "Para interiores."),
  p("pisos", "Zócalos", "Terminación para pisos."),
  p("porcelanatos", "Porcelanato", "Para pisos y paredes, interior y exterior."),
  p("porcelanatos", "Cerámica", "Para pisos y revestimientos."),
  p("sanitarios", "Inodoro", "Línea de inodoros y bidets."),
  p("sanitarios", "Lavatorio", "Lavatorios y accesorios para baño."),
  p("griferias", "Grifería de baño", "Mezcladoras para lavatorio, ducha y bidet."),
  p("griferias", "Grifería de cocina", "Mezcladoras para mesada."),
  p("aberturas", "Puerta de interior", "Puertas placa y tablero."),
  p("aberturas", "Ventana", "Ventanas de aluminio y otras líneas."),
  p("plomeria", "Tanque de agua", "Tanques para almacenamiento."),
  p("plomeria", "Termotanque", "Termotanques eléctricos y a gas."),
  p("tromen", "Calefactor a leña", "Calefacción de hierro fundido."),
  p("tromen", "Parrilla y horno", "Línea gourmet para quincho y jardín."),
  p("corralon", "Cemento y cal", "Materiales de construcción tradicional."),
  p("corralon", "Ladrillos y bloques", "Para mampostería."),
].map((x) => ({ ...x, imagen: media.productos[x.id] }));
