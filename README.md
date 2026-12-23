# Gastaldi Campo y Construcción — sitio web

Catálogo (sin precios, sin carrito) con consulta por WhatsApp. Next.js 15 (App Router) + TypeScript + Tailwind 4, páginas estáticas.

```bash
npm install
cp .env.example .env.local   # completar claves
npm run dev                  # http://localhost:3000
npm run build && npm start
```

## Dónde se edita cada cosa
Todo el contenido vive en `/content`:

| Qué | Archivo |
|---|---|
| **Números de WhatsApp**, dirección, horarios, redes, email de formularios, Search Console, Google Business Profile, `horarios.confirmados` | `content/data/site.json` (`site.config.ts` solo lo lee) |
| Número que usan los botones "Consultar" | `whatsapp.whatsappPrimary` (por defecto Línea 1) |
| Rubros (nombre, descripción, orden, activo, foto) | **Panel → Rubros y productos** → exporta `content/data/rubros.json` (sin foto propia se usa la de `npm run media`) |
| Productos (`rubroId`, nombre, descripción, `variantes`, `destacado`, `activo`, foto) | **Panel → Rubros y productos** → exporta `content/data/productos.json` |
| Inicio: portada (textos, video, imagen de respaldo), franja de datos, franja «Ruta 7 km 98», corte láser, «Por qué Gastaldi», galería, cierre | **Panel → Página de inicio** → exporta `content/data/inicio.json` (lo lee `content/inicio.ts`) |
| Nosotros: historia (con formato), fotos del local/depósito/aéreas, video «El local por dentro», textos, equipo | **Panel → Nosotros** → exporta `content/data/nosotros.json` (lo lee `content/nosotros.ts`) |
| Marcas / opiniones | `marcas.ts`, `testimonios.ts` (vacías = la sección se oculta) |
| Verde de marca | Sale solo del logo (ver *Logo y verde de marca*). Sin logo: `--color-brand` en `app/globals.css` |
| **Aviso de vacaciones** (texto + fechas) | `aviso` en `content/site.config.ts` |

**Agregar un rubro** (ej. "Campo"): desde el panel (*Rubros y productos → Rubros → + Agregar rubro*). Aparece solo en Inicio, Productos, el buscador, el pie y el formulario de Contacto. A mano también funciona: un objeto en `content/data/rubros.json` y sus productos con ese `rubroId` (pero el panel, una vez instalado, pisa esos archivos al publicar).
Páginas por rubro (`/productos/[rubro]`) o un CMS headless: los componentes reciben datos por props, solo hay que cambiar la fuente en `content/`.

## Aviso de cierre (vacaciones)
En `content/site.config.ts` → `aviso`: `texto`, `desde` y `hasta` (formato `AAAA-MM-DD`, ambos días inclusive, hora de Argentina). Se muestra como barra fina arriba del header solo entre esas fechas y se puede cerrar (queda cerrado en ese dispositivo hasta que cambie el texto). Con `desde` o `hasta` vacíos no aparece.

**Sin saltos de diseño (CLS 0):** el aviso sale en el HTML estático; si al compilar la fecha está en el rango, ya se ve sin esperar al JS. Un script chico que va justo debajo corre antes de que se pinte el resto y decide con la fecha real: lo oculta si venció o si la persona lo cerró (`localStorage`), o lo muestra si entró en el rango después del build. Como eso pasa antes de pintar el contenido, nunca lo empuja. La tipografía de títulos (Archivo) tampoco mueve nada: va en `public/fonts/archivo-latin-v1.woff2` con nombre fijo, precargada desde `app/layout.tsx` y con `font-display: swap`, así la marca siempre termina en Archivo. Mientras llega se ve un respaldo del sistema (Arial Bold, o Roboto en Android) escalado con `size-adjust` para ocupar el mismo ancho que Archivo a wdth 112 / 800 / mayúsculas, y los títulos cortan en los mismos renglones (medición y valores en `app/globals.css`). El título de la portada es un solo texto: la animación por palabras movía cada palabra al llegar la fuente, ahora se descubre con una máscara. No se usa `next/font` para ninguna de las dos fuentes porque, compilando en Windows, Next 15.5 no genera la precarga (su manifiesto busca rutas con `/`): el texto (Hanken Grotesk) también va desde `/fonts/`, precargado, con el respaldo de métricas que calculaba next/font; sin la precarga llegaba después de pintar y corría 1–2 px el menú y los chips de Productos. Si se cambia el archivo de la fuente, cambiarle la versión en el nombre (`-v2`): `/fonts/` se sirve con caché de un año. Test: «Archivo llega 1,5 s tarde» (CLS 0 en cinco páginas, celular y escritorio). Valor actual: 20/12/2026 al 15/01/2027.

## Cargar fotos, videos y logo (`npm run media`)
Copiá los archivos tal cual llegan a **`/media-raw`** (no se sube al repo) y corré:

```bash
npm run media
```

El script optimiza todo hacia `/public/media` y `/public/brand`, escribe `content/media.generated.json` (el sitio lee ese archivo) y muestra el peso antes y después. Es repetible: regenera todo desde cero, así que **no edites `/public/media` a mano**. Después, `npm run build` y deploy. No requiere instalar nada aparte (`ffmpeg`, `sharp` y `svgo` van como devDependencies).

```
media-raw/
  video/hero/    dron horizontal + dron vertical   → hero de Inicio
  video/local/   piso horizontal + piso vertical   → Nosotros, "El local por dentro"
  fotos/dron/    fotos de dron                     → depósito (Nosotros), fondo del CTA final, og-image
  fotos/local/   foto principal del local          → Nosotros
  fotos/deposito/                                  → Nosotros
  fotos/equipo/                                    → Nosotros (sin contacto de vendedores)
  fotos/galeria/ fotos de piso del local           → galería con lightbox (Inicio y Nosotros)
  fotos/rubros/  <slug-del-rubro>.jpg              → tarjeta del rubro
  fotos/productos/ <id-del-producto>.jpg           → tarjeta del producto
  logo/          logo.svg  (o logo.png)
```

**Convención de nombres:** el nombre del archivo en `fotos/rubros` es el `slug` de `content/rubros.ts` (ej. `chapas.jpg`, `construccion-en-seco.jpg`) y en `fotos/productos` es el `id` de `content/productos.ts` (ej. `seco-placa-de-yeso-estandar.jpg`: rubroId + nombre en minúsculas con guiones). Así se asignan solas. Rubro o producto sin foto = panel de textura de chapa, nunca un hueco.

- **Videos:** la orientación se detecta por las dimensiones (vertical → celular, horizontal → escritorio). Se recortan a 12 s, sin audio, MP4 H.264 + WebM VP9, objetivo < 3 MB cada uno (el script avisa si no lo logra), más poster AVIF/WebP. El celular baja solo el vertical y el escritorio solo el horizontal; con ahorro de datos, conexión lenta o movimiento reducido solo se ve el poster. El video empieza a pedirse recién cuando la página terminó de cargar.
- **Fotos:** AVIF + WebP en 640/1280/1920 px, sin metadatos EXIF (ubicación incluida). Los `alt` son genéricos por carpeta salvo que agregues un `<foto>.alt.txt` (ver *Textos alternativos*).
- **Logo y verde de marca:** con SVG se optimiza con SVGO; con solo PNG se generan header, footer, favicon y apple-touch (y el script avisa que falta el SVG). El verde se detecta del logo, se oscurece lo necesario para dar contraste AA con texto blanco en los botones y se escribe en `app/brand.generated.css` (único lugar). Si el logo ya trae el nombre, poné `logoIncluyeNombre: true` en `site.config.ts`. Con una foto de dron, la imagen para compartir (`og-image.jpg`) se arma sola con el logo encima.
- **Galería:** se oculta si `fotos/galeria` está vacía.

## Textos alternativos (alt) de las fotos
Por defecto cada carpeta tiene un alt genérico. Para uno **específico**, poné junto a la foto un archivo de texto con el mismo nombre y `.alt.txt`:

```
media-raw/fotos/galeria/mostrador.jpg
media-raw/fotos/galeria/mostrador.alt.txt   →  Mostrador de atención con muestras de pisos y revestimientos
media-raw/fotos/rubros/chapas.alt.txt       →  Chapas acanaladas apiladas en el depósito de Gastaldi
```
Se aplica al correr `npm run media`. Describí lo que se ve (nunca "imagen de…"). Los datos del negocio (nombre, "Ruta 7 km 98, San Andrés de Giles", teléfonos) salen de `content/site.config.ts` y se usan idénticos en footer, Contacto y datos estructurados: cargá la misma dirección en Google Business Profile.

## Arquitectura: sitio estático + PHP
El sitio se exporta a HTML estático (`output: "export"`, `trailingSlash`, imágenes ya optimizadas por `npm run media`). Los formularios envían por `fetch` a endpoints **PHP nativos** (`mail()`, sin librerías) que viven en `public/api/`. No hay Node en producción ni variables de entorno de servidor. Requisitos del hosting: **PHP 8.1+, Apache con `.htaccess` (mod_rewrite, mod_headers, mod_expires) y `mail()` habilitado** (Hostinger compartido cumple todo).

### Estructura en el servidor
```
~/domains/egastaldi.com.ar/
├── gastaldi-private/            ← FUERA de la web, al lado de public_html. Viene en el paquete (npm run paquetes, ver INSTALAR.md)
│   ├── config.php               ← mails, clave HMAC, límites, Turnstile, aviso_to (Avisar a Moscode)
│   ├── .htaccess                ← "Require all denied" (por si el hosting lo sirve igual)
│   ├── app/                     ← código del panel + seed (valores iniciales)
│   └── data/                    ← panel.sqlite, uploads/ (originales), backups/ (Cron), sesiones, rate.json, php-errors.log
└── public_html/                 ← contenido de /public_html del proyecto
    ├── .htaccess                ← HTTPS, sin www, redirecciones 301, headers, CSP, cache
    ├── index.html, nosotros/, productos/, mayoristas/, contacto/, 404.html, _next/, media/, brand/
    ├── robots.txt, sitemap.xml
    └── api/
        ├── token.php            ← entrega el timestamp firmado (HMAC) para la trampa de tiempo
        ├── contacto.php         ← formulario de Contacto
        ├── mayorista.php        ← formulario de cotización mayorista
        ├── .htaccess            ← sin cache ni indexación
        └── _lib/                ← bloqueada con .htaccess (acceso web = 403)
            ├── mailer.php, site.php (rubros permitidos, generado), config.sample.php
```
`config.php` se busca en este orden: variable de entorno `GASTALDI_CONFIG` → `../gastaldi-private/config.php` (hermana de `public_html`) → `public_html/api/_lib/config.php` (plan B si el hosting no deja subir fuera de `public_html`: esa carpeta está bloqueada con `Deny from all`). **Nunca** va en el JavaScript del sitio.

En Hostinger la carpeta "fuera de public_html" es la raíz de tu dominio en el administrador de archivos (la que contiene `public_html`).

### Qué hace cada formulario (servidor)
- Solo `POST` (otro método → 405). Chequea `Origin`/`Referer` contra `allowed_hosts` (otro origen → 403). Respuesta siempre JSON: `{ ok: true }` o `{ ok: false, errors: { campo: "mensaje" } }` con 200 / 400 / 403 / 405 / 429 / 500.
- Valida en PHP (largos, `filter_var` para el email, teléfono, rubro dentro de la lista, campos obligatorios). Rechaza `\r`/`\n` en nombre, email y asunto (anti header-injection) y escapa todo con `htmlspecialchars`.
- Antispam sin molestar: honeypot, **trampa de tiempo** (token firmado con HMAC: menos de 3 s desde que cargó = descartado en silencio), **máximo 5 envíos por IP por hora** (429), descarta mensajes con más de 3 links. Turnstile opcional.
- Manda un mail `multipart/alternative` (HTML + texto, UTF-8) **desde** `web@egastaldi.com.ar` con `Reply-To` = mail del usuario y `-f` con el remitente del dominio. Asunto: `Nueva consulta web — [Rubro] — [Nombre]` / `Cotización mayorista — [Empresa]`. Incluye tabla de campos, fecha y hora de Argentina y página de origen. Opcional (activado): mail de confirmación al usuario con las dos líneas de WhatsApp (`confirmation_enabled`).
- No guarda consultas: solo las manda por mail. Los errores de PHP no se muestran (`display_errors=0`); van a `data/php-errors.log`.

### Probar los formularios
1. **Local:** `npm run test:e2e` (usa `tests/config.test.php`, con el mail simulado en un archivo).
2. **En el hosting**, después de subir: abrí `https://egastaldi.com.ar/contacto/`, esperá unos segundos, completá y enviá con **un Gmail propio como email**. Verificá que el mail llegue a **Recibidos** (no a Spam) a la casilla de destino, que "Responder" conteste al Gmail y que llegue la confirmación al Gmail. Repetí con `/mayoristas/`.
3. Si no llega nada: revisá `gastaldi-private/data/php-errors.log` y que la casilla `web@egastaldi.com.ar` exista en hPanel.

### Entregabilidad: SPF, DKIM y DMARC (egastaldi.com.ar)
Para que los mails no caigan en spam, pedir/cargar en el DNS del dominio (en Hostinger: hPanel → *Dominios* → *DNS / Servidores de nombres*; si el dominio usa otro DNS, ahí):

| Registro | Tipo | Nombre | Valor (verificar en hPanel → Correos → *Configuración DNS*) |
|---|---|---|---|
| SPF | TXT | `@` | `v=spf1 include:_spf.mail.hostinger.com ~all` |
| DKIM | CNAME (3) | `hostingermail-a._domainkey`, `-b`, `-c` | los valores los da Hostinger al activar el correo del dominio |
| DMARC | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:ventas@egastaldi.com.ar` (después de unas semanas sin problemas, subir a `p=quarantine`) |

Solo puede existir **un** registro SPF por dominio: si ya hay uno, sumar el `include`. Los valores exactos de Hostinger pueden cambiar: copiarlos de su panel, no de este README. Verificar con https://mxtoolbox.com/SuperTool.aspx o enviando un mail a Gmail → ⋮ → *Mostrar original* (SPF/DKIM/DMARC deben decir PASS).

### Activar Turnstile (solo si aparece spam real)
1. Crear un widget en Cloudflare → Turnstile (dominio `egastaldi.com.ar`). Copiar *site key* y *secret key*.
2. `gastaldi-private/config.php`: `'turnstile' => ['enabled' => true, 'secret' => 'LA_SECRET']`.
3. `.env.local` → `NEXT_PUBLIC_TURNSTILE_SITEKEY=LA_SITE_KEY` y volver a generar (`npm run paquetes:produccion`). La CSP ya permite `challenges.cloudflare.com`.

## Panel de administración (`/admin/`)
PHP nativo + SQLite, sin Composer. El sitio público sigue siendo estático; el panel es lo único con lógica de servidor.

**Dónde vive cada cosa**
| Qué | Repo | Servidor |
|---|---|---|
| Entrada y estilos (lo único público) | `public/admin/` (`index.php`, `assets/`) | `public_html/admin/` |
| **Lógica**: sesión, base, pantallas, CLI | `panel-app/` | `gastaldi-private/app/` (**fuera de `public_html`**) |
| Valores iniciales del panel | `content/data/*.json` | `gastaldi-private/app/seed/` |
| Base SQLite, sesiones, uploads, logs | — | `gastaldi-private/data/` |

`public/admin/index.php` ubica la carpeta privada (`GASTALDI_PRIVATE` en pruebas → `public_html/api/_lib/private-path.php` (opcional) → si el sitio es una carpeta dentro del `public_html` de otro dominio, `gastaldi-private` al lado de ese `public_html` → carpeta hermana `gastaldi-private`) y le cede el control; `api/_lib/mailer.php` busca `config.php` con el mismo orden. Los comandos de `app/cli/` (Cron) encuentran el sitio por `GASTALDI_WEB`, por `data/web-path.txt` (lo anota el panel cada vez que se abre) o en la `public_html` hermana. `npm run paquetes` copia `panel-app/` y los seeds a `gastaldi-private/app/` y **falla si `admin/_inc` (o cualquier cosa privada) aparece en `public_html/` del zip**. El `.htaccess` de `/admin/` (solo `index.php` ejecuta) es una segunda barrera, no la única.

**Estado:** hecho login, sesión, recuperación por mail, cambio de contraseña, usuarios (3 + Moscode), historial, bloqueo por intentos, **Contacto y datos + SEO** (etapa 3) y **Rubros y productos con subida de fotos** (etapa 4). Inicio, Nosotros, Mayoristas, publicación y lista de consulta llegan en las etapas siguientes (el menú las muestra como "Próximamente").

### Cómo viaja el contenido
1. El cliente edita; cada sección se valida en el servidor (largos máximos, formatos) y se guarda en SQLite con sus **últimas 10 versiones** (restaurables desde la misma pantalla).
2. `php gastaldi-private/app/cli/export-content.php <carpeta>` escribe `site.json`, `faq.json`, `seo.json`, `rubros.json`, `productos.json`, `inicio.json`, `nosotros.json` y `panel-media.json` (en el repo: `content/data/`). Es lo que va a bajar el GitHub Action en la etapa de publicación; el build lee esos JSON y los textos salen en el HTML estático.
3. Excepción: **los mails de destino** de los formularios no pasan por el sitio estático (no deben estar en el JavaScript público). `api/_lib/mailer.php › g_recipient()` los lee de la base del panel y, si no hay uno válido, usa `mail_to` de `config.php`. Rigen en el momento, sin publicar.
4. Horarios: grilla por día con hasta dos tramos. **Por defecto está vacía** (no se asume ningún día). El exportador agrupa días iguales ("Lunes a viernes") y arma los datos estructurados; sin horarios cargados la web invita a consultar por WhatsApp y no publica `openingHoursSpecification`.

### Rubros, productos y fotos (etapa 4)
- **Rubros:** alta, nombre (≤60), descripción (≤140), foto con punto de foco, pausar/activar, orden (arrastrar o flechas) y papelera. La dirección `/productos#slug` se fija al crearlo y no cambia al renombrar. Un rubro con productos no va a la papelera. Pausar un rubro oculta también sus productos.
- **Productos:** nombre (≤80), rubro, descripción (≤160), medidas/variantes (hasta 20, ≤60 c/u), foto, destacado, pausar/activar, orden dentro del rubro (reusa sus lugares: el resto no se mueve), papelera. Sin precios. Lista con buscador (sin tildes ni mayúsculas, busca también en medidas y rubro), filtros por rubro y estado y páginas de 20. El id (`rubroId-nombre`) se fija al crearlo.
- Cada guardado deja versión (las últimas 10, restaurables) y entrada en el historial. Borrar definitivo desde la papelera: solo el dueño.
- Al publicar, el export escribe `rubros.json`/`productos.json` (idénticos a los actuales si nadie tocó nada) y el sitio actualiza solo Inicio, Productos, el buscador (también busca en medidas), los accesos por rubro, el pie y la lista de rubros del formulario.
- **Destacado:** en Productos, los destacados van primero dentro de su rubro (el resto mantiene el orden del panel) con una marca «Destacado» sobre la foto. No hay sección aparte en Inicio.

**Fotos (subida desde el celular o la compu)**
1. En el navegador: se abre la foto (con la orientación aplicada), se achica a 3000 px como máximo y se vuelve a guardar como JPEG (PNG sigue PNG). Lo que viaja ya no tiene EXIF ni GPS.
2. Se sube en partes de 2 MB (`?p=upload&a=init|chunk|status|finish|cancel`, CSRF por encabezado), con barra de progreso. Cada parte se reintenta sola 3 veces; si la conexión sigue cortada aparece «Reintentar» y se sigue desde la última parte que llegó (también después de recargar: la subida se reconoce por una huella del archivo). Al volver la señal (`online`) sigue sola.
3. En el servidor se valida por el **contenido** (firma del archivo), nunca por la extensión: JPG, PNG, WebP, AVIF; HEIC/HEIF; MP4 y MOV. Todo lo demás (PHP, SVG, GIF, HTML) se rechaza. Las fotos se re-codifican con GD: orientación EXIF aplicada, máx. 3000 px, **sin ningún metadato** + miniatura de 480 px. Se renombran con un id aleatorio. Topes: 40 MB por foto, `upload_max_video_mb` (600 por defecto) por video.
4. **iPhone / HEIC:** el botón «Elegir foto» no declara HEIC, así que Safari en iPhone entrega la foto ya convertida a JPEG; «Sacar foto» también entrega JPEG. Si igual llega un HEIC que el navegador no pudo abrir (p. ej. Chrome en Windows), se guarda tal cual con estado *por convertir* y se convierte a JPG al publicar. El sharp precompilado **no decodifica HEVC** (solo AVIF), así que el camino real es `heif-convert`: los workflows instalan `libheif-examples` + `libheif-plugin-libde265`. Si una foto no se puede convertir, la publicación **sigue**: esa foto queda fuera (la web mantiene la anterior), `panel-media.mjs --report` la informa y `cli/media-report.php` la marca en el panel (aviso en Inicio, marca «Foto con error» en la lista y el motivo en la foto). `tests/heic.test.mjs` prueba todo con un HEIC real generado con `heif-enc`; corre en CI (`.github/workflows/ci.yml`) y en una máquina sin libheif se saltea.
5. Los archivos quedan en `gastaldi-private/data/uploads/` (fuera de la web, con `.htaccess` «Require all denied» y PHP apagado) y el panel los muestra solo con sesión (`?p=media`, con `Content-Security-Policy: sandbox`, `nosniff` y soporte de `Range` para videos).
6. **Punto de foco:** tocando la foto se elige qué parte no se puede cortar; se ve cómo queda en recorte cuadrado y apaisado. Se exporta como `imagen.foco` y la web lo usa como `object-position`.
7. Publicación: `npm run panel-media -- --src <carpeta con los originales>` genera AVIF/WebP 640/1280/1920 en `public/media/p/` y `content/media.panel.generated.json` (ambos ignorados por git). **Caché por sha256:** una foto ya procesada no se vuelve a procesar, así que un cambio de texto no toca ninguna foto. Si falta el original, el sitio usa la foto anterior del rubro/producto. En la etapa 6 la Action baja los originales que lista `panel-media.json`.

**Importar las fotos que ya tiene la web** (una sola vez, por SSH, después del backup):
```bash
# 1. Backup de lo publicado hoy (sitio + carpeta privada)
mkdir -p ~/backups && tar czf ~/backups/antes-de-importar-$(date +%F-%H%M).tgz -C ~/domains/egastaldi.com.ar public_html gastaldi-private
# 2. Subir media-raw/fotos/rubros (y productos, si hay) a una carpeta temporal y simular
php ~/domains/egastaldi.com.ar/gastaldi-private/app/cli/import-media.php ~/import-fotos --dry-run
# 3. Importar (no pisa fotos ya cargadas en el panel salvo --force; no importa dos veces la misma foto)
php ~/domains/egastaldi.com.ar/gastaldi-private/app/cli/import-media.php ~/import-fotos
```
Lee `rubros/<slug>.jpg` y `productos/<id>.jpg`, con su `.alt.txt` si existe. Los 12 GB de originales no se suben: solo las fotos elegidas.
También completa Inicio y Nosotros (solo lo que todavía no tiene fotos propias): `galeria/` → galería de Inicio; `dron/` → fotos aéreas de Nosotros (las 3 primeras) y fondo de la franja «Ruta 7 km 98»; `local/`, `deposito/`, `laser/`, `cta/` → la primera de cada carpeta; `equipo/` → el equipo. El texto alternativo sale, en este orden, del `.alt.txt` de la foto, de `SELECCION.json` (por defecto el de la carpeta de arriba; otro con `--seleccion=<ruta>`) o del que ya publica la web (`content/media.generated.json`). Las que no tienen ninguno quedan sin texto, el script las lista y el panel las marca **«Revisar»** (en el producto, en la galería y en un aviso del inicio del panel). **Los videos no se importan:** la web sigue con los ya procesados (`public/media/video-*`) hasta que el cliente suba uno desde el panel. Probado con `media-raw/fotos` completo: 42 fotos en ~18 s; una segunda corrida no importa nada.

### Inicio y Nosotros (etapa 5)
- Cada bloque es una sección del editor con sus 10 versiones. Textos con largos máximos; íconos de una lista cerrada (cuadrícula, galpón, chat, ubicación, calendario, caja, globo, camión, pila); datos de la franja y bloques de Nosotros prendibles/apagables (incluido «Desde 1970»); `{rubros}` en un dato de la franja se reemplaza por la cantidad de rubros; corte láser con exactamente 4 cajitas.
- **Fotos sueltas** (respaldo de la portada, franja ventana, corte láser, cierre, local, depósito): mismo componente que en productos (cámara, achicado en el navegador, punto de foco). Las de fondo no piden texto alternativo; las demás sí. Sin foto propia, la web usa la de `npm run media`.
- **Galerías** (Inicio, aéreas, equipo): subir varias, ordenar arrastrando o con flechas, quitar, texto alternativo **obligatorio** y nombre opcional en el equipo. Mientras no se carguen fotos propias, el panel muestra las que publica hoy la web y no las toca; vaciar una galería a propósito oculta la sección.
- **Historia con formato:** editor simple (negrita, listas, links) sobre un `<textarea>` (sin JS se edita el HTML). El servidor la limpia con DOMDocument y una lista cerrada: `p`, `strong`, `em`, `ul`, `ol`, `li`, `br` y `a` con `https:`, `mailto:`, `tel:` o `/…` (los externos con `rel="noopener noreferrer"`). `lib/richtext.ts` la vuelve a revisar en el build y **falla** si aparece otra etiqueta o atributo.
- **Videos (portada y «El local por dentro»):** escritorio y celular, subida en partes como las fotos (MP4 o MOV, también HEVC del iPhone). Si se sube uno solo, `scripts/panel-media.mjs` arma las dos versiones del mismo archivo: escritorio 16:9 a 1920 y celular 9:16 a 1080, recortando en el **punto de foco horizontal** que se toca sobre el póster del video de escritorio (por defecto, al centro; cambiar el foco regenera solo la versión celular). Mismos topes que `npm run media`: portada **< 3 MB y 12 s**, local < 5 MB y 20 s (MP4 H.264 con CRF creciente 28→40 + WebM VP9 con tope de bitrate; sin audio ni metadatos). **Póster:** en el panel se pausa el video en el cuadro elegido y se toca «Usar este cuadro» (o se escribe el segundo, para videos que el navegador no puede mostrar); el póster sale de ese cuadro, ya recortado como el video. Cambiar solo el póster regenera solo el póster (el nombre lleva el segundo, así no queda en caché el viejo). Un video que no entra en el tope ni con la compresión máxima queda en el reporte, se marca en el panel con el motivo y la web sigue con el anterior.
- El export escribe en `panel-media.json` una entrada por video con sus versiones (`renders: [{ key: "<id>-hero-desktop", uso, variante, poster }]`); `inicio.json`/`nosotros.json` guardan solo las claves, y `content/media.panel.generated.json` queda `{ images, videos }`.
- Probado: `tests/panel.test.mjs` (etapa 5: export idéntico sin ediciones, validaciones, limpieza del HTML, galerías, videos, avisos de error y build con todo en el HTML) y `tests/video.test.mjs` (un solo archivo → dos versiones, topes, póster y video imposible de comprimir).

### Mayoristas e imagen para compartir
- **Mayoristas:** encabezado, beneficios (1 a 6), texto y mensaje del pedido por WhatsApp y el formulario: título y rubros del desplegable (todos los activos, o los que se tilden, más opciones extra como «Varios rubros»). `scripts/gen-php-data.mjs` copia esa misma lista a `public/api/_lib/site.php` (`rubrosMayoristas`), así el formulario rechaza un rubro que no esté en la lista.
- **SEO → Imagen para compartir:** una foto por página (Inicio, Nosotros, Productos, Mayoristas, Contacto) con punto de foco y vista previa de la tarjeta de WhatsApp/Facebook (dominio, título y descripción de esa página). El export guarda `og.json` y pide el recorte en `panel-media.json` (`crops: [{w:1200,h:630,x,y}]`); `panel-media.mjs` genera `public/media/p/<id>-c1200x630-<x>-<y>.jpg` (JPG sin metadatos, porque no todas las redes leen AVIF/WebP) y la página usa ese `og:image`. Sin foto propia queda la imagen general.

### Lista de consulta por WhatsApp (etapa 7)
- En Productos, cada producto tiene **«Consultar ahora»** (abre WhatsApp directo, como antes) y **«+ Agregar a mi consulta»** (cantidad con − / +, medida o detalle opcional con las variantes como sugerencia; confirmación animada y el contador sube). Cada rubro suma **«+ Agregar otro producto de …»** para pedir algo que no está en la lista (texto libre).
- **Botón «Mi consulta»** en el header (siempre) y flotante a la izquierda del de WhatsApp cuando hay productos, con la cantidad. Abre un cajón: desde la derecha en escritorio, hoja desde abajo en el celular. Miniatura, nombre, rubro, cantidad, medida y quitar; datos opcionales (nombre, localidad, retiro en el local / envío a obra con dirección o zona, comentario); selector de línea si hay más de una (la principal primero).
- **«Enviar consulta por WhatsApp»** muestra antes el mensaje tal cual va a llegar. Después de abrir WhatsApp pregunta **«¿Vaciar la lista?»**: nunca se vacía sola. Si el link supera 2000 caracteres, avisa y lo reparte en partes numeradas que sí entran.
- El mensaje lo arma `lib/lista.ts` con el formato del ejemplo del cliente (probado carácter por carácter). Lo que escribe la persona pasa por `limpiar()`: sin saltos de línea, caracteres de control, invisibles ni de dirección de texto, con largo máximo; así no puede inventar renglones ni ítems, y el link lleva un solo parámetro `text` codificado.
- Se guarda en `localStorage` (`gastaldi-lista`, todo con try/catch) y **vence a los 7 días** sin cambios. Se sincroniza entre pestañas.
- **Accesibilidad:** diálogo modal con foco atrapado, Esc cierra y devuelve el foco al botón que lo abrió, todo por teclado y avisos por `aria-live` al agregar o quitar.
- **GA4:** `add_to_list` (rubro, producto), `view_list`, `send_list_whatsapp` (cantidad de ítems), `consult_now` (rubro, producto). En el build de prueba (`STAGING=1`) no se manda ninguno.
- **Rendimiento:** el cajón se descarga recién al abrirlo (`next/dynamic`); en la carga de la página solo van los botones y un store chico.
- **Panel → Lista de consulta:** prenderla o apagarla (apagada quedan solo los botones de consulta directa) y los textos del mensaje (primera línea, última línea, cómo se escribe cada entrega) con vista previa del ejemplo. Se guarda en `content/data/lista.json`.
- Probado en `tests/suite.mjs` (agregar, cantidad, quitar, recarga, vencimiento, mensaje idéntico al ejemplo, partes, texto malicioso, teclado, celular, eventos y carga diferida) y `tests/panel.test.mjs` (sección del panel y export).

### Instalar en Hostinger
Paso a paso desde hPanel, sin terminal: **[INSTALAR.md](INSTALAR.md)**. `npm run paquetes` arma un solo zip por entorno (`paquetes/<entorno>/gastaldi-<entorno>.zip`) que se extrae en `~/domains/<dominio>/` y deja `public_html/` y `gastaldi-private/` (con `config.php` nuevo, los mails en `COMPLETAR`, la base ya creada con el catálogo actual y el instalador web de un solo uso habilitado), más `LEEME-SUBIR.txt` y `CLAVE-INSTALACION.txt` al lado. Con `-- --actualizacion`, el zip para actualizar (`public_html/` + `gastaldi-private/app/`, sin `config.php` ni `data/`). El primer usuario se crea en `/admin/` con la clave de `CLAVE-INSTALACION.txt`; el instalador (`app/instalar.php` + `data/instalar.json`) se borra solo al terminar y responde 404 si vuelve a aparecer con usuarios ya creados. Verifica antes que la carpeta privada, `config.php` y `data/` estén fuera de cualquier `public_html` y que no quede ningún mail en `COMPLETAR`.

Usuarios por consola (alternativa, hPanel → Acceso SSH). Imprime una contraseña temporal una sola vez; hay que cambiarla al entrar:
```bash
P=~/domains/egastaldi.com.ar/gastaldi-private/app/cli
php $P/create-user.php dueno@mail.com "Nombre" owner
php $P/create-user.php soporte@moscode.com.ar "Moscode" moscode
php $P/create-user.php dueno@mail.com --reset      # nueva contraseña temporal
```
(El CLI asume `public_html` hermana de la carpeta privada; si no, `GASTALDI_WEB=/ruta/a/public_html`.) "El panel no está instalado" = falta `gastaldi-private/app`; "Falta la configuración" = falta `config.php`.

Backup: `app/cli/backup.php` desde el Cron diario de hPanel (comando en INSTALAR.md): base con `VACUUM INTO` + gzip (últimas 14) y, los domingos, zip de los originales (últimos 4), en `data/backups/`. Solo escribe si falla.

### Publicación: «Avisar a Moscode» (mientras la Action está apagada)
El panel no publica solo todavía. En Inicio, «Estado de la web» lista las secciones con cambios sin publicar y el botón **Avisar a Moscode** manda a `aviso_to` (config.php; si está vacío, a los usuarios Soporte Moscode) el resumen: secciones pendientes y el historial desde la última publicación. Queda anotado («Le avisaste a Moscode el…»); si hay cambios después del aviso, vuelve a ofrecerlo. Para el rol Soporte Moscode, Inicio suma **Publicación manual**: «Descargar paquete» (contenido en JSON para `content/data` + originales de fotos y videos; «Solo textos» sin medios) y «Ya lo publiqué», que marca como publicado lo que había al bajar ese paquete (lo editado después sigue pendiente).

Publicar a mano: `npm run aplicar-paquete -- <paquete.zip>` (escribe en `content/data` solo los archivos que cambiaron, con su formato, y procesa las fotos y videos nuevos) → `npm run paquetes:produccion -- --actualizacion` → subir `gastaldi-produccion-actualizacion.zip` (INSTALAR.md, paso 8) → «Ya lo publiqué».

La Action `.github/workflows/publicar.yml` (bajar el paquete por la API firmada, procesar medios, armar y subir por SSH con cambio atómico de carpeta, y marcar publicado) está **armada y apagada**: corre solo con la variable de repo `PUBLICACION_AUTOMATICA=true`, y la API del panel responde 404 mientras `publish_hmac_secret` esté vacío. Firma: `hex(HMAC-SHA256(secreto, "<ts>\n<acción>"))` en `X-Gastaldi-Firma`, `X-Gastaldi-Ts` a menos de 5 minutos; 5 firmas malas bloquean la IP 15 minutos. Sin probar todavía contra Hostinger.

### Seguridad implementada
Contraseñas Argon2id (bcrypt si el PHP no lo tiene), mínimo 10 caracteres · cookie `HttpOnly`, `Secure` (en HTTPS), `SameSite=Strict`, ID regenerado al entrar, vence a las 8 h o a los 60 min sin uso · cambiar la contraseña cierra las otras sesiones · CSRF en todo POST (token + Origin) · 5 intentos fallidos cada 15 min por IP y por usuario (con aviso de cuánto falta) · recuperación con link de un solo uso de 30 min, sin revelar si el email existe · CSP sin `unsafe-inline`, `noindex`, `no-store`, `frame-ancestors 'none'`, bloqueado en `robots.txt` · `_inc/` denegada por `.htaccess` y solo `index.php` se ejecuta · todo queda en el historial (nunca contraseñas ni tokens). Nota: el bloqueo por usuario permite que alguien tire 5 intentos a propósito para frenar un ingreso 15 min; es el costo de proteger contra fuerza bruta.

### Probar el panel
`npm run test:e2e` incluye la fase "panel" (73 pruebas; además de lo de abajo: «Avisar a Moscode», paquete y «Ya lo publiqué», API firmada, backup, instalador de un solo uso y subdominio creado como carpeta de otro sitio): acceso sin sesión, login, CSRF, bloqueo, sesión, contraseñas, recuperación, usuarios, XSS, que la lógica no esté en la web, export idéntico al seed, validación y guardado de cada sección de Contacto/SEO, versiones y restauración; y de la etapa 4: subida en partes con corte y reanudación, EXIF enderezado y GPS borrado, rechazo de PHP/SVG/GIF/HTML disfrazados, HEIC por convertir, MOV con `Range`, topes, CSRF y origen, alta/edición/orden/papelera/versiones de rubros y productos, buscador y filtros, export idéntico al seed, una subida real desde Chromium en modo celular (foto de 4000 px achicada en el navegador, sin EXIF, con corte de conexión y «Reintentar») y un build real con la foto del panel y su punto de foco en el HTML. Los tests no corren las reglas del `.htaccess`: en el hosting real verificar que `/admin/assets/cualquier.php`, `/admin/_inc/`, `/gastaldi-private/` y la carpeta de uploads den 403 o no existan.

## Seguridad (`public/.htaccess`)
HTTPS forzado y **una sola versión: sin www** (`https://egastaldi.com.ar`), con 301. Para preferir `www`, invertir la regla 1 del `.htaccess` y `url` en `site.config.ts`. Headers: HSTS (1 año), `nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy` restrictiva, COOP y **Content-Security-Policy** ajustada a lo que usa el sitio (propio + Google Analytics/Tag Manager + embed de Google Maps + Turnstile). Nota: `script-src` lleva `'unsafe-inline'` porque la exportación estática de Next.js inyecta scripts de hidratación en línea; no hay forma de ponerles nonce sin servidor. Además: `Options -Indexes`, `ServerSignature Off`, bloqueo de `_lib/`, archivos ocultos, `*.log`, `*.md`, `*.env`.

Si agregás un servicio nuevo (otro mapa, un chat, otra analítica) y la consola muestra "Refused to … Content Security Policy", sumá su dominio a la directiva correspondiente del `.htaccess`.

**Verificar publicado:** https://securityheaders.com/?q=egastaldi.com.ar&followRedirects=on → objetivo **A o superior**. También https://observatory.mozilla.org y la consola del navegador (sin errores de CSP). `npm audit --audit-level=high` debe dar 0 (hoy da 0 vulnerabilidades; `overrides.postcss` fija la versión parcheada).

## SEO
- Cada página: un `<h1>`, title (50–63 caracteres) y description (140–160) únicos con rubro y localidad, canonical, Open Graph y Twitter Card (imagen de dron `og-image` si existe; si no, `/brand/og-default.png`). Textos en `lib/seo.ts` (`PAGES`).
- `sitemap.xml` y `robots.txt` se generan en el build con el dominio de `site.config.ts › url` (o `NEXT_PUBLIC_SITE_URL`).
- Datos estructurados (JSON-LD): `HardwareStore` completo + `WebSite` (todas las páginas), `BreadcrumbList` (internas), `ItemList` de rubros (Productos), `Service` de corte láser, `FAQPage` (Contacto). **Sin `Product`/`Offer`**: no hay precios. `openingHoursSpecification` se publica recién cuando `horarios.confirmados` pasa a `true` en `site.config.ts` (el cliente debe confirmar los días).
- Search Console: pegar el valor de verificación en `searchConsoleVerification` (`site.config.ts`). Google Business Profile: `googleBusinessUrl`.
- Redirecciones desde el WordPress viejo: ver `REDIRECCIONES.md` (en `.htaccess`).
- Preguntas frecuentes: `app/contacto/faq.ts`. **Solo respuestas confirmadas**; no agregar envíos ni garantía hasta que el cliente los confirme.
- Validar el JSON-LD en https://search.google.com/test/rich-results y https://validator.schema.org (pegando la URL publicada).

## Analítica
`NEXT_PUBLIC_GA_ID` activa GA4 (se incorpora al compilar). Eventos: `whatsapp_click` (`rubro`, `producto`, `origen`) y `generate_lead` (`formulario`: contacto|mayorista, `rubro`) cuando un formulario se envía bien.

## Animaciones
Solo `transform` y `opacity`, 150–700 ms, sin librerías: título de portada que sube y se descubre con una máscara (sin mover el layout al llegar la fuente), aparición al scrollear (una vez), tarjetas con hover/presión, botón de WhatsApp con rebote y un pulso único a los 8 s, chip activo con indicador deslizante, filtrado con View Transitions (si el navegador lo soporta), galería con zoom desde la miniatura, shake y spinner en formularios y check animado de éxito, header que se compacta con blur, menú móvil con stagger, parallax leve del dron (solo ≥1024 px). Con `prefers-reduced-motion: reduce` todo pasa a aparecer sin movimiento. Definidas en `app/globals.css`.

## Pruebas
- **CI** (`.github/workflows/ci.yml`, en cada push): suite completa sitio + panel con el Chrome del runner, y la prueba de HEIC real con libheif.
- **Lighthouse** (modo celular): `npm run build && npm run lighthouse` (Inicio y Productos; o `npm run lighthouse -- /nosotros/`). Reportes en `tests/.tmp/lighthouse/`. Cada corrida abre un Chrome nuevo (carga en frío, como PageSpeed) y `LH_RUNS=5` muestra la mediana y el rango. El servidor de prueba comprime HTML, CSS y JS como el `.htaccess` del hosting; sin eso el puntaje simulado no se parece al real.
```bash
npm run test:e2e                          # Chrome: build real + php -S + Playwright (fase base y fase con medios de prueba)
E2E_BROWSERS=chromium,firefox,webkit npm run test:e2e   # (requiere: npx playwright-core install firefox webkit)
E2E_MEDIA=0 npm run test:e2e              # saltea la fase con medios de prueba
```
Cubre: 5 páginas sin errores de consola/CSP en 5 tamaños (360, 390, 768, 1280, 1920), enlaces internos, imágenes, WhatsApp, buscador/chips, formularios (errores por campo, honeypot, trampa de tiempo, 429, mails simulados con asunto/Reply-To/escape), aviso de vacaciones por fecha, SEO y JSON-LD, galería (teclado, swipe táctil), hero (un solo video por dispositivo). La fase con medios genera fotos y videos sintéticos, los borra y deja el sitio como estaba (se niega a correr si hay archivos reales en `media-raw/`). El router de pruebas (`tests/router.php`) **no ejecuta** las reglas de redirección del `.htaccess`: esas se verifican en el hosting real (`curl -I https://egastaldi.com.ar/tienda/` → 301).

## Publicar en Hostinger (hosting compartido)
```bash
npm run paquetes            # paquetes/staging y paquetes/produccion (o paquetes:staging / paquetes:produccion)
npm run paquetes:produccion -- --actualizacion   # zip para actualizar un sitio ya instalado
```
La instalación completa, paso a paso desde hPanel, está en **[INSTALAR.md](INSTALAR.md)**. Además:
1. **Antes:** si hay Google Analytics, crear `.env.local` con `NEXT_PUBLIC_GA_ID=G-XXXX`.
2. En hPanel → *Correos* crear la casilla de `mail_from` (Hostinger entrega bien solo si el remitente es del propio dominio). Cargar SPF/DKIM/DMARC (ver arriba).
3. Si el sitio viejo (WordPress) está en `public_html`, hacer backup antes de subir.
4. Activar el SSL gratuito del dominio. El `.htaccess` fuerza HTTPS y saca el `www`.
5. Probar: las 5 páginas, una redirección vieja (`/tienda/`), un botón de WhatsApp y **los dos formularios** (ver *Probar los formularios*). Después: securityheaders.com y Search Console (enviar `sitemap.xml`).

Cada cambio de contenido: ver «Publicación: Avisar a Moscode» más arriba (paquete del panel → `npm run aplicar-paquete` → `npm run paquetes:produccion -- --actualizacion` → subir el zip de actualización). `build:hostinger` y `build:staging` siguen como alias de `paquetes:produccion` y `paquetes:staging`.

Ver `PENDIENTES.md` para lo que falta recibir del cliente.
