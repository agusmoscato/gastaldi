#!/usr/bin/env node
/** Genera public/api/_lib/site.php con los rubros permitidos (desde content/rubros.ts). Corre antes de cada build. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const src = readFileSync(join(ROOT, "content/rubros.ts"), "utf8");
const rubros = [...src.matchAll(/nombre:\s*"([^"]+)"/g)].map((m) => m[1]);
if (rubros.length < 10) throw new Error("No se pudieron leer los rubros de content/rubros.ts");
mkdirSync(join(ROOT, "public/api/_lib"), { recursive: true });
writeFileSync(join(ROOT, "public/api/_lib/site.php"), `<?php\n// GENERADO por scripts/gen-php-data.mjs desde content/rubros.ts. No editar a mano.\nreturn ${"['rubros' => " + JSON.stringify(rubros, null, 1).replace(/^\[/, "[").replace(/"/g, "'") + "];"}\n`);
console.log(`✔ site.php: ${rubros.length} rubros`);
