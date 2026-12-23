#!/usr/bin/env node
/**
 * Paquetes para subir a Hostinger a mano (Administrador de archivos de hPanel). Ver INSTALAR.md.
 *
 *   npm run paquetes              → staging y producción
 *   npm run paquetes:staging      → solo staging (gastaldi.moscode.com.ar, modo prueba)
 *   npm run paquetes:produccion   → solo producción (egastaldi.com.ar)
 *   … -- --actualizacion          → además, el zip para ACTUALIZAR un sitio ya instalado (sitio + código del panel)
 *
 * Deja en paquetes/<entorno>/:
 *   gastaldi-<entorno>.zip   UN zip para la PRIMERA instalación. Se descomprime en ~/domains/<dominio>/ y deja:
 *                              public_html/        el sitio + /admin (en staging, con modo prueba)
 *                              gastaldi-private/   app/ (panel + seed), config.php (mails en COMPLETAR, lo demás puesto),
 *                                                  data/panel.sqlite (catálogo actual importado), data/uploads y data/backups
 *                                                  vacías, data/instalar.json (habilita el instalador web de un solo uso)
 *   LEEME-SUBIR.txt          los pasos, en 10 líneas
 *   CLAVE-INSTALACION.txt    la clave que pide el instalador. NO va en el zip ni se sube.
 *   gastaldi-<entorno>-actualizacion.zip   (solo con --actualizacion) public_html/ + gastaldi-private/app/: sin config.php ni data/
 * Y en paquetes/.armado/<entorno>/ las mismas carpetas sin comprimir (para revisar y para la Action de publicación).
 *
 * Cada corrida genera config.php, base y clave NUEVOS: el zip de instalación es para la PRIMERA vez. Sobre un sitio ya
 * instalado se sube solo el de actualización (nunca config.php ni data/).
 */
import { execFileSync, execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { randomBytes, randomInt } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const DESTINOS = {
  staging: { dominio: "gastaldi.moscode.com.ar", staging: true, otro: "moscode.com.ar" },
  produccion: { dominio: "egastaldi.com.ar", staging: false },
};
const HOSTINGER_USER = "u269501740";   // usuario de Hostinger (sale en las rutas: /home/<usuario>/domains/…), para el comando del Cron
const actualizacion = process.argv.includes("--actualizacion");
const pedidos = process.argv.includes("--staging") ? ["staging"] : process.argv.includes("--produccion") ? ["produccion"] : ["staging", "produccion"];
// bsdtar (incluido en Windows 10+) escribe rutas con "/" y respeta archivos ocultos; Compress-Archive de PowerShell 5 usa "\\" y rompe la extracción en Linux.
const TAR = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : null;
const zip = (file, cwd, what, excl = []) => { rmSync(file, { force: true }); TAR ? execFileSync(TAR, ["-a", "-c", "-f", file, ...excl.flatMap((x) => ["--exclude", x]), "-C", cwd, ...what], { stdio: "inherit" }) : execSync(`cd "${cwd}" && zip -qr "${file}" ${what.join(" ")}${excl.map((x) => ` -x "${x}"`).join("")}`, { stdio: "inherit" }); };
const list = (file) => (TAR ? execFileSync(TAR, ["-t", "-f", file], { encoding: "utf8" }) : execSync(`unzip -Z1 "${file}"`, { encoding: "utf8" })).split(/\r?\n/).filter(Boolean).map((l) => l.replace(/^\.\//, ""));
const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
const mb = (n) => (n / 1024 / 1024).toFixed(1) + " MB";
/** Clave legible para el instalador: 4 grupos de 4, sin letras que se confunden (0/O, 1/I/L). */
const clave = () => { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => A[randomInt(A.length)]).join("")).join("-"); };

function configPhp(d) {
  const hosts = d.staging ? `['${d.dominio}']` : `['${d.dominio}', 'www.${d.dominio}']`;
  const mails = d.staging
    ? `  'mail_to_staging' => 'COMPLETAR: tu casilla. En staging TODAS las consultas de la web van acá (nunca al cliente)',
  'mail_from'       => 'COMPLETAR: una casilla que EXISTA en hPanel → Correos, @moscode.com.ar (p. ej. web@moscode.com.ar)',
  'aviso_to'        => 'COMPLETAR: tu mail (recibe los «Avisar a Moscode»; varios, separados por coma)',`
    : `  'mail_to'         => 'COMPLETAR: la casilla del cliente que recibe las consultas (p. ej. ventas@${d.dominio})',
  'mail_from'       => 'COMPLETAR: una casilla que EXISTA en hPanel → Correos, @${d.dominio} (p. ej. web@${d.dominio})',
  'aviso_to'        => 'COMPLETAR: tu mail (recibe los «Avisar a Moscode»; varios, separados por coma)',`;
  return `<?php
/**
 * Configuración privada del panel y de los formularios — ${d.staging ? "STAGING (versión de prueba)" : "PRODUCCIÓN"} (${d.dominio}).
 * Va en ~/domains/${d.dominio}/gastaldi-private/config.php (al lado de public_html, NUNCA adentro).
 * Generado por npm run paquetes el ${new Date().toISOString().slice(0, 10)}.
 */
return [
  // ████████████████████████████  COMPLETAR  ████████████████████████████
  // Reemplazá cada 'COMPLETAR: …' por un mail real, entre comillas simples.
  // Ejemplo:  'mail_from' => 'web@${d.staging ? "moscode.com.ar" : d.dominio}',
  // El instalador del panel no deja seguir mientras quede alguno.
${mails}
  // ─────────────── Hasta acá. Todo lo de abajo ya está puesto: no hace falta tocarlo. ───────────────

  ${d.staging ? "'mail_to'         => '',   // en staging no se usa: todo va a mail_to_staging" : "'mail_to_staging' => '',   // solo para staging"}
  'from_name'       => 'Web Gastaldi',
  'site_name'       => 'Gastaldi Campo y Construcción',
  'site_url'        => 'https://${d.dominio}',
  'panel_url'       => 'https://${d.dominio}/admin/',   // los links de los mails del panel salen de acá (nunca del encabezado Host)

  // Dominios desde los que se aceptan formularios (chequeo de Origin/Referer).
  'allowed_hosts' => ${hosts},
  'allow_local'   => false,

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

/** LEEME-SUBIR.txt: 10 líneas como máximo. */
function leeme(d, nombre) {
  const D = `domains/${d.dominio}`, cron = (dom) => `/usr/bin/php /home/${HOSTINGER_USER}/domains/${dom}/gastaldi-private/app/cli/backup.php`;
  const completar = d.staging ? "mail_to_staging, mail_from y aviso_to" : "mail_to, mail_from y aviso_to";
  const l = [
    `GASTALDI · ${nombre.toUpperCase()} (${d.dominio}) · solo para la PRIMERA instalación. Detalle y verificaciones: INSTALAR.md`,
    `1. hPanel → Administrador de archivos → ${D}/public_html: borrá TODO lo que tenga adentro (si hay una carpeta .well-known, dejala).`,
    `2. Subí gastaldi-${nombre}.zip a ${D}/ (al lado de public_html, NO adentro) → clic derecho → Extraer → destino "." → borrá el zip. Quedan public_html/ y gastaldi-private/ una al lado de la otra.`,
    `3. Abrí gastaldi-private/config.php (Editar) y reemplazá cada 'COMPLETAR: …' (${completar}) por un mail real. El resto ya está puesto.`,
    `4. Instalador: https://${d.dominio}/admin/ → la clave de CLAVE-INSTALACION.txt (ese archivo no se sube), tu mail, rol Soporte Moscode y contraseña.`,
    `5. hPanel → Avanzado → Cron Jobs → Personalizado, todos los días a las 3:30 (minuto 30, hora 3): ${cron(d.dominio)}`,
  ];
  if (d.otro) l.push(
    `Si el subdominio está como carpeta de otro sitio (domains/${d.otro}/public_html/gastaldi): extraé el zip en una carpeta nueva domains/${d.otro}/subida/ (NUNCA directo en domains/${d.otro}/: pisaría su public_html),`,
    `  mové subida/gastaldi-private a domains/${d.otro}/ (al lado de su public_html), vaciá public_html/gastaldi y mové ahí el CONTENIDO de subida/public_html; borrá subida/. El panel encuentra la carpeta solo.`,
    `  En ese caso el Cron es: ${cron(d.otro)}`,
  );
  l.push("Nunca vuelvas a subir este zip sobre un sitio ya instalado: pisa la base y config.php (para actualizar: npm run paquetes -- --actualizacion).");
  if (l.length > 10) throw new Error("LEEME-SUBIR.txt pasa de 10 líneas");
  return l.join("\r\n") + "\r\n";   // CRLF: se lee bien en el Bloc de notas
}

for (const nombre of pedidos) {
  const d = DESTINOS[nombre];
  console.log(`\n=== Paquete ${nombre} (${d.dominio}) ===`);
  { const env = { ...process.env }; if (d.staging) env.STAGING = "1"; else delete env.STAGING; execSync("npm run build", { cwd: ROOT, stdio: "inherit", env }); }
  const out = join(ROOT, "out"); if (!existsSync(join(out, "index.html"))) throw new Error("No se generó /out/index.html");
  const dest = join(ROOT, "paquetes", nombre), arm = join(ROOT, "paquetes", ".armado", nombre), web = join(arm, "public_html"), priv = join(arm, "gastaldi-private");
  rmSync(arm, { recursive: true, force: true }); mkdirSync(arm, { recursive: true }); mkdirSync(dest, { recursive: true });

  // ---- Sitio
  cpSync(out, web, { recursive: true });
  if (d.staging) {
    // Prueba: sin sitemap, X-Robots-Tag en todo, y marcador que fuerza los mails a mail_to_staging y muestra «Panel de prueba».
    rmSync(join(web, "sitemap.xml"), { force: true });
    writeFileSync(join(web, ".htaccess"), readFileSync(join(web, ".htaccess"), "utf8") + '\n# VERSIÓN DE PRUEBA (npm run paquetes:staging)\n<IfModule mod_headers.c>\n  Header always set X-Robots-Tag "noindex, nofollow"\n</IfModule>\n');
    writeFileSync(join(web, "api/_lib/staging.flag"), "staging\n");
  }
  for (const f of [".htaccess", "404.html", "index.html", ...(d.staging ? [] : ["sitemap.xml"]), "robots.txt", "fonts/archivo-latin-v1.woff2", "fonts/hanken-grotesk-latin-v1.woff2", "api/.htaccess", "api/contacto.php", "api/mayorista.php", "api/token.php", "api/_lib/mailer.php", "api/_lib/site.php", "api/_lib/.htaccess", "admin/index.php", "admin/.htaccess", "admin/assets/admin.css", "admin/assets/admin.js", "admin/assets/upload.js"])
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
  if (existsSync(join(priv, "data/web-path.txt"))) rmSync(join(priv, "data/web-path.txt"));   // lo anota el panel en el servidor

  // ---- Zips
  const need = (arr, f, z) => { if (!arr.some((x) => x === f || x === f + "/")) throw new Error(`${z}: falta ${f}`); };
  const zInst = join(dest, `gastaldi-${nombre}.zip`), zAct = join(dest, `gastaldi-${nombre}-actualizacion.zip`);
  if (!actualizacion) {
    for (const f of readdirSync(dest)) rmSync(join(dest, f), { recursive: true, force: true });   // nada viejo al lado del zip nuevo
    zip(zInst, arm, ["public_html", "gastaldi-private"]);
    writeFileSync(join(dest, "LEEME-SUBIR.txt"), leeme(d, nombre));
    writeFileSync(join(dest, "CLAVE-INSTALACION.txt"), `Clave de instalación del panel — ${nombre} (${d.dominio})\r\n\r\n    ${key}\r\n\r\nLa pide https://${d.dominio}/admin/ la primera vez. Sirve una sola vez. NO subas este archivo al servidor.\r\nEs la de gastaldi-${nombre}.zip de esta misma carpeta: cada vez que se corre npm run paquetes cambian las dos.\r\n`);
    const li = list(zInst), z = `gastaldi-${nombre}.zip`;
    if (li.some((x) => !/^(public_html|gastaldi-private)(\/|$)/.test(x))) throw new Error(`${z}: arriba de todo solo van public_html/ y gastaldi-private/`);
    for (const f of ["index.html", ".htaccess", "admin/index.php", "api/_lib/mailer.php"]) need(li, "public_html/" + f, z);
    for (const f of [".htaccess", "config.php", "app/main.php", "app/instalar.php", "app/cli/backup.php", "app/seed/site.json", "data/panel.sqlite", "data/instalar.json", "data/uploads", "data/backups"]) need(li, "gastaldi-private/" + f, z);
    if (li.some((x) => x.startsWith("public_html/") && /(^|\/)(gastaldi-private|config\.php$|panel\.sqlite|instalar\.json)|^public_html\/admin\/_inc/.test(x.slice(12)))) throw new Error(`${z}: public_html tiene algo privado`);
    if (d.staging !== li.includes("public_html/api/_lib/staging.flag")) throw new Error(`${z}: modo prueba ${d.staging ? "faltante" : "colado en producción"}`);
    if (li.some((x) => /panel\.sqlite-(wal|shm)$|CLAVE-INSTALACION|LEEME-SUBIR|web-path\.txt/.test(x))) throw new Error(`${z}: tiene algo que no va (-wal/-shm, la clave o el LEEME)`);
    if (!/'COMPLETAR: /.test(readFileSync(join(priv, "config.php"), "utf8"))) throw new Error("config.php sin los COMPLETAR");
    console.log(`✔ ${nombre}: paquetes/${nombre}/gastaldi-${nombre}.zip (${mb(statSync(zInst).size)}) + LEEME-SUBIR.txt + CLAVE-INSTALACION.txt — sitio ${mb(size(web))}`);
  } else {
    // Para ACTUALIZAR: el sitio y el código del panel, sin config.php ni data/ (ni el instalador: ya se usó).
    zip(zAct, arm, ["public_html", "gastaldi-private/app"], ["gastaldi-private/app/instalar.php"]);
    const la = list(zAct);
    if (la.some((x) => !/^(public_html|gastaldi-private\/app)(\/|$)/.test(x) && x !== "gastaldi-private/")) throw new Error("el zip de actualización lleva solo public_html/ y gastaldi-private/app/");
    need(la, "gastaldi-private/app/main.php", "actualización"); need(la, "public_html/index.html", "actualización");
    if (la.some((x) => /instalar\.php$|config\.php$|panel\.sqlite/.test(x))) throw new Error("el zip de actualización no lleva instalador, config.php ni la base");
    console.log(`✔ ${nombre}: paquetes/${nombre}/gastaldi-${nombre}-actualizacion.zip (${mb(statSync(zAct).size)}): extraerlo en domains/${d.dominio}/, encima (no pisa config.php ni data/)`);
  }
}
