#!/usr/bin/env node
/**
 * node scripts/clips.mjs
 * Materializa la selección (media-raw/SELECCION.json) a partir de los originales de media-raw/<carpeta>/ (solo lectura):
 *  - frames: cuadro más nítido (varianza del laplaciano) en ±0,6 s del segundo elegido → media-raw/fotos/<destino>/<nombre>.jpg + .alt.txt
 *  - fotos:  fotos DJI copiadas tal cual a media-raw/fotos/<destino>/ (npm run media les quita el EXIF/GPS)
 *  - hero / local: loops y montaje (con la corrección de color común) → media-raw/video/{hero,local}/*-{desktop,mobile}.mp4
 * Después: npm run media (AVIF/WebP, MP4/WebM con tope de peso, alt, manifiesto).
 *
 * Formato de SELECCION.json:
 *  frames: [{ dest, name, src, t, alt, crop?:[x,y,w,h] (fracciones 0-1), motivo }]
 *  fotos:  [{ dest, name, src, alt, motivo }]
 *  hero:   { desktop:{src,ss,dur,fade}, mobile:{src,ss,dur,fade,from,to} }   // from/to: posición horizontal (0-1) del recorte 9:16 al inicio y al final
 *  local:  { desktop:[{src,ss,t}], mobile:[{src,ss,t,x}] }                   // x: posición horizontal del recorte 9:16 (0-1)
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";
sharp.cache(false);

const RAW = join(resolve(fileURLToPath(import.meta.url), "../.."), "media-raw");
const sel = JSON.parse(readFileSync(join(RAW, "SELECCION.json"), "utf8"));
const only = process.argv[2]; // frames | fotos | hero | local
const run = (args) => execFileSync(ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
const GRADE = "eq=contrast=1.05:saturation=1.05";
const src = (s) => join(RAW, s);

async function sharpness(file) {
  const { data } = await sharp(readFileSync(file)).resize(960).greyscale().convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], scale: 1, offset: 128 }).raw().toBuffer({ resolveWithObject: true });
  let m = 0; for (const v of data) m += v; m /= data.length;
  let s = 0; for (const v of data) s += (v - m) ** 2;
  return s / data.length;
}

if (!only || only === "frames") {
  const tmp = join(RAW, "_tmp-frames"); mkdirSync(tmp, { recursive: true });
  for (const f of sel.frames ?? []) {
    const out = join(RAW, "fotos", f.dest); mkdirSync(out, { recursive: true });
    const target = join(out, f.name + ".jpg");
    if (existsSync(target)) continue;
    let best = null, n = 0;
    for (const dt of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]) {
      const t = Math.max(0, f.t + dt), p = join(tmp, `c${n++}.jpg`);
      try { run(["-y", "-loglevel", "error", "-ss", String(t), "-i", src(f.src), "-frames:v", "1", "-q:v", "2", p]); } catch (e) { console.warn("ffmpeg:", String(e.stderr ?? e.message).slice(0, 200)); continue; }
      const sc = await sharpness(p);
      if (!best || sc > best.sc) { best = { sc, p, t }; }
    }
    if (!best) { console.warn("sin cuadro:", f.name); continue; }
    let img = sharp(readFileSync(best.p));
    if (f.crop) { const m = await sharp(readFileSync(best.p)).metadata(); const [x, y, w, h] = f.crop; img = img.extract({ left: Math.round(x * m.width), top: Math.round(y * m.height), width: Math.round(w * m.width), height: Math.round(h * m.height) }); }
    await img.jpeg({ quality: 92 }).toFile(target);
    writeFileSync(join(out, f.name + ".alt.txt"), f.alt + "\n");
    console.log("frame", f.dest + "/" + f.name, "←", f.src, "@", best.t.toFixed(2) + "s", "nitidez", best.sc.toFixed(0));
  }
  rmSync(tmp, { recursive: true, force: true });
}

if (!only || only === "fotos") {
  for (const f of sel.fotos ?? []) {
    const out = join(RAW, "fotos", f.dest); mkdirSync(out, { recursive: true });
    copyFileSync(src(f.src), join(out, f.name + ".jpg"));
    writeFileSync(join(out, f.name + ".alt.txt"), f.alt + "\n");
    console.log("foto", f.dest + "/" + f.name, "←", f.src);
  }
}

/** Loop sin salto: render de dur+fade y crossfade de la cola sobre la cabeza (el loop cierra en el mismo cuadro donde empieza). */
function loopFilter(pre, dur, fade) {
  return `[0:v]${pre}split=3[a][b][c];[a]trim=0:${fade},setpts=PTS-STARTPTS[h];[b]trim=${fade}:${dur},setpts=PTS-STARTPTS[m];[c]trim=${dur}:${dur + fade},setpts=PTS-STARTPTS[t];[t][h]xfade=transition=fade:duration=${fade}:offset=0[bl];[bl][m]concat=n=2:v=1:a=0[out]`;
}
const enc = ["-map", "[out]", "-an", "-map_metadata", "-1", "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p"];

if ((!only || only === "hero") && sel.hero) {
  const out = join(RAW, "video", "hero"); mkdirSync(out, { recursive: true });
  const d = sel.hero.desktop;
  if (d) {
    // boomerang: adelante y atrás (loop perfecto sin fundido, ideal para travellings lentos); si no, crossfade cola→cabeza
    const fc = d.boomerang
      ? `[0:v]scale=1920:-2,${GRADE},fps=30,trim=0:${d.dur},setpts=PTS-STARTPTS,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0[out]`
      : loopFilter(`scale=1920:-2,${GRADE},fps=30,`, d.dur, d.fade);
    run(["-y", "-ss", String(d.ss), "-t", String(d.boomerang ? d.dur : d.dur + d.fade), "-i", src(d.src), "-filter_complex", fc, ...enc, join(out, "hero-desktop.mp4")]);
    console.log("hero desktop ←", d.src, d.boomerang ? "(boomerang)" : "");
  }
  const m = sel.hero.mobile;
  if (m) {
    const total = m.dur + m.fade;
    const x = `(iw-ih*9/16)*(${m.from}+(${m.to}-${m.from})*t/${total})`;
    const pre = m.vertical ? `scale=1080:-2,${GRADE},fps=30,` : `crop=floor(ih*9/16/2)*2:ih:x='${x}':y=0,scale=1080:-2,${GRADE},fps=30,`; // vertical: la toma ya es 9:16 (1080×1920)
    run(["-y", "-ss", String(m.ss), "-t", String(total), "-i", src(m.src), "-filter_complex", loopFilter(pre, m.dur, m.fade), ...enc, join(out, "hero-mobile.mp4")]);
    console.log("hero mobile ←", m.src);
  }
}

if ((!only || only === "local") && sel.local) {
  const out = join(RAW, "video", "local"); mkdirSync(out, { recursive: true });
  for (const o of ["desktop", "mobile"]) {
    const segs = sel.local[o]; if (!segs?.length) continue;
    const inputs = segs.flatMap((s) => ["-ss", String(s.ss), "-t", String(s.t), "-i", src(s.src)]);
    const parts = segs.map((s, i) => {
      const lift = s.g && s.g !== 1 ? `,eq=gamma=${s.g}` : ""; // levanta sombras en planos de galpón (más oscuros que el showroom)
      const crop = o === "mobile" ? `crop=floor(ih*9/16/2)*2:ih:x='(iw-ih*9/16)*${s.x ?? 0.5}':y=0,scale=1080:-2` : "scale=1920:-2";
      return `[${i}:v]${crop},${GRADE}${lift},fps=30,setsar=1,format=yuv420p[v${i}]`;
    });
    const fc = parts.join(";") + ";" + segs.map((_, i) => `[v${i}]`).join("") + `concat=n=${segs.length}:v=1:a=0[out]`;
    run(["-y", ...inputs, "-filter_complex", fc, ...enc, join(out, `local-${o}.mp4`)]);
    console.log("local", o, "←", segs.length, "planos");
  }
}
