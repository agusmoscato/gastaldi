# Instalar en Hostinger a mano (sin terminal)

Todo se hace desde hPanel. Primero staging (`gastaldi.moscode.com.ar`); producción (`egastaldi.com.ar`) es igual, con los archivos de `paquetes/produccion/`.

## 0. Generar los paquetes

```
npm run paquetes            # o paquetes:staging / paquetes:produccion
```

En `paquetes/staging/` y `paquetes/produccion/` quedan tres archivos:

| Archivo | Qué es |
|---|---|
| `gastaldi-staging.zip` / `gastaldi-produccion.zip` | **Todo junto.** Adentro, arriba de todo, solo `public_html/` (el sitio y `/admin`; en staging, con modo prueba) y `gastaldi-private/` (código del panel, `config.php`, base con el contenido actual, `data/uploads` y `data/backups` vacías) |
| `LEEME-SUBIR.txt` | Los pasos en 10 líneas |
| `CLAVE-INSTALACION.txt` | La clave que pide el instalador. **No se sube** y no va en el zip |

Cada corrida genera `config.php`, base y clave nuevos. Usá siempre el zip y la clave de la misma corrida.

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

## 2. Subir el zip

1. hPanel → Archivos → **Administrador de archivos**. Entrá a `domains/gastaldi.moscode.com.ar/public_html` y **borrá todo lo que tenga adentro** (el `default.php` de Hostinger, una instalación anterior…). Si hay una carpeta `.well-known`, dejala: la usa el certificado SSL.
2. Subí un nivel, a `domains/gastaldi.moscode.com.ar/`, donde está `public_html`. Subí ahí `gastaldi-staging.zip`, **no** dentro de `public_html`.
3. Clic derecho sobre el zip → **Extraer**. Si pregunta la carpeta de destino, poné `.` (la carpeta actual).
4. Comprobá que quedó así:
   - `domains/gastaldi.moscode.com.ar/public_html/` con `index.html`, `admin/`, `api/` y `.htaccess` **directamente** adentro. Si no ves `.htaccess`, activá "mostrar archivos ocultos".
   - `domains/gastaldi.moscode.com.ar/gastaldi-private/`, con `app/`, `config.php` y `data/` adentro.
   - Si se creó una carpeta `gastaldi-staging/` con las dos adentro, mové `public_html/*` y `gastaldi-private` un nivel arriba y borrá la carpeta vacía.
5. Borrá el zip.

**Nunca** la carpeta privada dentro de `public_html`. El instalador (paso 5) lo verifica y no deja seguir si quedó adentro.

## 3. Si el subdominio es una carpeta de otro sitio

A veces hPanel crea el subdominio como carpeta de otro sitio, por ejemplo `domains/moscode.com.ar/public_html/gastaldi`. En ese caso, **no** extraigas el zip directo en `domains/moscode.com.ar/`: su `public_html/` pisaría el sitio de moscode.

1. Creá una carpeta nueva `domains/moscode.com.ar/subida/`, subí ahí el zip y extraelo con destino `.`.
2. Mové `subida/gastaldi-private` a `domains/moscode.com.ar/`, al lado del `public_html` de moscode. Así queda fuera de toda web.
3. Vaciá `public_html/gastaldi/` (dejá `.well-known` si existe) y mové ahí **el contenido** de `subida/public_html/`.
4. Borrá `subida/`.

No hay que configurar nada más. Cuando el sitio es una carpeta dentro de un `public_html`, el panel y los formularios buscan `gastaldi-private` al lado de ese `public_html`. El instalador marca ✖ si la carpeta privada quedó dentro de cualquier `public_html`. En el Cron (paso 6) la ruta pasa a ser `domains/moscode.com.ar/gastaldi-private/...`.

## 4. Completar `config.php`

Abrí `gastaldi-private/config.php` con el editor del Administrador de archivos. Arriba de todo hay un bloque **COMPLETAR**: reemplazá cada `'COMPLETAR: …'` por un mail real, entre comillas simples (por ejemplo `'mail_from' => 'web@moscode.com.ar',`).

| Clave | Staging | Producción |
|---|---|---|
| `mail_to_staging` | **Tu casilla.** En staging todas las consultas de la web van acá, nunca al cliente | (no está: no se usa) |
| `mail_to` | (vacío: no se usa) | Casilla del cliente que recibe las consultas |
| `mail_from` | Una casilla que **exista** en hPanel → Correos, del dominio `moscode.com.ar` | Una casilla que exista, de `egastaldi.com.ar` (por ejemplo `web@egastaldi.com.ar`) |
| `aviso_to` | Tu mail: recibe los "Avisar a Moscode" | Ídem |

Mientras quede un `COMPLETAR`, los formularios no mandan mails y el instalador no deja seguir.

Lo de abajo del bloque ya viene puesto, no hace falta tocarlo:
- `site_url`, `panel_url` y `allowed_hosts` (staging: `gastaldi.moscode.com.ar`; producción: `egastaldi.com.ar` y `www.egastaldi.com.ar`).
- `hmac_secret`: ya viene generado, **no lo cambies**.
- `publish_hmac_secret`: vacío; es para cuando se encienda la Action.

## 5. Crear el primer usuario (instalador web, una sola vez)

1. Abrí `https://gastaldi.moscode.com.ar/admin/`. Aparece **Instalar el panel**.
2. En **Dónde quedó cada cosa** tienen que aparecer cinco ✔. Si dice ✖ en una carpeta, volvé al paso 2 o 3. Si dice ✖ en "Mails de config.php", volvé al paso 4.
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
  /usr/bin/php /home/u269501740/domains/gastaldi.moscode.com.ar/gastaldi-private/app/cli/backup.php
  ```
  Para producción, cambiá el dominio por `egastaldi.com.ar`. Si el subdominio es una carpeta de otro sitio (paso 3): `/usr/bin/php /home/u269501740/domains/moscode.com.ar/gastaldi-private/app/cli/backup.php`.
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
| `/gastaldi-private/`, `/gastaldi-private/config.php`, `/gastaldi-private/data/panel.sqlite` | 404, porque está fuera de la web. Si da 403, la carpeta quedó DENTRO de `public_html`: movela (paso 2). En el caso del paso 3, probá también `https://moscode.com.ar/gastaldi-private/` |
| `/data/uploads/`, `/uploads/`, `/backups/` | 404 |
| `/admin/?p=media&id=x` sin haber ingresado | Lleva al ingreso del panel |
| `/admin/?p=instalar` después del paso 5 | Lleva al ingreso, o "no existe" si ya ingresaste |

**Además, en staging:**
- `/sitemap.xml` tiene que dar "no existe".
- En F12 → Red → la primera fila → Encabezados, tiene que figurar `X-Robots-Tag: noindex, nofollow`.

**Prueba de mails:** mandá una consulta desde Contacto. En staging tiene que llegar a `mail_to_staging`. Después, en el panel, editá algo y tocá **Avisar a Moscode**: te tiene que llegar el resumen a `aviso_to`.

## 8. Actualizar después (mientras la Action esté apagada)

El zip de instalación es **solo para la primera vez**. Para actualizar se usa otro:

```
npm run paquetes:produccion -- --actualizacion
```

Deja `paquetes/produccion/gastaldi-produccion-actualizacion.zip`, con `public_html/` y `gastaldi-private/app/` (sin `config.php`, sin `data/`, sin instalador). Se sube a `domains/<dominio>/` y se extrae encima: pisa el sitio y el código del panel, y no toca la base ni lo que cargó el cliente. En el caso del paso 3, extraelo en `subida/` y mové las dos partes como la primera vez, sin vaciar nada.

**Contenido que edita el cliente:**
1. El cliente toca **Avisar a Moscode** y te llega el mail.
2. En el panel (con tu usuario de soporte): Inicio → **Publicación manual** → **Descargar paquete**.
3. En tu compu:
   ```
   npm run aplicar-paquete -- <paquete.zip>
   npm run paquetes:produccion -- --actualizacion
   ```
4. Subí y extraé el zip de actualización como se explica arriba.
5. En el panel, tocá **Ya lo publiqué**.

**Nunca** vuelvas a subir `gastaldi-produccion.zip` (el de instalación) sobre un sitio que ya existe: pisaría `config.php` y la base, con todo lo que cargó el cliente.

La publicación automática (`.github/workflows/publicar.yml`) está armada y apagada. Cómo encenderla está explicado al principio de ese archivo.
