#!/usr/bin/env node
/**
 * Paquetes para subir a Hostinger a mano (Administrador de archivos de hPanel). Ver INSTALAR.md.
 *
 *   npm run paquetes              → staging y producción
 *   npm run paquetes:staging      → solo staging (gastaldi.moscode.com.ar, modo prueba)
 *   npm run paquetes:produccion   → solo producción (egastaldi.com.ar)
 *
 * Deja en paquetes/<destino>/:
 *   public_html[-staging].zip        el sitio + /admin (solo la entrada y los assets). Se descomprime DENTRO de public_html.
 *   gastaldi-private[-staging].zip   carpeta gastaldi-private/ (va AL LADO de public_html, nunca adentro):
 *                                      app/ (código del panel + seed), config.php (con clave HMAC nueva; completar los mails),
 *                                      data/panel.sqlite (tablas + catálogo actual importado), data/uploads y data/backups vacías,
 *                                      data/instalar.json (habilita el instalador web de un solo uso).
 *   gastaldi-private-app[-staging].zip  solo gastaldi-private/app/: para ACTUALIZAR el panel de un sitio ya instalado.
 *   CLAVE-INSTALACION.txt            la clave que pide el instalador. NO se sube.
 *   public_html/ y gastaldi-private/ las mismas carpetas sin comprimir (para revisar o para la Action).
 *
 * Cada corrida genera config.php, base y clave NUEVOS: son para la PRIMERA instalación. Para actualizar un sitio ya
 * instalado se sube solo public_html y gastaldi-private/app (nunca config.php ni data/).
 */
import { execFileSync, execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { randomBytes, randomInt } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const DESTINOS = {
  staging: { dominio: "gastaldi.moscode.com.ar", pub: "public_html-staging", priv: "gastaldi-private-staging", staging: true },
  produccion: { dominio: "egastaldi.com.ar", pub: "public_html", priv: "gastaldi-private", staging: false },
};
const pedidos = process.argv.includes("--staging") ? ["staging"] : process.argv.includes("--produccion") ? ["produccion"] : ["staging", "produccion"];
// bsdtar (incluido en Windows 10+) escribe rutas con "/" y respeta archivos ocultos; Compress-Archive de PowerShell 5 usa "\\" y rompe la extracción en Linux.
const TAR = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : null;
const zip = (file, cwd, what) => { rmSync(file, { force: true }); TAR ? execFileSync(TAR, ["-a", "-c", "-f", file, "-C", cwd, what], { stdio: "inherit" }) : execSync(`cd "${cwd}" && zip -qr "${file}" ${what}`, { stdio: "inherit" }); };
const list = (file) => (TAR ? execFileSync(TAR, ["-t", "-f", file], { encoding: "utf8" }) : execSync(`unzip -Z1 "${file}"`, { encoding: "utf8" })).split(/\r?\n/).filter(Boolean).map((l) => l.replace(/^\.\//, ""));
const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
const mb = (n) => (n / 1024 / 1024).toFixed(1) + " MB";
/** Clave legible para el instalador: 4 grupos de 4, sin letras que se confunden (0/O, 1/I/L). */
const clave = () => { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => A[randomInt(A.length)]).join("")).join("-"); };

function configPhp(d) {
  const hosts = d.staging ? `['${d.dominio}']` : `['${d.dominio}', 'www.${d.dominio}']`;
  return `<?php
/**
 * Configuración privada del panel y de los formularios — ${d.staging ? "STAGING (versión de prueba)" : "PRODUCCIÓN"}.
 * Va en ~/domains/${d.dominio}/gastaldi-private/config.php (al lado de public_html, NUNCA adentro).
 * Generado por npm run paquetes el ${new Date().toISOString().slice(0, 10)}. Completar lo marcado con COMPLETAR (ver INSTALAR.md).
 */
return [
  'mail_to'         => 'ventas@egastaldi.com.ar',   // COMPLETAR: casilla que recibe las consultas de la web${d.staging ? " (en staging no se usa: va todo a mail_to_staging)" : ""}
  'mail_to_staging' => '',                      // ${d.staging ? "COMPLETAR: TU casilla. En staging TODAS las consultas van acá (nunca al cliente). Vacío = no se envían." : "solo staging"}
  'mail_from'       => 'web@${d.staging ? "moscode.com.ar" : d.dominio}',   // COMPLETAR: casilla que EXISTA en hPanel → Correos, del mismo dominio (si no, los mails van a spam o no salen)
  'from_name'       => 'Web Gastaldi',
  'site_name'       => 'Gastaldi Campo y Construcción',
  'site_url'        => 'https://${d.dominio}',
  'panel_url'       => 'https://${d.dominio}/admin/',   // los links de los mails del panel salen de acá (nunca del encabezado Host)

  // Dominios desde los que se aceptan formularios (chequeo de Origin/Referer).
  'allowed_hosts' => ${hosts},
  'allow_local'   => false,

  // «Avisar a Moscode»: a quién le llega el resumen de cambios para publicar (una o varias, separadas por coma).
  'aviso_to' => '',                               // COMPLETAR: tu mail. Vacío = a los usuarios con rol Soporte Moscode.

  // Clave aleatoria de esta instalación (firma sesiones, links y límites). No compartir ni cambiar después de instalar.
  'hmac_secret' => '${randomBytes(32).toString("hex")}',

  // Publicación automática (GitHub Action «Publicar»): apagada mientras esté vacío. Se completa con el mismo valor que el secret
  // PANEL_HMAC_SECRET_${d.staging ? "STG" : "PROD"} de GitHub (mínimo 32 caracteres) cuando se encienda.
  'publish_hmac_secret' => '',

  'confirmation_enabled' => true,                 // mail de "recibimos tu consulta" a quien escribe
  'whatsapp' => [
    ['etiqueta' => 'Línea 1', 'visible' => '+54 9 2325 68-8268'],
    ['etiqueta' => 'Línea 2', 'visible' => '+54 9 2325 68-9568'],
  ],
  'min_seconds' => 3,
  'rate_limit'  => ['max' => 5, 'window' => 3600],
  'max_links'   => 3,
  'trust_forwarded_for' => false,
  'turnstile' => ['enabled' => false, 'secret' => ''],
  'data_dir' => null,                             // null = gastaldi-private/data (base, fotos, sesiones, backups)
  'mail_transport' => 'mail',
  'mail_file'      => null,
];
`;
}

for (const nombre of pedidos) {
  const d = DESTINOS[nombre];
  console.log(`\n=== Paquete ${nombre} (${d.dominio}) ===`);
  { const env = { ...process.env }; if (d.staging) env.STAGING = "1"; else delete env.STAGING; execSync("npm run build", { cwd: ROOT, stdio: "inherit", env }); }
  const out = join(ROOT, "out"); if (!existsSync(join(out, "index.html"))) throw new Error("No se generó /out/index.html");
  const base = join(ROOT, "paquetes", nombre), web = join(base, "public_html"), priv = join(base, "gastaldi-private");
  rmSync(base, { recursive: true, force: true }); mkdirSync(base, { recursive: true });

  // ---- Sitio
  cpSync(out, web, { recursive: true });
  if (d.staging) {
    // Prueba: sin sitemap, X-Robots-Tag en todo, y marcador que fuerza los mails a mail_to_staging y muestra «Panel de prueba».
    rmSync(join(web, "sitemap.xml"), { force: true });
    writeFileSync(join(web, ".htaccess"), readFileSync(join(web, ".htaccess"), "utf8") + '\n# VERSIÓN DE PRUEBA (npm run paquetes:staging)\n<IfModule mod_headers.c>\n  Header always set X-Robots-Tag "noindex, nofollow"\n</IfModule>\n');
    writeFileSync(join(web, "api/_lib/staging.flag"), "staging\n");
  }
  for (const f of [".htaccess", "404.html", "index.html", ...(d.staging ? [] : ["sitemap.xml"]), "robots.txt", "fonts/archivo-latin-v1.woff2", "api/.htaccess", "api/contacto.php", "api/mayorista.php", "api/token.php", "api/_lib/mailer.php", "api/_lib/site.php", "api/_lib/.htaccess", "admin/index.php", "admin/.htaccess", "admin/assets/admin.css", "admin/assets/admin.js", "admin/assets/upload.js"])
    if (!existsSync(join(web, f))) throw new Error(`Falta ${f} en public_html`);
  if (existsSync(join(web, "admin/_inc"))) throw new Error("La lógica del panel no puede estar en public_html");
  rmSync(join(web, "api/_lib/config.sample.php"), { force: true });   // el ejemplo no hace falta en el servidor (y no debe confundirse con el real)

  // ---- Carpeta privada
  mkdirSync(priv, { recursive: true });
  writeFileSync(join(priv, ".htaccess"), "Require all denied\n");
  writeFileSync(join(priv, "config.php"), configPhp(d));
  cpSync(join(ROOT, "panel-app"), join(priv, "app"), { recursive: true });
  cpSync(join(ROOT, "content/data"), join(priv, "app/seed"), { recursive: true });   // valores iniciales del panel
  cpSync(join(ROOT, "content/media.generated.json"), join(priv, "app/seed/media.generated.json"));   // fotos que ya publica la web
  const key = clave();
  execFileSync("php", [join(priv, "app/cli/init-db.php")], { stdio: "inherit", env: { ...process.env, GASTALDI_CONFIG: join(priv, "config.php"), GASTALDI_WEB: web, INSTALL_KEY: key } });
  for (const [f, txt] of [["data/.htaccess", "Require all denied\n"], ["data/uploads/.htaccess", "# Nada de esta carpeta se sirve ni se ejecuta desde la web.\nRequire all denied\n<IfModule mod_php.c>\n  php_flag engine off\n</IfModule>\n"], ["data/backups/.htaccess", "Require all denied\n"]])
    writeFileSync(join(priv, f), txt);
  writeFileSync(join(base, "CLAVE-INSTALACION.txt"), `Clave de instalación del panel — ${nombre} (${d.dominio})\n\n    ${key}\n\nLa pide https://${d.dominio}/admin/ la primera vez. Sirve una sola vez. NO subas este archivo al servidor.\nCambia cada vez que se corre npm run paquetes: usá la del mismo paquete que subiste.\n`);

  // ---- Zips
  const zPub = join(base, `${d.pub}.zip`), zPriv = join(base, `${d.priv}.zip`), zApp = join(base, `${d.priv.replace("gastaldi-private", "gastaldi-private-app")}.zip`);
  zip(zPub, web, "."); zip(zPriv, base, "gastaldi-private");
  zip(zApp, base, "gastaldi-private/app");   // para ACTUALIZAR un panel ya instalado: solo el código, sin config.php ni data/
  const lp = list(zPub), lv = list(zPriv);
  const need = (arr, f, z) => { if (!arr.some((x) => x === f || x === f + "/")) throw new Error(`${z}: falta ${f}`); };
  for (const f of ["index.html", ".htaccess", "admin/index.php", "api/_lib/mailer.php"]) need(lp, f, d.pub);
  if (lp.some((x) => /(^|\/)(gastaldi-private|config\.php$|panel\.sqlite|instalar\.json)/.test(x) || x.startsWith("admin/_inc"))) throw new Error(`${d.pub}.zip tiene algo privado`);
  if (d.staging !== lp.includes("api/_lib/staging.flag")) throw new Error(`${d.pub}.zip: modo prueba ${d.staging ? "faltante" : "colado en producción"}`);
  for (const f of ["gastaldi-private/.htaccess", "gastaldi-private/config.php", "gastaldi-private/app/main.php", "gastaldi-private/app/instalar.php", "gastaldi-private/app/cli/backup.php", "gastaldi-private/app/seed/site.json", "gastaldi-private/data/panel.sqlite", "gastaldi-private/data/instalar.json", "gastaldi-private/data/uploads", "gastaldi-private/data/backups"]) need(lv, f, d.priv);
  if (lv.some((x) => !x.startsWith("gastaldi-private"))) throw new Error(`${d.priv}.zip: todo tiene que ir dentro de gastaldi-private/`);
  if (lv.some((x) => /panel\.sqlite-(wal|shm)$/.test(x))) throw new Error(`${d.priv}.zip: la base quedó con archivos -wal/-shm`);
  const la = list(zApp); need(la, "gastaldi-private/app/main.php", "app");
  if (la.some((x) => !x.startsWith("gastaldi-private/app"))) throw new Error("el zip de actualización solo lleva gastaldi-private/app");
  console.log(`✔ ${nombre}: ${d.pub}.zip (${mb(statSync(zPub).size)}), ${d.priv}.zip (${mb(statSync(zPriv).size)}) + el de actualización del panel y CLAVE-INSTALACION.txt en paquetes/${nombre}/ — sitio ${mb(size(web))}`);
}
