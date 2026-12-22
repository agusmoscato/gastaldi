#!/usr/bin/env node
/** Genera public/api/_lib/site.php con los rubros permitidos (desde content/data/rubros.json, solo activos). Corre antes de cada build. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const data = JSON.parse(readFileSync(join(ROOT, "content/data/rubros.json"), "utf8"));
const rubros = data.filter((r) => r.activo !== false).sort((a, b) => a.orden - b.orden).map((r) => r.nombre);
if (rubros.length < 1) throw new Error("content/data/rubros.json no tiene rubros activos");
mkdirSync(join(ROOT, "public/api/_lib"), { recursive: true });
writeFileSync(join(ROOT, "public/api/_lib/site.php"), `<?php\n// GENERADO por scripts/gen-php-data.mjs desde content/data/rubros.json. No editar a mano.\nreturn ${"['rubros' => " + JSON.stringify(rubros, null, 1).replace(/^\[/, "[").replace(/"/g, "'") + "];"}\n`);
console.log(`✔ site.php: ${rubros.length} rubros`);
