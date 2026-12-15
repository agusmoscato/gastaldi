#!/usr/bin/env node
/**
 * node scripts/media-survey.mjs [carpeta ...]
 * Relevamiento del material crudo en media-raw/<carpeta>/ (solo lectura sobre los originales):
 *  - media-raw/_inventario.csv: archivo, carpeta, duración, resolución, orientación real (con rotación iPhone), fps, peso
 *  - media-raw/_contactos/<carpeta>/<archivo>.jpg: hoja de contactos (un cuadro cada ~3 s, con el segundo marcado)
 * Es incremental: no rehace las hojas que ya existen.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import sharp from "sharp";

const RAW = join(resolve(fileURLToPath(import.meta.url), "../.."), "media-raw");
const SKIP = new Set(["fotos", "video", "logo", "_contactos"]);
const dirs = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(RAW).filter((d) => !SKIP.has(d) && !d.startsWith("_") && statSync(join(RAW, d)).isDirectory());
const VID = /\.(mp4|mov|m4v)$/i, IMG = /\.(jpe?g|png)$/i;
const run = (bin, args) => execFileSync(bin, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });

const csvPath = join(RAW, "_inventario.csv");
const rows = new Map();
if (existsSync(csvPath)) for (const l of readFileSync(csvPath, "utf8").split("\n").slice(1)) if (l) rows.set(l.split(",")[1] + "/" + l.split(",")[0], l);

for (const dir of dirs) {
  const base = join(RAW, dir);
  if (!existsSync(base)) continue;
  const out = join(RAW, "_contactos", dir); mkdirSync(out, { recursive: true });
  for (const f of readdirSync(base).sort()) {
    const p = join(base, f);
    if (Date.now() - statSync(p).mtimeMs < 30000) continue; // se está descargando
    const key = `${dir}/${f}`;
    const sheet = join(out, basename(f, extname(f)) + ".jpg");
    try {
      if (IMG.test(f)) {
        if (!existsSync(sheet)) await sharp(p).rotate().resize(480).jpeg({ quality: 70 }).toFile(sheet);
        const m = await sharp(p).metadata();
        const sw = (m.orientation ?? 1) >= 5; const w = sw ? m.height : m.width, h = sw ? m.width : m.height;
        rows.set(key, [f, dir, "", `${w}x${h}`, w >= h ? "horizontal" : "vertical", "", (statSync(p).size / 1048576).toFixed(1) + "MB"].join(","));
      } else if (VID.test(f)) {
        const j = JSON.parse(run(ffprobe.path, ["-v", "error", "-select_streams", "v:0", "-show_streams", "-show_format", "-of", "json", p]).toString());
        const s = j.streams[0];
        const rot = Math.abs(Number(s.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? s.tags?.rotate ?? 0));
        const swap = rot === 90 || rot === 270; const w = swap ? s.height : s.width, h = swap ? s.width : s.height;
        const [a, b] = s.avg_frame_rate.split("/").map(Number); const dur = Number(j.format.duration);
        rows.set(key, [f, dir, dur.toFixed(1), `${w}x${h}`, w >= h ? "horizontal" : "vertical", (a / (b || 1)).toFixed(0), (statSync(p).size / 1048576).toFixed(1) + "MB"].join(","));
        if (!existsSync(sheet)) {
          const step = Math.max(2, Math.ceil(dur / 24)); const n = Math.ceil(dur / step); const cols = Math.min(6, n);
          const tmp = sheet + ".png";
          // -skip_frame nokey: decodifica solo keyframes (rápido en 4K); drawtext no está siempre, el segundo se infiere por posición
          run(ffmpeg, ["-y", "-skip_frame", "nokey", "-i", p, "-vf", `fps=1/${step},scale=${h > w ? 180 : 320}:-2,tile=${cols}x${Math.ceil(n / cols)}`, "-frames:v", "1", tmp]);
          await sharp(tmp).jpeg({ quality: 70 }).toFile(sheet); (await import("node:fs")).rmSync(tmp);
          writeFileSync(sheet.replace(/\.jpg$/, ".txt"), `cada ${step}s, ${cols} columnas, izq→der, arriba→abajo (cuadro i = segundo ${step}*i)\n`);
        }
      }
      console.log("ok", key);
    } catch (e) { console.warn("fallo", key, String(e.message).split("\n")[0]); }
  }
}
writeFileSync(csvPath, "archivo,carpeta,duracion_s,resolucion,orientacion,fps,peso\n" + [...rows.values()].sort().join("\n") + "\n");
console.log("inventario:", rows.size, "archivos");
