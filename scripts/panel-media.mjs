#!/usr/bin/env node
/**
 * node scripts/panel-media.mjs --src <carpeta>
 * Optimiza las fotos subidas al panel que usa el catálogo (content/data/panel-media.json, lo escribe el export del panel)
 * y escribe content/media.panel.generated.json, que leen content/rubros.ts y content/productos.ts.
 *
 *  - <carpeta> tiene los originales tal como los guarda el panel: <id>.jpg|png|webp|avif|heic (en el deploy, los baja la Action).
 *  - CACHÉ: cada foto se procesa una sola vez. Si el sha256 coincide con el de la corrida anterior y las variantes están, se reusa.
 *    Un cambio de texto no reprocesa ninguna foto.
 *  - HEIC: se intenta con sharp; el sharp precompilado NO decodifica HEVC, así que el camino real es `heif-convert`
 *    (paquetes libheif-examples + libheif-plugin-libde265; la Action los instala).
 *  - Una foto que no se puede convertir NO corta la publicación: queda fuera (el sitio usa la foto anterior) y va al
 *    reporte (--report archivo.json → { ok: [ids], failed: [{ id, error }] }), que el panel usa para marcarla con error.
 *  - VIDEOS (entradas kind:"video"): cada uso pide sus versiones en `renders` ({ key, uso: hero|local, variante: desktop|mobile, poster }).
 *    Si el cliente subió un solo archivo, escritorio (16:9, 1920) y celular (9:16, 1080) salen de ese mismo archivo: la franja se recorta
 *    en el punto de foco horizontal que eligió en el panel (`foco`, 0–100; por defecto al centro).
 *    Mismos topes que scripts/media.mjs: portada < 3 MB / 12 s, «El local por dentro» < 5 MB / 20 s (MP4 H.264 + WebM VP9, sin audio).
 *    El póster es el cuadro que eligió el cliente (segundos). Cambiar solo el póster regenera solo el póster, no el video.
 *    Un video que no se puede procesar tampoco corta la publicación (va al reporte, el sitio sigue con el anterior).
 * Opciones para pruebas: --list, --manifest, --out (por defecto los del repo).
 *  - Mismas variantes y la misma corrección de color suave que scripts/media.mjs (640/1280/1920, AVIF + WebP, sin metadatos).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";
import ffprobe from "ffprobe-static";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const LIST = arg("--list") ?? join(ROOT, "content/data/panel-media.json");
const MANIFEST = arg("--manifest") ?? join(ROOT, "content/media.panel.generated.json");
const OUT = arg("--out") ?? join(ROOT, "public/media/p");
const REPORT = arg("--report");
const WIDTHS = [640, 1280, 1920];
const SRC = arg("--src") ?? process.env.PANEL_MEDIA_SRC;

const list = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : [];
const prevRaw = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const prev = prevRaw.images ? prevRaw : { images: {}, videos: {} };   // el formato viejo (plano) se descarta: se regenera
const next = { images: {}, videos: {} }; const warnings = []; const failed = []; let made = 0, reused = 0, vMade = 0, vReused = 0;
const VOUT = join(OUT, "v");
mkdirSync(VOUT, { recursive: true });

async function shadowLift(input) {
  const st = await sharp(input).rotate().resize(256).stats();
  const mean = st.channels.slice(0, 3).reduce((a, c) => a + c.mean, 0) / 3;
  return mean >= 108 ? 1 : Math.min(1.7, Math.log(mean / 255) / Math.log(108 / 255));
}
/** heif-convert aplica la rotación del HEIC y deja la orientación EXIF en 1; igual, sharp descarta todos los metadatos al guardar. */
function heicToJpeg(file) {
  const tmp = mkdtempSync(join(tmpdir(), "gastaldi-heic-")); const out = join(tmp, "x.jpg");
  try { execFileSync(HEIF[0], [...HEIF.slice(1), "-q", "92", file, out], { stdio: ["ignore", "ignore", "pipe"] }); return readFileSync(out); }
  catch (e) { lastHeicError = e.code === "ENOENT" ? "heif-convert no está instalado" : String(e.stderr || e.message).trim().split("\n").pop(); return null; }
  finally { rmSync(tmp, { recursive: true, force: true }); }
}
let lastHeicError = "";
/** Conversor de HEIC: `heif-convert` (libheif). HEIF_CONVERT='["programa","arg"]' lo reemplaza (solo para pruebas sin libheif). */
const HEIF = process.env.HEIF_CONVERT ? JSON.parse(process.env.HEIF_CONVERT) : ["heif-convert"];
async function load(file, ext) {
  const buf = readFileSync(file);
  if (ext !== "heic") return buf;
  try { await sharp(buf).metadata().then((m) => { if (!m.width) throw new Error(); }); await sharp(buf).resize(8).toBuffer(); return buf; }
  catch { return heicToJpeg(file); }
}
async function process1(m) {
  const file = join(SRC, `${m.id}.${m.ext}`);
  const input = await load(file, m.ext);
  if (!input) throw new Error(`no se pudo convertir la foto HEIC (${lastHeicError || "formato no soportado"})`);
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
/** Recorte exacto w×h tipo «cover», con el punto de foco (x, y en %) como object-position. */
async function makeCrop(m, w, h, x, y, dest) {
  if (!SRC || !existsSync(join(SRC, `${m.id}.${m.ext}`))) throw new Error("falta el original");
  const input = await load(join(SRC, `${m.id}.${m.ext}`), m.ext);
  if (!input) throw new Error("no se pudo leer la foto");
  const { data, info } = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const k = Math.max(w / info.width, h / info.height), rw = Math.max(w, Math.round(info.width * k)), rh = Math.max(h, Math.round(info.height * k));
  await sharp(data).resize(rw, rh).extract({ left: Math.round((rw - w) * x / 100), top: Math.round((rh - h) * y / 100), width: w, height: h })
    .linear(1.05, -5).modulate({ saturation: 1.05 }).jpeg({ quality: 84, mozjpeg: true }).toFile(dest);   // sin metadatos
}
const complete = (e) => e && e.widths.every((w) => existsSync(join(OUT, `${e.base.split("/").pop()}-${w}.avif`)) && existsSync(join(OUT, `${e.base.split("/").pop()}-${w}.webp`)));

/* ---------------------------------- VIDEO ---------------------------------- */
const LIMITS = { hero: { bytes: 3 * 1024 * 1024, secs: 12 }, local: { bytes: 5 * 1024 * 1024, secs: 20 } };   // igual que scripts/media.mjs
const TARGET = { desktop: { w: 1920, aspect: "16/9" }, mobile: { w: 1080, aspect: "9/16" } };
const run = (bin, args) => execFileSync(bin, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
function probe(file) {
  const j = JSON.parse(run(ffprobe.path, ["-v", "error", "-select_streams", "v:0", "-show_streams", "-show_format", "-of", "json", file]).toString());
  const st = j.streams?.[0];
  if (!st) throw new Error("el archivo no tiene video");
  const rot = Math.abs(Number(st.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? st.tags?.rotate ?? 0));
  const swap = rot === 90 || rot === 270;
  return { w: swap ? st.height : st.width, h: swap ? st.width : st.height, dur: Number(j.format.duration) || 0 };
}
/** Recorte al centro a la proporción de destino (16:9 escritorio, 9:16 celular) y ancho máximo, con medidas pares. */
/** foco (0–100, solo horizontal): dónde va la franja recortada. 0 = borde izquierdo, 50 = centro (por defecto), 100 = borde derecho. */
const focoOf = (r) => (Number.isFinite(+r.foco) && r.foco !== null ? Math.max(0, Math.min(100, +r.foco)) : 50);
const vfOf = (variante, foco = 50) => { const t = TARGET[variante]; return `crop='min(iw,ih*${t.aspect})':'min(ih,iw/(${t.aspect}))':'(iw-ow)*${foco / 100}':'(ih-oh)/2',scale='trunc(min(${t.w},iw)/2)*2':-2,format=yuv420p`; };
const posterAt = (r, dur, max) => Math.max(0, Math.min(Number.isFinite(+r.poster) ? +r.poster : (dur > 2 ? 1 : 0), Math.min(dur, max) - 0.05));
const vfile = (name) => join(VOUT, name), vpub = (name) => `/media/p/v/${name}`;
async function encodeRender(file, r, info) {
  const { bytes: MAX, secs } = LIMITS[r.uso];
  const common = ["-y", "-i", file, "-t", String(secs), "-an", "-sn", "-dn", "-map_metadata", "-1", "-vf", vfOf(r.variante, focoOf(r))];
  const mp4 = vfile(`${r.key}.mp4`), webm = vfile(`${r.key}.webm`);
  let crf = 28;
  for (; crf <= 40; crf += 3) { run(ffmpegPath, [...common, "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf), "-movflags", "+faststart", mp4]); if (statSync(mp4).size <= MAX) break; }
  if (statSync(mp4).size > MAX) { rmSync(mp4, { force: true }); throw new Error(`el video pesa demasiado aun comprimido al máximo (más de ${MAX / 1048576} MB): probá con uno más corto o con menos movimiento`); }
  let ok = false;
  for (const kbps of r.uso === "local" ? [1900, 1400, 1000, 750] : [1800, 1300, 950, 700]) {
    run(ffmpegPath, [...common, "-c:v", "libvpx-vp9", "-crf", "36", "-b:v", `${kbps}k`, "-maxrate", `${kbps}k`, "-bufsize", `${kbps * 2}k`, "-row-mt", "1", "-deadline", "good", "-cpu-used", "5", webm]);
    if (statSync(webm).size <= MAX) { ok = true; break; }
  }
  if (!ok) rmSync(webm, { force: true });   // sin WebM el sitio usa el MP4
  const p = await sharp(await probePng(mp4, 0)).metadata();
  return { mp4: vpub(`${r.key}.mp4`), ...(ok ? { webm: vpub(`${r.key}.webm`) } : {}), w: p.width, h: p.height, bytes: statSync(mp4).size, secs: Math.min(info.dur, secs) };
}
function probePng(file, at) {
  const tmp = mkdtempSync(join(tmpdir(), "gastaldi-poster-")); const png = join(tmp, "p.png");
  try { run(ffmpegPath, ["-y", "-ss", String(at), "-i", file, "-frames:v", "1", png]); return readFileSync(png); }
  finally { rmSync(tmp, { recursive: true, force: true }); }
}
/** Póster desde el MP4 ya recortado (mismo encuadre que el video). El nombre lleva el segundo elegido: cambia el póster → cambia la URL. */
async function makePoster(r, at) {
  const tag = `${r.key}-p${Math.round(at * 10)}`;
  const png = probePng(vfile(`${r.key}.mp4`), at);
  await sharp(png).avif({ quality: 45, effort: 5 }).toFile(vfile(`${tag}.avif`));
  await sharp(png).webp({ quality: 70, effort: 5 }).toFile(vfile(`${tag}.webp`));
  return { posterAvif: vpub(`${tag}.avif`), posterWebp: vpub(`${tag}.webp`), posterAt: at };
}
const vOk = (e) => e && [e.mp4, e.webm, e.posterAvif, e.posterWebp].filter(Boolean).every((u) => existsSync(vfile(u.split("/").pop())));

for (const m of list) {
  if (m.kind === "video") {
    if (!/^[a-f0-9]{24}$/.test(m.id) || !/^(mp4|mov)$/.test(m.ext) || !Array.isArray(m.renders)) { warnings.push(`entrada inválida: ${JSON.stringify(m).slice(0, 200)}`); continue; }
    const file = SRC && join(SRC, `${m.id}.${m.ext}`);
    let info = null;
    for (const r of m.renders) {
      if (!/^[a-f0-9]{24}-(hero|local)-(desktop|mobile)$/.test(r.key) || !LIMITS[r.uso] || !TARGET[r.variante]) { warnings.push(`versión inválida: ${JSON.stringify(r)}`); continue; }
      const old = prev.videos[r.key];
      try {
        if (old && old.sha256 === m.sha256 && (old.foco ?? 50) === focoOf(r) && vOk(old)) {   // otro punto de foco = otro recorte: se vuelve a generar
          const at = posterAt(r, old.secs ?? 0, LIMITS[r.uso].secs);
          next.videos[r.key] = Math.abs((old.posterAt ?? -1) - at) < 0.05 ? old : { ...old, ...(await makePoster(r, at)) };
          vReused++; continue;
        }
        if (!file || !existsSync(file)) { warnings.push(`falta el original del video ${m.id}: se usa el video anterior`); continue; }
        info ??= probe(file);
        const enc = await encodeRender(file, r, info);
        next.videos[r.key] = { ...enc, sha256: m.sha256, foco: focoOf(r), ...(await makePoster(r, posterAt(r, enc.secs, LIMITS[r.uso].secs))) };
        vMade++;
      } catch (e) {
        const error = String(e.message || e).split("\n")[0].slice(0, 300);
        if (!failed.some((f) => f.id === m.id)) failed.push({ id: m.id, error });
        warnings.push(`video ${r.key}: ${error} (se usa el video anterior)`);
        for (const x of m.renders) delete next.videos[x.key];   // todo o nada: escritorio y celular del mismo video van juntos
        break;
      }
    }
    continue;
  }
  if (!/^[a-f0-9]{24}$/.test(m.id) || !/^(jpg|png|webp|avif|heic)$/.test(m.ext)) { warnings.push(`entrada inválida: ${JSON.stringify(m)}`); continue; }
  const old = prev.images[m.id];
  if (old && old.sha256 === m.sha256 && complete(old)) { next.images[m.id] = { ...old }; reused++; }
  else if (!SRC || !existsSync(join(SRC, `${m.id}.${m.ext}`))) { warnings.push(`falta el original de ${m.id}: se usa la foto anterior`); continue; }
  else {
    try { next.images[m.id] = await process1(m); made++; }
    catch (e) { const error = String(e.message || e).slice(0, 300); failed.push({ id: m.id, error }); warnings.push(`${m.id}: ${error} (se usa la foto anterior)`); continue; }
  }
  // Recortes fijos (imagen para compartir 1200×630) en el punto de foco: JPG, porque WhatsApp y Facebook no siempre leen AVIF/WebP
  const want = Array.isArray(m.crops) ? m.crops.filter((c) => c && c.w > 0 && c.h > 0 && c.w <= 2400 && c.h <= 2400) : [];
  const crops = {};
  for (const c of want) {
    const x = Math.max(0, Math.min(100, Math.round(+c.x || 0))), y = Math.max(0, Math.min(100, Math.round(+c.y || 0)));
    const name = `${m.id}-c${c.w}x${c.h}-${x}-${y}.jpg`, key = `${c.w}x${c.h}@${x},${y}`;
    if (old?.crops?.[key] && old.sha256 === m.sha256 && existsSync(join(OUT, name))) { crops[key] = old.crops[key]; continue; }
    try { await makeCrop(m, c.w, c.h, x, y, join(OUT, name)); crops[key] = `/media/p/${name}`; }
    catch (e) { warnings.push(`${m.id}: no se pudo recortar ${c.w}×${c.h} (${String(e.message || e).slice(0, 120)}): se usa la imagen general`); }
  }
  if (Object.keys(crops).length) next.images[m.id].crops = crops; else delete next.images[m.id].crops;
}
// Variantes que ya no usa nadie (fotos por id; videos y pósters por archivo)
const keep = new Set(Object.keys(next.images));
const keepCrops = new Set(Object.values(next.images).flatMap((e) => Object.values(e.crops ?? {})).map((u) => u.split("/").pop()));
for (const f of readdirSync(OUT)) { if (f === "v") continue; const id = f.split("-")[0]; if (!keep.has(id) || (/-c\d+x\d+-/.test(f) && !keepCrops.has(f))) rmSync(join(OUT, f), { force: true }); }
const vkeep = new Set(Object.values(next.videos).flatMap((e) => [e.mp4, e.webm, e.posterAvif, e.posterWebp]).filter(Boolean).map((u) => u.split("/").pop()));
for (const f of readdirSync(VOUT)) if (!vkeep.has(f)) rmSync(vfile(f), { force: true });
writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + "\n");
const okIds = [...Object.keys(next.images), ...new Set(Object.keys(next.videos).map((k) => k.split("-")[0]))].filter((id) => !failed.some((f) => f.id === id));
if (REPORT) writeFileSync(REPORT, JSON.stringify({ ok: okIds, failed }, null, 2) + "\n");
console.log(`✔ fotos del panel: ${made} procesadas, ${reused} reusadas de la caché, ${Object.keys(next.images).length} en uso` + (failed.length ? `, ${failed.length} con error` : ""));
if (vMade || vReused) console.log(`✔ videos del panel: ${vMade} versiones generadas, ${vReused} reusadas`);
for (const w of warnings) console.warn("⚠ " + w);
