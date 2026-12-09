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

run("npm run build");
const out = join(ROOT, "out"), dest = join(ROOT, "public_html");
if (!existsSync(join(out, "index.html"))) throw new Error("No se generó /out/index.html");
rmSync(dest, { recursive: true, force: true });
cpSync(out, dest, { recursive: true });
for (const f of [".htaccess", "404.html", "index.html", "sitemap.xml", "robots.txt", "api/.htaccess", "api/contacto.php", "api/mayorista.php", "api/token.php", "api/_lib/mailer.php", "api/_lib/site.php", "api/_lib/.htaccess"]) {
  if (!existsSync(join(dest, f))) throw new Error(`Falta ${f} en public_html`);
}
// Config privada: va FUERA de public_html. Se crea una sola vez, con una clave HMAC aleatoria. No se pisa si ya existe.
const priv = join(ROOT, "gastaldi-private"), cfg = join(priv, "config.php");
if (!existsSync(cfg)) {
  mkdirSync(priv, { recursive: true });
  writeFileSync(cfg, readFileSync(join(dest, "api/_lib/config.sample.php"), "utf8").replace("CAMBIAR-POR-UNA-CLAVE-ALEATORIA-DE-64-CARACTERES", randomBytes(32).toString("hex")));
  writeFileSync(join(priv, ".htaccess"), "Require all denied\n");
  console.log("✔ gastaldi-private/config.php creado (revisá mail_to / mail_from y subilo FUERA de public_html)");
}
rmSync(join(ROOT, "public_html.zip"), { force: true });
// bsdtar (incluido en Windows 10+) escribe rutas con "/" y respeta archivos ocultos; Compress-Archive de PowerShell 5 usa "\\" y rompe la extracción en Linux.
const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "zip";   // bsdtar de Windows (no el tar de Git)
run(process.platform === "win32" ? `"${tar}" -a -c -f "${join(ROOT, "public_html.zip")}" -C "${dest}" .` : `cd "${dest}" && zip -qr "${join(ROOT, "public_html.zip")}" .`);

const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
console.log(`\n✔ public_html listo (${(size(dest) / 1024 / 1024).toFixed(1)} MB) y public_html.zip`);
