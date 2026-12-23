#!/usr/bin/env node
/**
 * Publicar a mano (mientras la Action «Publicar» está apagada). Ver README → «Publicar a mano».
 *
 *   npm run aplicar-paquete -- ~/Descargas/gastaldi-20270105-101500.zip
 *
 * Toma el paquete que Moscode baja del panel (Inicio → Publicación manual), copia el contenido a content/data
 * y procesa las fotos y videos nuevos (scripts/panel-media.mjs, con caché). Después: npm run paquetes:produccion
 * (o :staging) y subir public_html*.zip.
 */
import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const file = process.argv[2];
if (!file || !existsSync(file)) { console.error("Uso: npm run aplicar-paquete -- <paquete.zip bajado del panel>"); process.exit(1); }
const dir = mkdtempSync(join(tmpdir(), "gastaldi-paquete-"));
try {
  if (process.platform === "win32") execFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-x", "-f", resolve(file), "-C", dir]);
  else execSync(`unzip -q -o "${resolve(file)}" -d "${dir}"`);
  const info = JSON.parse(readFileSync(join(dir, "paquete.json"), "utf8"));
  const data = join(dir, "content/data");
  const jsons = readdirSync(data).filter((f) => /^[a-z-]+\.json$/.test(f));
  if (!jsons.includes("site.json")) throw new Error("El zip no parece un paquete del panel (falta content/data/site.json)");
  // Solo se escriben los archivos cuyo contenido cambió, con el formato que ya tenían (sangría y fin de línea): el diff muestra solo lo editado.
  const changed = [];
  for (const f of jsons) {
    const dst = join(ROOT, "content/data", f), nuevo = JSON.parse(readFileSync(join(data, f), "utf8"));
    const viejoTxt = existsSync(dst) ? readFileSync(dst, "utf8") : null;
    if (viejoTxt !== null && isDeepStrictEqual(JSON.parse(viejoTxt), nuevo)) continue;
    const indent = viejoTxt?.match(/^[[{]\r?\n( +)/)?.[1].length ?? 2, eol = viejoTxt?.includes("\r\n") ? "\r\n" : "\n";
    writeFileSync(dst, JSON.stringify(nuevo, null, indent).replace(/\n/g, eol) + eol);
    changed.push(f);
  }
  console.log(`✔ paquete del ${info.generado}${info.prueba ? " (panel de PRUEBA)" : ""}: ${changed.length ? "cambian " + changed.join(", ") : "sin cambios de contenido"}`);
  if (info.pendientes?.length) console.log("  Secciones que se publican: " + info.pendientes.join(" · "));
  if (info.faltan?.length) console.log(`  ⚠ ${info.faltan.length} originales no estaban en el panel: esas fotos quedan como están`);
  const orig = join(dir, "originales"); mkdirSync(orig, { recursive: true }); mkdirSync(join(ROOT, "tests/.tmp"), { recursive: true });
  if (!info.con_medios) console.log("  Paquete «solo textos»: se usan las fotos ya procesadas en public/media/p (si falta alguna, bajá el paquete completo)");
  execFileSync(process.execPath, [join(ROOT, "scripts/panel-media.mjs"), "--src", orig, "--report", join(ROOT, "tests/.tmp/reporte-publicacion.json")], { cwd: ROOT, stdio: "inherit" });
  console.log("\nAhora: npm run paquetes:" + (info.prueba ? "staging" : "produccion") + " y subí public_html" + (info.prueba ? "-staging" : "") + ".zip (INSTALAR.md → «Actualizar»). Después, en el panel: «Ya lo publiqué».");
} finally { rmSync(dir, { recursive: true, force: true }); }
