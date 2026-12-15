#!/usr/bin/env node
/**
 * npm run media
 * Lee /media-raw y escribe versiones optimizadas en /public/media + /public/brand,
 * el manifiesto content/media.generated.json y el verde de marca app/brand.generated.css.
 * Es idempotente: borra y regenera todo lo que produce (no edites /public/media a mano).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import { optimize } from "svgo";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const RAW = join(ROOT, "media-raw");
const OUT = join(ROOT, "public", "media");
const BRAND = join(ROOT, "public", "brand");
const WIDTHS = [640, 1280, 1920];
const LIMITS = { hero: { bytes: 3 * 1024 * 1024, secs: 12 }, local: { bytes: 5 * 1024 * 1024, secs: 20 } }; // hero < 3 MB / 12 s; "El local por dentro" < 5 MB / 20 s
/** Corrección de color suave y común a todo el material (fotos y videos), para que los sectores se vean de la misma sesión. */
const GRADE_EQ = "eq=contrast=1.05:saturation=1.05:gamma=1.0";
const PHOTO_DIRS = ["local", "deposito", "equipo", "galeria", "dron", "contacto", "cta", "laser"];
const IMG_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".tif", ".tiff"]);
const VID_EXT = new Set([".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi"]);

const kb = (n) => (n / 1024).toFixed(0) + " KB";
const mb = (n) => (n / 1024 / 1024).toFixed(2) + " MB";
const rel = (p) => p.replace(ROOT, "").replace(/\\/g, "/");
const list = (dir, exts) => (existsSync(dir) ? readdirSync(dir).filter((f) => exts.has(extname(f).toLowerCase())).sort().map((f) => join(dir, f)) : []);
const fresh = (dir) => { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); };
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const stats = { inBytes: 0, outBytes: 0, rows: [] };
const warnings = [];

const manifest = {
  logo: null, favicon: null, appleTouch: null, og: null,
  hero: {}, local: {},
  fotos: { local: [], deposito: [], equipo: [], galeria: [], dron: [], contacto: [], cta: [], laser: [] },
  rubros: {}, productos: {},
};

/* ---------------------------------- FOTOS ---------------------------------- */
/** Levanta sombras con una curva gamma (no toca las altas luces) en planos oscuros de galpón, para igualarlos al showroom sin quemar las chapas. */
async function shadowLift(input) {
  const st = await sharp(input).rotate().resize(256).stats();
  const mean = st.channels.slice(0, 3).reduce((a, c) => a + c.mean, 0) / 3;
  const target = 108;
  return mean >= target ? 1 : Math.min(1.7, Math.log(mean / 255) / Math.log(target / 255));
}
async function processPhoto(file, outDir, publicDir, name, alt) {
  const input = readFileSync(file);
  const lift = await shadowLift(input);
  const meta = await sharp(input).metadata();
  const swap = (meta.orientation ?? 1) >= 5;
  const ow = swap ? meta.height : meta.width;
  const oh = swap ? meta.width : meta.height;
  const widths = WIDTHS.filter((w) => w < ow);
  if (!widths.length || ow <= WIDTHS[WIDTHS.length - 1]) widths.push(Math.min(ow, WIDTHS[WIDTHS.length - 1]));
  const uniq = [...new Set(widths)].sort((a, b) => a - b);
  let out = 0;
  for (const w of uniq) {
    const base = sharp(input).rotate().resize({ width: w, withoutEnlargement: true }).linear(1.05, -5).modulate({ saturation: 1.05 }).gamma(1, lift); // sin .withMetadata(): se descarta EXIF (GPS incluido)
    const [avif, webp] = await Promise.all([base.clone().avif({ quality: 50, effort: 5 }).toBuffer(), base.clone().webp({ quality: 74, effort: 5 }).toBuffer()]);
    writeFileSync(join(outDir, `${name}-${w}.avif`), avif);
    writeFileSync(join(outDir, `${name}-${w}.webp`), webp);
    out += avif.length + webp.length;
  }
  const top = uniq[uniq.length - 1];
  const hero1280 = statSync(join(outDir, `${name}-${uniq.includes(1280) ? 1280 : top}.webp`)).size;
  stats.inBytes += input.length; stats.outBytes += out;
  stats.rows.push([rel(file), kb(input.length), `${kb(hero1280)} (webp ${uniq.includes(1280) ? 1280 : top}px) · total variantes ${kb(out)}`]);
  return { base: `${publicDir}/${name}`, w: top, h: Math.round((top * oh) / ow), widths: uniq, ...(alt ? { alt } : {}) };
}

/** Alt específico: archivo de texto con el mismo nombre (foto.jpg → foto.alt.txt) junto a la foto. */
const altOf = (file, fallback) => { const t = join(file.slice(0, file.length - extname(file).length) + ".alt.txt"); return existsSync(t) ? readFileSync(t, "utf8").trim() || fallback : fallback; };
async function photos() {
  const ALT = {
    local: "El local de Gastaldi", deposito: "El depósito de Gastaldi", equipo: "El equipo de Gastaldi",
    galeria: "El local de Gastaldi por dentro", contacto: "Frente del local de Gastaldi sobre la Ruta 7", cta: "Vista aérea del predio de Gastaldi", dron: "Vista aérea del corralón Gastaldi",
  };
  for (const dir of PHOTO_DIRS) {
    const outDir = join(OUT, dir); fresh(outDir);
    for (const f of list(join(RAW, "fotos", dir), IMG_EXT)) {
      const name = slug(basename(f, extname(f)));
      manifest.fotos[dir].push(await processPhoto(f, outDir, `/media/${dir}`, name, altOf(f, ALT[dir])));
    }
  }
  for (const kind of ["rubros", "productos"]) {
    const outDir = join(OUT, kind); fresh(outDir);
    for (const f of list(join(RAW, "fotos", kind), IMG_EXT)) {
      const key = basename(f, extname(f)).toLowerCase(); // el nombre del archivo ES el slug del rubro / id del producto
      manifest[kind][key] = await processPhoto(f, outDir, `/media/${kind}`, key, altOf(f));
    }
  }
}

/* ---------------------------------- VIDEO ---------------------------------- */
function run(bin, args) { return execFileSync(bin, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 }); }

function probe(file) {
  const j = JSON.parse(run(ffprobe.path, ["-v", "error", "-select_streams", "v:0", "-show_streams", "-show_format", "-of", "json", file]).toString());
  const s = j.streams[0];
  const rot = Math.abs(Number(s.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? s.tags?.rotate ?? 0));
  const swap = rot === 90 || rot === 270;
  return { w: swap ? s.height : s.width, h: swap ? s.width : s.height, dur: Number(j.format.duration) };
}

async function encodeVideo(file, outDir, publicDir, prefix, orientation, kind = "hero") {
  const { bytes: MAX_VIDEO_BYTES, secs: MAX_SECONDS } = LIMITS[kind];
  const info = probe(file);
  const width = orientation === "mobile" ? 1080 : 1920;
  const vf = `scale='min(${width},iw)':-2,format=yuv420p`; // el color ya viene corregido desde scripts/clips.mjs
  const common = ["-y", "-i", file, "-t", String(MAX_SECONDS), "-an", "-map_metadata", "-1", "-vf", vf];
  const mp4Path = join(outDir, `${prefix}.mp4`);
  const webmPath = join(outDir, `${prefix}.webm`);
  let crf = 28;
  for (; crf <= 40; crf += 3) {
    run(ffmpegPath, [...common, "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf), "-movflags", "+faststart", mp4Path]);
    if (statSync(mp4Path).size <= MAX_VIDEO_BYTES) break;
  }
  if (statSync(mp4Path).size > MAX_VIDEO_BYTES) warnings.push(`${prefix}.mp4 pesa ${mb(statSync(mp4Path).size)} (> ${mb(MAX_VIDEO_BYTES)} aun con CRF ${crf}). Acortá o simplificá el video.`);
  // WebM (VP9): una sola pasada con calidad restringida y tope de bitrate (~2,8 MB para 12 s), rápido y predecible.
  const wcrf = 36;
  for (const kbps of kind === "local" ? [1900, 1400, 1000, 750] : [1800, 1300, 950, 700]) { // baja el tope de bitrate hasta entrar en el peso máximo
    run(ffmpegPath, [...common, "-c:v", "libvpx-vp9", "-crf", String(wcrf), "-b:v", `${kbps}k`, "-maxrate", `${kbps}k`, "-bufsize", `${kbps * 2}k`, "-row-mt", "1", "-deadline", "good", "-cpu-used", "5", webmPath]);
    if (statSync(webmPath).size <= MAX_VIDEO_BYTES) break;
  }
  if (statSync(webmPath).size > MAX_VIDEO_BYTES) warnings.push(`${prefix}.webm pesa ${mb(statSync(webmPath).size)} (> ${mb(MAX_VIDEO_BYTES)}).`);
  // poster: un frame al segundo 1 (o el inicio si es más corto)
  const tmp = mkdtempSync(join(tmpdir(), "gastaldi-poster-"));
  const png = join(tmp, "p.png");
  run(ffmpegPath, ["-y", "-ss", info.dur > 2 ? "1" : "0", "-i", file, "-frames:v", "1", "-vf", `scale='min(${width},iw)':-2`, png]);
  const posterAvif = join(outDir, `${prefix}-poster.avif`), posterWebp = join(outDir, `${prefix}-poster.webp`);
  await sharp(png).avif({ quality: 45, effort: 5 }).toFile(posterAvif);
  await sharp(png).webp({ quality: 70, effort: 5 }).toFile(posterWebp);
  rmSync(tmp, { recursive: true, force: true });
  const inB = statSync(file).size, outB = statSync(mp4Path).size + statSync(webmPath).size;
  stats.inBytes += inB; stats.outBytes += outB;
  stats.rows.push([rel(file), mb(inB), `mp4 ${mb(statSync(mp4Path).size)} (CRF ${crf}) · webm ${mb(statSync(webmPath).size)} (CRF ${wcrf}) · poster ${kb(statSync(posterWebp).size)}`]);
  return { mp4: `${publicDir}/${prefix}.mp4`, webm: `${publicDir}/${prefix}.webm`, posterAvif: `${publicDir}/${prefix}-poster.avif`, posterWebp: `${publicDir}/${prefix}-poster.webp`, w: Math.min(width, info.w), h: Math.round((Math.min(width, info.w) * info.h) / info.w) };
}

async function videos() {
  for (const kind of ["hero", "local"]) {
    const outDir = join(OUT, `video-${kind}`); fresh(outDir); // carpeta propia: /media/local ya la usan las fotos del local
    const files = list(join(RAW, "video", kind), VID_EXT);
    const pick = { desktop: null, mobile: null };
    for (const f of files) {
      const i = probe(f);
      const o = i.h > i.w ? "mobile" : "desktop"; // vertical => celular
      if (pick[o]) warnings.push(`Hay más de un video ${o} en video/${kind}: se usa ${basename(pick[o])}, se ignora ${basename(f)}.`);
      else pick[o] = f;
    }
    for (const o of ["desktop", "mobile"]) {
      if (pick[o]) manifest[kind][o] = await encodeVideo(pick[o], outDir, `/media/video-${kind}`, `${kind}-${o}`, o, kind);
    }
    if (files.length && (!pick.desktop || !pick.mobile)) warnings.push(`video/${kind}: falta la versión ${pick.desktop ? "vertical" : "horizontal"} (se usará la otra en todos los dispositivos).`);
  }
}

/* ----------------------------------- LOGO ---------------------------------- */
const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
function rgb2hsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; const d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, s, l]; }
function hsl2rgb([h, s, l]) { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; }

/** Color más frecuente que no sea blanco / negro / gris / transparente. */
async function dominantColor(input) {
  const { data, info } = await sharp(input).resize(200, 200, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const buckets = new Map();
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 200) continue;
    const [, s, l] = rgb2hsl([r, g, b]);
    if (s < 0.25 || l < 0.12 || l > 0.9) continue;
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b; buckets.set(key, e);
  }
  const top = [...buckets.values()].sort((a, b) => b.n - a.n)[0];
  return top ? [top.r / top.n, top.g / top.n, top.b / top.n] : null;
}

/** Oscurece hasta cumplir contraste AA contra todos los fondos pedidos. */
function darkenUntil(color, backgrounds, min = 4.5) {
  let [h, s, l] = rgb2hsl(color);
  while (l > 0.08 && backgrounds.some((bg) => contrast(hsl2rgb([h, s, l]), bg) < min)) l -= 0.01;
  return hsl2rgb([h, s, l]);
}

async function logo() {
  for (const f of readdirSync(BRAND).filter((f) => ["logo.svg", "logo-blanco.svg", "isotipo.svg", "isotipo-blanco.svg", "logo.png", "favicon.png", "favicon.svg", "apple-touch-icon.png", "og-image.jpg"].includes(f))) rmSync(join(BRAND, f));
  const dir = join(RAW, "logo");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(svg|png)$/i.test(f)).sort() : [];
  const svg = files.find((f) => /^logo\.svg$/i.test(f)) ?? files.find((f) => /\.svg$/i.test(f) && !/isotipo|blanco/i.test(f));
  const png = files.find((f) => /\.png$/i.test(f) && !/isotipo|blanco/i.test(f));
  const css = join(ROOT, "app", "brand.generated.css");
  if (!svg && !png) { writeFileSync(css, "/* Sin logo en media-raw/logo: se usa el verde por defecto de globals.css. */\n"); return; }

  let src, tipo, w, h, rasterInput;
  if (svg) {
    const raw = readFileSync(join(dir, svg), "utf8");
    const opt = optimize(raw, { multipass: true }).data;
    writeFileSync(join(BRAND, "logo.svg"), opt);
    rasterInput = await sharp(Buffer.from(opt), { density: 200 }).png().toBuffer();
    const m = await sharp(rasterInput).metadata();
    [src, tipo, w, h] = ["/brand/logo.svg", "svg", m.width, m.height];
    // variantes: blanco (fondos oscuros) e isotipo (celular, favicon)
    for (const v of ["logo-blanco.svg", "isotipo.svg", "isotipo-blanco.svg"]) if (files.includes(v)) writeFileSync(join(BRAND, v), optimize(readFileSync(join(dir, v), "utf8"), { multipass: true }).data);
    if (files.includes("isotipo.svg")) { writeFileSync(join(BRAND, "favicon.svg"), readFileSync(join(BRAND, "isotipo.svg"))); const im = await sharp(join(BRAND, "isotipo.svg")).metadata(); manifest.isotipo = { src: "/brand/isotipo.svg", w: im.width, h: im.height }; }
    if (files.includes("isotipo-blanco.svg")) manifest.isotipoBlanco = "/brand/isotipo-blanco.svg";
    if (files.includes("logo-blanco.svg")) manifest.logoBlanco = "/brand/logo-blanco.svg";
    stats.rows.push([rel(join(dir, svg)), kb(raw.length), `svg optimizado ${kb(opt.length)}`]);
  } else {
    const input = readFileSync(join(dir, png));
    const trimmed = await sharp(input).trim().toBuffer().catch(() => input);
    const out = await sharp(trimmed).resize({ width: 800, withoutEnlargement: true }).png({ compressionLevel: 9, palette: true }).toBuffer({ resolveWithObject: true });
    writeFileSync(join(BRAND, "logo.png"), out.data);
    rasterInput = trimmed;
    [src, tipo, w, h] = ["/brand/logo.png", "png", out.info.width, out.info.height];
    stats.rows.push([rel(join(dir, png)), kb(input.length), `logo.png ${kb(out.data.length)}`]);
    warnings.push("Solo hay logo PNG: pedirle al cliente el SVG (se usó el PNG para header, footer, favicon y og-image).");
  }
  manifest.logo = { src, w, h, tipo };
  // favicon + apple-touch (cuadrados)
  const iconSrc = existsSync(join(BRAND, "isotipo.svg")) ? await sharp(join(BRAND, "isotipo.svg"), { density: 400 }).png().toBuffer() : rasterInput; // isotipo si existe
  await sharp(iconSrc).resize(64, 64, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(join(BRAND, "favicon.png"));
  await sharp(iconSrc).resize(150, 150, { fit: "contain", background: "#ffffff" }).extend({ top: 15, bottom: 15, left: 15, right: 15, background: "#ffffff" }).flatten({ background: "#ffffff" }).png().toFile(join(BRAND, "apple-touch-icon.png"));
  manifest.favicon = "/brand/favicon.png"; manifest.appleTouch = "/brand/apple-touch-icon.png";

  // verde de marca desde el logo
  const dom = await dominantColor(rasterInput);
  if (!dom) { warnings.push("No se pudo detectar un color de marca en el logo (¿es todo blanco/negro/gris?). Se mantiene el verde por defecto."); writeFileSync(css, "/* Logo sin color dominante: verde por defecto. */\n"); return; }
  const white = [255, 255, 255], hueso = [244, 241, 234];
  const brand = darkenUntil(dom, [white]);                       // texto blanco sobre botones
  const dark = darkenUntil(rgbShift(brand, -0.07), [white, hueso]); // hover, y texto de marca sobre hueso/blanco
  const ink = rgbShift(dark, -0.1);
  function rgbShift(c, dl) { const [h, s, l] = rgb2hsl(c); return hsl2rgb([h, s, Math.max(0.05, l + dl)]); }
  writeFileSync(css, `/* Generado por npm run media desde el logo. No editar a mano. */\n:root {\n  --color-brand: ${hex(...brand)};\n  --color-brand-dark: ${hex(...dark)};\n  --color-brand-ink: ${hex(...ink)};\n}\n`);
  console.log(`\nVerde de marca: logo ${hex(...dom)} → brand ${hex(...brand)} (contraste con blanco ${contrast(brand, white).toFixed(2)}:1) · dark ${hex(...dark)} (${contrast(dark, hueso).toFixed(2)}:1 sobre hueso) · ink ${hex(...ink)}`);
  if (contrast(dom, white) < 4.5) warnings.push(`El color del logo (${hex(...dom)}) no daba contraste AA con texto blanco: se oscureció a ${hex(...brand)}.`);

  // og-image 1200×630: foto elegida (media-raw/fotos/og/*) o la primera de dron, con el logo en blanco abajo a la izquierda
  const og = list(join(RAW, "fotos", "og"), IMG_EXT)[0] ?? list(join(RAW, "fotos", "dron"), IMG_EXT)[0];
  if (og) {
    const white = existsSync(join(BRAND, "logo-blanco.svg")) ? join(BRAND, "logo-blanco.svg") : null;
    const logoBuf = white ? await sharp(white, { density: 300 }).resize({ height: 96 }).png().toBuffer() : await sharp(rasterInput).resize({ height: 96 }).png().toBuffer();
    const shade = Buffer.from(`<svg width="1200" height="630"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.45" stop-color="#16181a" stop-opacity="0"/><stop offset="1" stop-color="#16181a" stop-opacity="0.8"/></linearGradient></defs><rect width="1200" height="630" fill="url(#g)"/></svg>`);
    await sharp(og).rotate().resize(1200, 630, { fit: "cover" }).linear(1.05, -5).modulate({ saturation: 1.05 }).composite([{ input: shade }, { input: logoBuf, left: 48, top: 630 - 96 - 40 }]).jpeg({ quality: 80, mozjpeg: true }).toFile(join(BRAND, "og-image.jpg"));
    manifest.og = "/brand/og-image.jpg";
  }
}

/* ----------------------------------- MAIN ---------------------------------- */
mkdirSync(OUT, { recursive: true }); mkdirSync(BRAND, { recursive: true });
await photos();
await videos();
await logo();
writeFileSync(join(ROOT, "content", "media.generated.json"), JSON.stringify(manifest, null, 2) + "\n");

console.log("\nArchivo original → resultado");
for (const [a, b, c] of stats.rows) console.log(`  ${a}\n    ${b}  →  ${c}`);
if (stats.rows.length) console.log(`\nTOTAL: ${mb(stats.inBytes)} → ${mb(stats.outBytes)} (${((1 - stats.outBytes / stats.inBytes) * 100).toFixed(0)}% menos)`);
else console.log("  (media-raw está vacío: manifiesto vacío, el sitio usa los placeholders)");
for (const w of warnings) console.warn("⚠ " + w);
