# Instalar en Hostinger a mano (sin terminal)

Todo se hace desde hPanel. Primero staging (`gastaldi.moscode.com.ar`); producción (`egastaldi.com.ar`) es igual, con los archivos de `paquetes/produccion/`.

## 0. Generar los paquetes

```
npm run paquetes            # o paquetes:staging / paquetes:produccion
```

En `paquetes/staging/` y `paquetes/produccion/` quedan:

| Archivo | Qué es | Dónde va |
|---|---|---|
| `public_html-staging.zip` / `public_html.zip` | El sitio y la entrada del panel (`/admin`) | Se descomprime **dentro** de `public_html` |
| `gastaldi-private-staging.zip` / `gastaldi-private.zip` | La carpeta `gastaldi-private/`: código del panel, `config.php`, base con el contenido actual, `data/uploads` y `data/backups` vacías | Se descomprime **al lado** de `public_html`, nunca adentro |
| `gastaldi-private-app*.zip` | Solo el código del panel | No se usa ahora: es para actualizar (paso 8) |
| `CLAVE-INSTALACION.txt` | La clave que pide el instalador | **No se sube** |

Cada corrida genera `config.php`, base y clave nuevos. Usá siempre los tres archivos de la misma corrida.

Así tiene que quedar el servidor:

```
~/domains/gastaldi.moscode.com.ar/
├── public_html/              ← sitio (index.html, admin/, api/, .htaccess…)
└── gastaldi-private/         ← AL LADO de public_html (app/, config.php, data/)
```

Para producción, lo mismo bajo `~/domains/egastaldi.com.ar/`.

## 1. PHP

hPanel → Sitios web → Administrar → Avanzado → **Configuración de PHP**:
- Versión **8.2 o más nueva**.
- `memory_limit` de **256M** o más (las fotos se procesan en el servidor).
- Extensiones `pdo_sqlite`, `gd`, `zip` y `exif`: vienen activas por defecto, pero confirmalo en la pestaña de extensiones.

## 2. Subir el sitio

1. hPanel → Archivos → **Administrador de archivos**. Entrá a `domains/gastaldi.moscode.com.ar/public_html`.
2. Si hay un `default.php` de Hostinger, borralo.
3. Subí `public_html-staging.zip`. Clic derecho sobre el zip → **Extraer**. Si pregunta la carpeta de destino, poné `.` (la carpeta actual).
4. Comprobá que `index.html`, `admin/`, `api/` y `.htaccess` quedaron **directamente** dentro de `public_html`.
   - Si se creó una subcarpeta con el nombre del zip, entrá, seleccioná todo, usá **Mover** hacia `public_html` y borrá la subcarpeta vacía.
   - Si no ves `.htaccess`, activá "mostrar archivos ocultos".
5. Borrá el zip.

## 3. Subir la carpeta privada

1. Subí un nivel, a `domains/gastaldi.moscode.com.ar/`, donde está `public_html`.
2. Subí `gastaldi-private-staging.zip` y extraelo con destino `.`.
3. Tiene que quedar `domains/gastaldi.moscode.com.ar/gastaldi-private/`, con `app/`, `config.php` y `data/` adentro.
   - Si quedó `gastaldi-private-staging/gastaldi-private/`, mové `gastaldi-private` un nivel arriba y borrá la carpeta vacía.
4. Borrá el zip.

**Nunca** dentro de `public_html`. El instalador (paso 5) lo verifica y no deja seguir si quedó adentro.

> **Si el subdominio quedó como carpeta de otro sitio**, por ejemplo `domains/moscode.com.ar/public_html/gastaldi`, la carpeta "de al lado" estaría dentro del `public_html` de moscode. En ese caso:
> 1. Poné la privada en `domains/moscode.com.ar/gastaldi-private-staging/`.
> 2. Creá el archivo `public_html/gastaldi/api/_lib/private-path.php` con este contenido (con tu usuario en lugar de `u123456789`):
>    ```php
>    <?php return '/home/u123456789/domains/moscode.com.ar/gastaldi-private-staging';
>    ```
> 3. En el Cron (paso 6) usá esa misma ruta.

## 4. Completar `config.php`

Abrí `gastaldi-private/config.php` con el editor del Administrador de archivos. Completá lo marcado `COMPLETAR`:

| Clave | Staging | Producción |
|---|---|---|
| `mail_to_staging` | **Tu casilla.** En staging todas las consultas de la web van acá, nunca al cliente | (no se usa) |
| `mail_to` | (no se usa) | Casilla del cliente que recibe las consultas |
| `mail_from` | Una casilla que **exista** en hPanel → Correos, del dominio `moscode.com.ar` | Una casilla que exista, de `egastaldi.com.ar` (por ejemplo `web@egastaldi.com.ar`) |
| `aviso_to` | Tu mail: recibe los "Avisar a Moscode" | Ídem |

Estas claves ya vienen bien, solo revisalas:
- `site_url`, `panel_url` y `allowed_hosts` (staging: `gastaldi.moscode.com.ar`; producción: `egastaldi.com.ar` y `www.egastaldi.com.ar`).
- `hmac_secret`: ya viene generado, **no lo cambies**.
- `publish_hmac_secret`: dejalo vacío; es para cuando se encienda la Action.

## 5. Crear el primer usuario (instalador web, una sola vez)

1. Abrí `https://gastaldi.moscode.com.ar/admin/`. Aparece **Instalar el panel**.
2. En **Dónde quedó cada cosa** tienen que aparecer cuatro ✔. Si alguna dice ✖, volvé al paso 3.
3. Completá:
   - La clave de `CLAVE-INSTALACION.txt`.
   - Tu email y tu nombre.
   - Rol **Soporte Moscode**.
   - Una contraseña de 10 caracteres o más.
4. Te deja adentro del panel. El instalador se borra solo (`app/instalar.php` y `data/instalar.json`), y `/admin/?p=instalar` ya no existe.
5. **Usuarios → Agregar**: invitá al dueño. Le llega un mail para crear su contraseña.

Con 5 claves equivocadas, el instalador se bloquea 15 minutos para esa IP.

**Con terminal (alternativa):** hPanel → Avanzado → Acceso SSH, y en la terminal:

```
php ~/domains/gastaldi.moscode.com.ar/gastaldi-private/app/cli/create-user.php tu@mail.com "Agustín" moscode
```

Muestra una contraseña temporal que el panel pide cambiar al entrar. Después abrí una vez `https://gastaldi.moscode.com.ar/admin/?p=instalar`: responde "no existe" y borra los archivos del instalador.

## 6. Backup diario (Cron Jobs)

hPanel → Avanzado → **Cron Jobs** → tipo **Personalizado**.

- **Comando:**
  ```
  /usr/bin/php /home/u123456789/domains/gastaldi.moscode.com.ar/gastaldi-private/app/cli/backup.php
  ```
  Reemplazá `u123456789` por tu usuario de Hostinger: aparece en hPanel → Archivos → Cuentas FTP, o en la ruta del Administrador de archivos. Para producción, cambiá el dominio por `egastaldi.com.ar`.
- **Horario:** minuto `30`, hora `3`, el resto `*` (todos los días a las 3:30, hora del servidor).
- **Qué guarda:**
  - Todos los días, la base comprimida (`data/backups/panel-AAAAMMDD-HHMMSS.sqlite.gz`). Quedan las últimas 14.
  - Los domingos, un zip con las fotos y videos originales (`uploads-….zip`). Quedan los últimos 4.
- **Para probarlo:** dejalo en "cada minuto" una vez. Fijate que aparezca un `panel-….sqlite.gz` en `gastaldi-private/data/backups/` y volvelo a 3:30.
  - Si no aparece y te llega un mail de error del Cron, cambiá `/usr/bin/php` por `/opt/alt/php82/usr/bin/php`.
  - Si sale bien, no escribe nada, así que el Cron no manda mails.
- **Para restaurar:**
  1. Bajá el `.sqlite.gz` y descomprimilo (7-Zip).
  2. Renombralo `panel.sqlite`.
  3. Reemplazá `gastaldi-private/data/panel.sqlite`, en un momento en que nadie esté usando el panel.

## 7. Verificar en el navegador

**Tienen que funcionar:**
- `https://<dominio>/`: la web. En staging, con la franja amarilla "Versión de prueba".
- `https://<dominio>/admin/`: el ingreso al panel. En staging dice "Panel de prueba".

**No tienen que mostrar nada.** Para el sitio, un bloqueo (403) y una página inexistente (404) se ven igual: la página "Esta página no existe" de la web. Lo que **nunca** tiene que pasar es que se vea el contenido de un archivo o que se descargue algo. Para ver el código: F12 → **Red** → recargar → columna **Estado** (tiene que decir 403 o 404).

| Ruta | Esperado |
|---|---|
| `/admin/_inc/`, `/admin/_inc/core.php` | 403 o 404: la lógica del panel no está en la web (y en `/admin` solo se ejecuta `index.php`) |
| `/admin/cli/create-user.php`, `/admin/config.php` | 403 o 404 |
| `/admin/.htaccess`, `/.htaccess` | 403 |
| `/api/_lib/`, `/api/_lib/mailer.php`, `/api/_lib/site.php`, `/api/_lib/config.php` | 403 |
| `/api/_lib/staging.flag` (staging) | 403 |
| `/gastaldi-private/`, `/gastaldi-private/config.php`, `/gastaldi-private/data/panel.sqlite` | 404, porque está fuera de la web. Si da 403, la carpeta quedó DENTRO de `public_html`: movela (paso 3) |
| `/data/uploads/`, `/uploads/`, `/backups/` | 404 |
| `/admin/?p=media&id=x` sin haber ingresado | Lleva al ingreso del panel |
| `/admin/?p=instalar` después del paso 5 | Lleva al ingreso, o "no existe" si ya ingresaste |

**Además, en staging:**
- `/sitemap.xml` tiene que dar "no existe".
- En F12 → Red → la primera fila → Encabezados, tiene que figurar `X-Robots-Tag: noindex, nofollow`.

**Prueba de mails:** mandá una consulta desde Contacto. En staging tiene que llegar a `mail_to_staging`. Después, en el panel, editá algo y tocá **Avisar a Moscode**: te tiene que llegar el resumen a `aviso_to`.

## 8. Actualizar después (mientras la Action esté apagada)

**Contenido que edita el cliente:**
1. El cliente toca **Avisar a Moscode** y te llega el mail.
2. En el panel (con tu usuario de soporte): Inicio → **Publicación manual** → **Descargar paquete**.
3. En tu compu:
   ```
   npm run aplicar-paquete -- <paquete.zip>
   npm run paquetes:produccion
   ```
4. Subí **solo** `public_html.zip` a `public_html` y extraelo encima (pisa los archivos).
5. En el panel, tocá **Ya lo publiqué**.

**Código del panel:** subí `gastaldi-private-app.zip` a `domains/<dominio>/` y extraelo encima. Pisa solo `gastaldi-private/app/`.

**Nunca** vuelvas a subir `gastaldi-private.zip` sobre una instalación que ya existe: pisaría `config.php` y la base, con todo lo que cargó el cliente.

La publicación automática (`.github/workflows/publicar.yml`) está armada y apagada. Cómo encenderla está explicado al principio de ese archivo.
