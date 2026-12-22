#!/usr/bin/env node
/**
 * node scripts/panel-media.mjs --src <carpeta>
 * Optimiza las fotos subidas al panel que usa el catálogo (content/data/panel-media.json, lo escribe el export del panel)
 * y escribe content/media.panel.generated.json, que leen content/rubros.ts y content/productos.ts.
 *
 *  - <carpeta> tiene los originales tal como los guarda el panel: <id>.jpg|png|webp|avif|heic (en el deploy, los baja la Action).
 *  - CACHÉ: cada foto se procesa una sola vez. Si el sha256 coincide con el de la corrida anterior y las variantes están, se reusa.
 *    Un cambio de texto no reprocesa ninguna foto.
 *  - HEIC: se intenta con sharp; si esta compilación no lo decodifica, con `heif-convert` (paquete libheif-examples) si está instalado.
 *  - Mismas variantes y la misma corrección de color suave que scripts/media.mjs (640/1280/1920, AVIF + WebP, sin metadatos).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const LIST = join(ROOT, "content/data/panel-media.json");
const MANIFEST = join(ROOT, "content/media.panel.generated.json");
const OUT = join(ROOT, "public/media/p");
const WIDTHS = [640, 1280, 1920];
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const SRC = arg("--src") ?? process.env.PANEL_MEDIA_SRC;

const list = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : [];
const prev = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const next = {}; const warnings = []; let made = 0, reused = 0;
mkdirSync(OUT, { recursive: true });

async function shadowLift(input) {
  const st = await sharp(input).rotate().resize(256).stats();
  const mean = st.channels.slice(0, 3).reduce((a, c) => a + c.mean, 0) / 3;
  return mean >= 108 ? 1 : Math.min(1.7, Math.log(mean / 255) / Math.log(108 / 255));
}
function heicToJpeg(file) {
  const tmp = mkdtempSync(join(tmpdir(), "gastaldi-heic-")); const out = join(tmp, "x.jpg");
  try { execFileSync("heif-convert", ["-q", "92", file, out], { stdio: "ignore" }); return readFileSync(out); }
  catch { return null; } finally { rmSync(tmp, { recursive: true, force: true }); }
}
async function load(file, ext) {
  const buf = readFileSync(file);
  if (ext !== "heic") return buf;
  try { await sharp(buf).metadata().then((m) => { if (!m.width) throw new Error(); }); await sharp(buf).resize(8).toBuffer(); return buf; }
  catch { return heicToJpeg(file); }
}
async function process1(m) {
  const file = join(SRC, `${m.id}.${m.ext}`);
  const input = await load(file, m.ext);
  if (!input) throw new Error(`no se pudo convertir el HEIC ${m.id} (instalá libheif-examples)`);
  const lift = await shadowLift(input);
  const meta = await sharp(input).rotate().toBuffer({ resolveWithObject: true }).then((r) => r.info);
  const widths = [...new Set([...WIDTHS.filter((w) => w < meta.width), Math.min(meta.width, WIDTHS[WIDTHS.length - 1])])].sort((a, b) => a - b);
  for (const w of widths) {
    const base = sharp(input).rotate().resize({ width: w, withoutEnlargement: true }).linear(1.05, -5).modulate({ saturation: 1.05 }).gamma(1, lift);   // sin metadatos
    const [avif, webp] = await Promise.all([base.clone().avif({ quality: 50, effort: 5 }).toBuffer(), base.clone().webp({ quality: 74, effort: 5 }).toBuffer()]);
    writeFileSync(join(OUT, `${m.id}-${w}.avif`), avif); writeFileSync(join(OUT, `${m.id}-${w}.webp`), webp);
  }
  const top = widths[widths.length - 1];
  return { base: `/media/p/${m.id}`, w: top, h: Math.round((top * meta.height) / meta.width), widths, sha256: m.sha256 };
}
const complete = (e) => e && e.widths.every((w) => existsSync(join(OUT, `${e.base.split("/").pop()}-${w}.avif`)) && existsSync(join(OUT, `${e.base.split("/").pop()}-${w}.webp`)));

for (const m of list) {
  if (!/^[a-f0-9]{24}$/.test(m.id) || !/^(jpg|png|webp|avif|heic)$/.test(m.ext)) { warnings.push(`entrada inválida: ${JSON.stringify(m)}`); continue; }
  const old = prev[m.id];
  if (old && old.sha256 === m.sha256 && complete(old)) { next[m.id] = old; reused++; continue; }
  if (!SRC || !existsSync(join(SRC, `${m.id}.${m.ext}`))) { warnings.push(`falta el original de ${m.id}: se usa la foto anterior del rubro/producto`); continue; }
  try { next[m.id] = await process1(m); made++; } catch (e) { warnings.push(e.message); }
}
// Variantes que ya no usa nadie
const keep = new Set(Object.keys(next));
for (const f of readdirSync(OUT)) { const id = f.split("-")[0]; if (!keep.has(id)) rmSync(join(OUT, f), { force: true }); }
writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + "\n");
console.log(`✔ fotos del panel: ${made} procesadas, ${reused} reusadas de la caché, ${Object.keys(next).length} en uso`);
for (const w of warnings) console.warn("⚠ " + w);
