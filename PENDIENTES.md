# Pendientes para pedirle al cliente

Todos están marcados con `TODO:` en el código (`grep -rn "TODO" content app components`).

## Marca y material gráfico
- [ ] Logo: llega primero en **PNG** (ponerlo en `media-raw/logo/`) y **hay que pedirle al cliente el SVG**. Con `npm run media` reemplaza al placeholder y define el verde de marca.
- [ ] Fotos de dron y de piso (local, depósito, productos, equipo) de la productora → `media-raw/fotos/...` (ver README). Una foto por cada uno de los 16 rubros. Hoy se muestra un panel de chapa de marca.
- [ ] Videos de la productora (DTR / Gero & Co.): dron H/V → `media-raw/video/hero/` y piso H/V → `media-raw/video/local/`. Correr `npm run media`.
- [ ] Fotos para la galería (local, depósito, obras) → `content/galeria.ts`. Vacía = sección oculta.
- [ ] Logos de marcas con las que trabajan → `content/marcas.ts`. Vacío = sección oculta. (El sitio viejo menciona Ferrum, FV, Tromen, Durlock, entre otras: confirmar cuáles mostrar.)
- [ ] Opiniones reales de clientes → `content/testimonios.ts`. Vacío = sección oculta.

## Datos del negocio
- [ ] Días de atención (el sitio viejo decía "Lun a Vie"; ¿sábados?). Horario cargado: 7:30–12:00 y 13:30–18:00.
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
- [ ] Corte láser: confirmar si también ofrecen corte de melamina / pantógrafo.
- [ ] Texto de Nosotros: validar historia (1970, Enrique Humberto Gastaldi, ampliaciones 1980 y 2010, según el sitio viejo). No se publicó ninguna cifra de años.
- [ ] Dimensión del local y del depósito; fotos del equipo (sin contacto personal).
- [ ] Zona de entrega (localidades).
- [ ] "Por qué Gastaldi" y beneficios de Mayoristas: validar los puntos.
- [ ] Nota: el sitio viejo ofrecía "envío gratuito", "30 días de garantía" y "pago seguro". NO se incluyeron: confirmar si siguen vigentes.

- [ ] Aviso de vacaciones: confirmar texto y fechas (hoy 20/12/2026 al 15/01/2027, "cerramos del 1 al 15 de enero").
- [ ] Orden de rubros: confirmado con el cliente para estos meses; revisar cuando cambie la temporada.

## Publicación en Hostinger
- [ ] Casilla de correo `web@egastaldi.com.ar` (se crea en hPanel → Correos) y casilla de destino. Se configuran en `gastaldi-private/config.php` (fuera de `public_html`).
- [ ] **DNS de mail (SPF, DKIM, DMARC)** de egastaldi.com.ar: pedir acceso al DNS o a hPanel. Valores y pasos en el README (*Entregabilidad*). Sin esto los mails pueden caer en spam.
- [ ] **Prueba manual de entrega:** enviar los dos formularios con un Gmail propio y confirmar que llegan a *Recibidos*, que el Reply-To contesta al Gmail y que llega la confirmación. (No pude probar el envío real desde mi máquina: solo con el mail simulado.)
- [ ] Verificar redirecciones en el hosting real: `curl -I https://egastaldi.com.ar/tienda/` → 301 a `/productos/` (ver `REDIRECCIONES.md`). Backup del WordPress viejo antes de pisarlo.
- [ ] Escaneo en securityheaders.com (objetivo A o superior) y revisar la consola del navegador sin errores de CSP.
- [ ] ID de Google Analytics 4 (`NEXT_PUBLIC_GA_ID`, se carga al compilar).
- [ ] Turnstile (Cloudflare): solo si aparece spam real (README).
