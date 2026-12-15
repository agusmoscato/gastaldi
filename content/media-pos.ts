/**
 * object-position por imagen (recorte en contenedores que no tienen su misma proporción).
 * Clave: ruta base de la imagen sin ancho ni extensión (la que figura en content/media.generated.json). Por defecto: centro.
 */
export const IMG_POS: Record<string, string> = {
  "/media/dron/dron-01-predio": "50% 62%",
  "/media/dron/dron-02-galpones": "50% 55%",
  "/media/dron/dron-03-playon": "50% 60%",
  "/media/cta/cta-aerea": "50% 62%",
  "/media/equipo/equipo-showroom": "50% 35%",
  "/media/equipo/equipo-galpon": "50% 40%",
  "/media/equipo/equipo-maderas": "50% 55%",
  "/media/laser/laser-chapa": "50% 50%",
  "/media/contacto/entrada-frente": "50% 60%",
  "/media/local/fachada-lateral": "40% 50%",
};
