# Pendientes para pedirle al cliente

Todos están marcados con `TODO:` en el código (`grep -rn "TODO" content app components`).

## Marca y material gráfico
- [ ] **Logo SVG oficial**: hoy el sitio usa un **vector provisorio** (`media-raw/logo/logo.svg`, generado con `scripts/logo-vector.mjs` desde el JPG del cliente; dos colores, versión blanca e isotipo). El cliente tiene que mandar el SVG oficial para reemplazarlo (mismos nombres: `logo.svg`, `logo-blanco.svg`, `isotipo.svg`, `isotipo-blanco.svg`).
- [x] (histórico) Logo: llegaba primero en **PNG** (ponerlo en `media-raw/logo/`) y **hay que pedirle al cliente el SVG**. Con `npm run media` reemplaza al placeholder y define el verde de marca.
- [ ] Fotos de dron y de piso (local, depósito, productos, equipo) de la productora → `media-raw/fotos/...` (ver README). Una foto por cada uno de los 16 rubros. Hoy se muestra un panel de chapa de marca.
- [ ] Videos de la productora (DTR / Gero & Co.): dron H/V → `media-raw/video/hero/` y piso H/V → `media-raw/video/local/`. Correr `npm run media`.
- [ ] Fotos para la galería (local, depósito, obras) → `content/galeria.ts`. Vacía = sección oculta.
- [ ] Logos de marcas con las que trabajan → `content/marcas.ts`. Vacío = sección oculta. (El sitio viejo menciona Ferrum, FV, Tromen, Durlock, entre otras: confirmar cuáles mostrar.)
- [ ] Opiniones reales de clientes → `content/testimonios.ts`. Vacío = sección oculta.

## Datos del negocio
- [ ] Días de atención (el sitio viejo decía "Lun a Vie"; ¿sábados?). **Los días NO se muestran** mientras `horarios.confirmados` sea false; solo se muestra el horario 7:30–12:00 y 13:30–18:00 (tomado del sitio viejo, a confirmar también).
- [x] Ubicación confirmada: "Ruta 7 km 98". El mapa se embebe por búsqueda de nombre y dirección (no por coordenadas) y se verificó en el navegador: el pin cae sobre "Gastaldi - Campo y Construcción". Si Google cambia la ficha, revisarlo.
- [ ] Email de destino de los formularios (el sitio viejo tiene info@ y ventas@). Hoy: `ventas@egastaldi.com.ar` (en `gastaldi-private/config.php › mail_to`).
- [ ] **Días de atención** → al confirmarlos, cargarlos en `content/site.config.ts` y poner `horarios.confirmados: true` (recién ahí se publican los horarios en Google vía datos estructurados).
- [ ] **Link de la ficha de Google Business Profile** → `googleBusinessUrl` en `site.config.ts` (TODO: pedir al cliente). Cargar en la ficha la misma dirección "Ruta 7 km 98, San Andrés de Giles" y los mismos teléfonos.
- [ ] **Verificación de Google Search Console**: pedir acceso (o que el cliente agregue la propiedad) y pegar el código en `searchConsoleVerification`. Después enviar `sitemap.xml`.
- [ ] Zona de entrega real (hoy `areaServed` declara San Andrés de Giles y Ruta 7).
- [ ] Respuestas de FAQ sobre **envíos y garantía**: no se publicaron (el sitio viejo decía "envío gratuito" y "30 días de garantía"; confirmar).
- [ ] Facebook: confirmar que sigue vigente, y otras redes.
- [ ] Dominio egastaldi.com.ar: tener acceso a hPanel (o que el dominio apunte al hosting) y activar SSL.

## Contenido
- [ ] Lista de productos destacados reales (2–3 por rubro, 16 rubros). Hoy hay 34 productos genéricos de ejemplo, sin marca ni medidas (incluye 2 de "Molduras y terminaciones": validar con cliente).
- [ ] Rubro "Campo": qué productos mostrar (tranqueras, mangas, cepos, etc. aparecen en el sitio viejo).
- [ ] **Corte de melamina**: la foto de Melamina (IMG_0337) muestra una seccionadora. Confirmar con el cliente si ofrecen servicio de corte de melamina y, si es así, sumarlo como servicio junto al corte láser.
- [ ] **Corte láser**: la imagen del bloque son chapas decorativas caladas del showroom (IMG_0376). En la carpeta Chapas solo apareció una máquina de corte (IMG_0328) que no se pudo confirmar como láser: pedir fotos/video del láser en funcionamiento.
- [ ] Texto de Nosotros: validar historia (1970, Enrique Humberto Gastaldi, ampliaciones 1980 y 2010, según el sitio viejo). No se publicó ninguna cifra de años.
- [ ] Dimensión del local y del depósito; fotos del equipo (sin contacto personal).
- [ ] Zona de entrega (localidades).
- [ ] "Por qué Gastaldi" y beneficios de Mayoristas: validar los puntos.
- [ ] Nota: el sitio viejo ofrecía "envío gratuito", "30 días de garantía" y "pago seguro". NO se incluyeron: confirmar si siguen vigentes.

- [ ] Aviso de vacaciones: confirmar texto y fechas (hoy 20/12/2026 al 15/01/2027, "cerramos del 1 al 15 de enero").
- [ ] Orden de rubros: confirmado con el cliente para estos meses; revisar cuando cambie la temporada.

## Para validar con el cliente ANTES de publicar en egastaldi.com.ar
Texto visible hoy en el sitio de prueba, pero **sin confirmar** (marcado `TODO VALIDAR CON EL CLIENTE` en `app/nosotros/page.tsx`, `components/Sections.tsx` y `content/site.config.ts`):
- [ ] **Historia de Nosotros**: 1970, Enrique Humberto Gastaldi, ampliaciones de los 80 y 2010 (tomado del sitio viejo).
- [ ] **"Zona de entrega"** (Nosotros): localidades reales.
- [ ] **Punto "Entrega en obra"** ("Por qué Gastaldi", Inicio): confirmar que se ofrece y en qué zona.

## Pedir tomas a la productora
- [ ] **Molduras y terminaciones**: sin material propio (hoy un plano cercano de Maderas, IMG_0343).
- [ ] **Aberturas**: sin material propio (hoy una toma del Showroom, IMG_0400).

## Publicación en Hostinger
- [ ] Casilla de correo `web@egastaldi.com.ar` (se crea en hPanel → Correos) y casilla de destino. Se configuran en `gastaldi-private/config.php` (fuera de `public_html`).
- [ ] **DNS de mail (SPF, DKIM, DMARC)** de egastaldi.com.ar: pedir acceso al DNS o a hPanel. Valores y pasos en el README (*Entregabilidad*). Sin esto los mails pueden caer en spam.
- [ ] **Prueba manual de entrega:** enviar los dos formularios con un Gmail propio y confirmar que llegan a *Recibidos*, que el Reply-To contesta al Gmail y que llega la confirmación. (No pude probar el envío real desde mi máquina: solo con el mail simulado.)
- [ ] Verificar redirecciones en el hosting real: `curl -I https://egastaldi.com.ar/tienda/` → 301 a `/productos/` (ver `REDIRECCIONES.md`). Backup del WordPress viejo antes de pisarlo.
- [ ] Escaneo en securityheaders.com (objetivo A o superior) y revisar la consola del navegador sin errores de CSP.
- [ ] ID de Google Analytics 4 (`NEXT_PUBLIC_GA_ID`, se carga al compilar).
- [ ] Turnstile (Cloudflare): solo si aparece spam real (README).

## Material real (carga del Drive)
- [ ] **Consentimiento del equipo**: confirmar con Gastaldi que las personas que aparecen están de acuerdo (3 fotos en "El equipo", más planos del montaje y de la galería; salen del REEL 3 y de Maderas). No se usaron primeros planos de clientes: los videos del mostrador (IMG_0367 a 0370) se descartaron por eso.
- [ ] **Rubros sin material propio claro** (usan el plano más cercano; pedir fotos de estos productos):
  - *Molduras y terminaciones*: se usa un plano de tablas y listones de madera del depósito (Maderas IMG_0343). El showroom no tiene un plano claro de molduras.
  - *Aberturas*: no hay puertas ni ventanas claras en Galpón 3 ni en Corralón (se revisaron los 20 videos de Galpón 3 y todas las miniaturas de Corralón). Se usa el panel del showroom con marcos negros (Showroom IMG_0400).
  - *Griferías, Pisos y Porcelanatos*: salen del showroom (exhibidores), no de stock.
  - *Hierros y mallas*, *Perfilería*: planos de estantería y pilas, sin producto con marca.
- [ ] Fotos de **productos concretos**: los cuadros no muestran productos con la claridad necesaria, así que cada producto muestra la imagen de su rubro.
- [ ] Videos que **no se descargaron** (por peso): REEL 2 completo, 12 de las tomas lentas del dron y el resto de cada carpeta (Chapas 26 de 38, Maderas 26 de 36, Corralón 13 de 22, Galpón 3 ya revisada completa). Si el cliente quiere otro plano, se baja de la misma carpeta.
- [ ] Dron: todas las tomas son 1080p (no 4K); el hero del celular usa una toma vertical nativa.
- [ ] Lo que quedó fuera: `media-raw/` pesa más de 12 GB y **no va al repo ni al hosting**. Se regenera todo con `npm run media` (ver `docs/SELECCION.md` para saber qué archivo y qué segundo se usó en cada lugar).
