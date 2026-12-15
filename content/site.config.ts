/*
 * TODO VALIDAR CON EL CLIENTE antes de publicar (ver PENDIENTES.md):
 *  - Historia de Nosotros (1970, Enrique Humberto Gastaldi, ampliaciones 1980 y 2010).
 *  - "Zona de entrega" y el punto "Entrega en obra": no están confirmados.
 *  - Molduras y aberturas no tienen material propio: pedir tomas a la productora.
 */
/**
 * ÚNICA fuente de datos de contacto. Cambiá acá y se actualiza todo el sitio.
 */
export const siteConfig = {
  /** "Desde 1970" en la franja bajo el hero. APAGADO hasta que el cliente confirme el año (ver PENDIENTES.md). */
  mostrarDesde1970: false,
  nombre: "Gastaldi Campo y Construcción",
  nombreCorto: "Gastaldi",
  lema: "Todo para el Campo y la Construcción",
  descripcion:
    "Corralón de materiales en San Andrés de Giles: hierros, chapas, construcción en seco, maderas, pisos, sanitarios, aberturas y más. Corte láser de chapa. Consultá por WhatsApp.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://egastaldi.com.ar",
  direccion: {
    calle: "Ruta 7 km 98",
    localidad: "San Andrés de Giles",
    provincia: "Buenos Aires",
    cp: "6720",
    pais: "AR",
    // Coordenadas aproximadas tomadas del enlace de Google Maps del sitio actual.
    lat: -34.462251,
    lng: -59.402012,
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Gastaldi+Campo+y+Construcci%C3%B3n+Ruta+7+km+98+San+Andr%C3%A9s+de+Giles",
    // Embed por búsqueda de nombre + dirección (no por coordenadas aproximadas). Ver PENDIENTES.md.
    mapsEmbed:
      "https://www.google.com/maps?q=Gastaldi+Campo+y+Construcci%C3%B3n,+Ruta+7+km+98,+San+Andr%C3%A9s+de+Giles,+Buenos+Aires&z=15&output=embed",
  },
  /** Google Search Console: pegar acá SOLO el valor de content="…" de la metaetiqueta de verificación. TODO: pedir acceso al cliente. */
  searchConsoleVerification: "",
  /** Ficha de Google Business Profile. TODO: pedir el link al cliente (se muestra en Contacto y se suma a sameAs). */
  googleBusinessUrl: "",
  /** Zonas que se declaran en los datos estructurados. TODO: confirmar zona de entrega real. */
  areaServed: ["San Andrés de Giles", "Partido de San Andrés de Giles", "Ruta 7"],
  horarios: {
    /** Poner true cuando el cliente confirme los días: recién ahí se publican los horarios en los datos estructurados. */
    confirmados: false,
    // TODO: confirmar días de atención con el cliente (¿lunes a viernes? ¿sábados?). Mientras `confirmados` sea false NO se muestran los días en el sitio ni en los datos estructurados.
    dias: "Lunes a viernes",
    tramos: ["7:30 a 12:00", "13:30 a 18:00"],
    // Para datos estructurados (schema.org)
    schema: [{ dias: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], abre: "07:30", cierra: "12:00" },
             { dias: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], abre: "13:30", cierra: "18:00" }],
  },
  whatsapp: {
    lineas: [
      { id: "linea1", etiqueta: "Línea 1", visible: "+54 9 2325 68-8268", numero: "5492325688268" },
      { id: "linea2", etiqueta: "Línea 2", visible: "+54 9 2325 68-9568", numero: "5492325689568" },
    ],
    /** Número que usan los botones "Consultar" de producto/rubro. Por defecto, Línea 1. */
    whatsappPrimary: "5492325688268",
  },
  redes: {
    instagram: "https://www.instagram.com/gastaldicampoyconstruccion/",
    instagramUser: "gastaldicampoyconstruccion",
    // Dato tomado del sitio actual. TODO: confirmar que sigue vigente y sumar otras redes.
    facebook: "https://www.facebook.com/gastaldi.campoyconstruccion",
  },
  /* El mail de destino de los formularios NO va acá (iría al JavaScript público): está en gastaldi-private/config.php */
  /**
   * Aviso de cierre / novedades: barra fina arriba del header, cerrable.
   * Se muestra solo entre `desde` y `hasta` (formato AAAA-MM-DD, ambos inclusive, hora de Argentina).
   * Para desactivarlo: dejar `desde` o `hasta` vacíos.
   */
  aviso: {
    texto: "Cerramos por vacaciones del 1 al 15 de enero. Podés dejarnos tu consulta por WhatsApp.",
    desde: "2026-12-20",
    hasta: "2027-01-15",
  },
  /** true si el logo que se cargue ya incluye el nombre (entonces no se repite el texto al lado). */
  logoIncluyeNombre: true,
} as const;

export type SiteConfig = typeof siteConfig;
