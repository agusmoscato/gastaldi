#!/usr/bin/env node
/** Genera public/api/_lib/site.php con los rubros permitidos (desde content/data/rubros.json, solo activos). Corre antes de cada build. */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const data = JSON.parse(readFileSync(join(ROOT, "content/data/rubros.json"), "utf8"));
const rubros = data.filter((r) => r.activo !== false).sort((a, b) => a.orden - b.orden).map((r) => r.nombre);
if (rubros.length < 1) throw new Error("content/data/rubros.json no tiene rubros activos");
mkdirSync(join(ROOT, "public/api/_lib"), { recursive: true });
const may = existsSync(join(ROOT, "content/data/mayoristas.json")) ? JSON.parse(readFileSync(join(ROOT, "content/data/mayoristas.json"), "utf8")).formulario ?? {} : {};
const rubrosMay = mayoristasRubros(data, may);
/** Opciones del formulario de Mayoristas: los rubros elegidos en el panel (null = todos los activos) + las opciones extra. */
function mayoristasRubros(all, f) {
  const act = all.filter((r) => r.activo !== false).sort((a, b) => a.orden - b.orden);
  const pick = Array.isArray(f.rubros) ? act.filter((r) => f.rubros.includes(r.id)) : act;
  return [...new Set([...pick.map((r) => r.nombre), ...(Array.isArray(f.extra) ? f.extra.map((e) => String(e.v ?? e).trim()).filter(Boolean) : [])])];
}
if (rubrosMay.length < 1) throw new Error("el formulario de Mayoristas se quedó sin rubros (content/data/mayoristas.json)");
const php = (arr) => "[" + arr.map((x) => "'" + x.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'").join(", ") + "]";
writeFileSync(join(ROOT, "public/api/_lib/site.php"), `<?php\n// GENERADO por scripts/gen-php-data.mjs desde content/data/rubros.json y mayoristas.json. No editar a mano.\nreturn ['rubros' => ${php(rubros)}, 'rubrosMayoristas' => ${php(rubrosMay)}];\n`);
console.log(`✔ site.php: ${rubros.length} rubros · ${rubrosMay.length} en el formulario de Mayoristas`);
// Fotos subidas al panel: las genera scripts/panel-media.mjs al publicar. Sin ellas, el build usa las fotos de npm run media.
const PANEL_MANIFEST = join(ROOT, "content/media.panel.generated.json");
if (!existsSync(PANEL_MANIFEST)) writeFileSync(PANEL_MANIFEST, "{}\n");
