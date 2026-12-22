#!/usr/bin/env node
/**
 * npm run build:hostinger
 * Genera el sitio estático y lo deja en /public_html (+ public_html.zip) listo para subir a Hostinger.
 */
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const run = (c) => execSync(c, { cwd: ROOT, stdio: "inherit" });

const STAGING = process.argv.includes("--staging");   // npm run build:staging → public_html-staging(.zip), con STAGING=1 solo para este build
const NAME = STAGING ? "public_html-staging" : "public_html";
{ const env = { ...process.env }; if (STAGING) env.STAGING = "1"; else delete env.STAGING; execSync("npm run build", { cwd: ROOT, stdio: "inherit", env }); }
const out = join(ROOT, "out"), dest = join(ROOT, NAME);
if (!existsSync(join(out, "index.html"))) throw new Error("No se generó /out/index.html");
rmSync(dest, { recursive: true, force: true });
cpSync(out, dest, { recursive: true });
if (STAGING) {
  // Prueba: sin sitemap, X-Robots-Tag en todo, y marcador que fuerza los mails a mail_to_staging.
  rmSync(join(dest, "sitemap.xml"), { force: true });
  writeFileSync(join(dest, ".htaccess"), readFileSync(join(dest, ".htaccess"), "utf8") + '\n# VERSIÓN DE PRUEBA (build:staging)\n<IfModule mod_headers.c>\n  Header always set X-Robots-Tag "noindex, nofollow"\n</IfModule>\n');
  writeFileSync(join(dest, "api/_lib/staging.flag"), "staging\n");
}
for (const f of [".htaccess", "404.html", "index.html", ...(STAGING ? [] : ["sitemap.xml"]), "robots.txt", "api/.htaccess", "api/contacto.php", "api/mayorista.php", "api/token.php", "api/_lib/mailer.php", "api/_lib/site.php", "api/_lib/.htaccess", "admin/index.php", "admin/.htaccess", "admin/assets/admin.css", "admin/assets/admin.js", "admin/assets/upload.js"]) {
  if (!existsSync(join(dest, f))) throw new Error(`Falta ${f} en public_html`);
}
// Config privada: va FUERA de public_html. Se crea una sola vez, con una clave HMAC aleatoria. No se pisa si ya existe.
const priv = join(ROOT, STAGING ? "gastaldi-private-staging" : "gastaldi-private"), cfg = join(priv, "config.php");
if (!existsSync(cfg)) {
  mkdirSync(priv, { recursive: true });
  writeFileSync(cfg, readFileSync(join(dest, "api/_lib/config.sample.php"), "utf8").replace("CAMBIAR-POR-UNA-CLAVE-ALEATORIA-DE-64-CARACTERES", randomBytes(32).toString("hex")));
  writeFileSync(join(priv, ".htaccess"), "Require all denied\n");
  console.log("✔ gastaldi-private/config.php creado (revisá mail_to / mail_from y subilo FUERA de public_html)");
}
// Código del panel: va a la carpeta privada (gastaldi-private/app), NUNCA a public_html. Se pisa en cada build; config.php y data/ no se tocan.
if (existsSync(join(dest, "admin/_inc"))) throw new Error("La lógica del panel no puede estar en public_html");
rmSync(join(priv, "app"), { recursive: true, force: true });
cpSync(join(ROOT, "panel-app"), join(priv, "app"), { recursive: true });
cpSync(join(ROOT, "content/data"), join(priv, "app/seed"), { recursive: true });   // valores iniciales del panel (se importan la primera vez)
cpSync(join(ROOT, "content/media.generated.json"), join(priv, "app/seed/media.generated.json"));   // fotos que ya publica la web (el panel las muestra como "foto actual")
writeFileSync(join(priv, ".htaccess"), "Require all denied\n");
rmSync(join(ROOT, NAME + ".zip"), { force: true });
// bsdtar (incluido en Windows 10+) escribe rutas con "/" y respeta archivos ocultos; Compress-Archive de PowerShell 5 usa "\\" y rompe la extracción en Linux.
const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "zip";   // bsdtar de Windows (no el tar de Git)
run(process.platform === "win32" ? `"${tar}" -a -c -f "${join(ROOT, NAME + ".zip")}" -C "${dest}" .` : `cd "${dest}" && zip -qr "${join(ROOT, NAME + ".zip")}" .`);

const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
console.log(`\n✔ ${NAME} listo (${(size(dest) / 1024 / 1024).toFixed(1)} MB) y ${NAME}.zip`);
