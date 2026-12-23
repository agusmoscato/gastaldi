#!/usr/bin/env node
/**
 * npm run lighthouse  [-- /ruta/ /otra/]
 * Lighthouse en modo celular (perfil por defecto: Moto G, 4G lenta, CPU x4) sobre el build estático de /out,
 * servido con php -S igual que en el hosting. Por defecto: Inicio y Productos. Reportes en tests/.tmp/lighthouse/.
 * Requiere haber corrido `npm run build`.
 * LH_RUNS=5 corre cada página 5 veces y muestra la mediana (por puntaje de rendimiento) más el rango: con php -S, que atiende
 * de a un pedido, una sola corrida puede variar mucho según en qué orden lleguen los archivos.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const PORT = 3295, BASE = `http://127.0.0.1:${PORT}`;
const paths = process.argv.slice(2).length ? process.argv.slice(2) : ["/", "/productos/"];
const OUT = join(ROOT, "tests/.tmp/lighthouse"); mkdirSync(OUT, { recursive: true });
if (!existsSync(join(ROOT, "out/index.html"))) { console.error("Falta el build: corré npm run build"); process.exit(1); }

const srv = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", join(ROOT, "out"), join(ROOT, "tests/router.php")], { env: { ...process.env, GASTALDI_CONFIG: join(ROOT, "tests/config.test.php") }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const RUNS = Math.max(1, Number(process.env.LH_RUNS) || 1);
const rows = []; let worst = 100;
try {
  for (const p of paths) {
    const runs = [];
    // Un Chrome nuevo por corrida: carga en frío, como PageSpeed o una visita nueva (reusar el navegador deja estado de la corrida anterior).
    for (let i = 0; i < RUNS; i++) {
      const chrome = await chromeLauncher.launch({ chromeFlags: ["--headless=new", "--no-sandbox"] });
      try { runs.push(await lighthouse(BASE + p, { port: chrome.port, output: ["html", "json"], logLevel: "error", onlyCategories: ["performance", "accessibility", "best-practices", "seo"] })); } finally { await chrome.kill(); }
    }
    const perf = (x) => x.lhr.categories.performance.score;
    runs.sort((x, y) => perf(x) - perf(y));
    const r = runs[Math.floor((runs.length - 1) / 2)], rango = RUNS > 1 ? `${Math.round(perf(runs[0]) * 100)}–${Math.round(perf(runs.at(-1)) * 100)}` : undefined;
    const lhr = r.lhr; const name = p === "/" ? "inicio" : p.replace(/\//g, "") || "pagina";
    writeFileSync(join(OUT, `${name}.html`), r.report[0]); writeFileSync(join(OUT, `${name}.json`), r.report[1]);
    const s = Object.fromEntries(Object.entries(lhr.categories).map(([k, c]) => [k, Math.round(c.score * 100)]));
    const a = lhr.audits;
    rows.push({ página: p, performance: s.performance, ...(rango ? { rango } : {}), accesibilidad: s.accessibility, "buenas prácticas": s["best-practices"], seo: s.seo,
      LCP: a["largest-contentful-paint"].displayValue, CLS: a["cumulative-layout-shift"].displayValue, TBT: a["total-blocking-time"].displayValue, FCP: a["first-contentful-paint"].displayValue });
    worst = Math.min(worst, ...Object.values(s));
    for (const [k, c] of Object.entries(lhr.categories)) if (c.score < 1) {
      const fails = c.auditRefs.filter((ref) => ref.weight > 0 && a[ref.id].score !== null && a[ref.id].score < 0.9).map((ref) => `${ref.id} (${a[ref.id].displayValue ?? Math.round(a[ref.id].score * 100)})`);
      if (fails.length) console.log(`  ${p} · ${k}: ${fails.join(", ")}`);
    }
  }
} finally { srv.kill(); }
console.table(rows);
console.log(`Reportes: ${OUT}`);
process.exit(0);
