/**
 * HEIC real (HEVC) → scripts/panel-media.mjs. Corre en CI (.github/workflows/ci.yml), donde se instala libheif:
 *   heif-enc genera el HEIC desde un JPEG y heif-convert es el camino de respaldo (el sharp precompilado no decodifica HEVC).
 * Sin libheif (p. ej. en Windows) se saltea, salvo que se pasen HEIC_SAMPLE (un .heic real) y HEIF_CONVERT (un conversor).
 *   node --test tests/heic.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const has = (bin) => !spawnSync(bin, ["--version"], { stdio: "ignore" }).error;
const canConvert = has("heif-convert") || !!process.env.HEIF_CONVERT;
const canMake = has("heif-enc") || !!process.env.HEIC_SAMPLE;
const skip = !canConvert || !canMake ? "sin libheif: falta heif-enc/heif-convert (en CI se instalan)" : false;
if (skip && process.env.REQUIRE_HEIC) throw new Error("REQUIRE_HEIC: libheif no está instalado (heif-enc / heif-convert)");   // en CI no se permite saltearlo

test("HEIC real del iPhone (HEVC): sharp solo no lo abre, el respaldo con heif-convert sí; sale sin metadatos y una foto rota no corta la publicación", { skip, timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "gastaldi-heic-")); const src = join(dir, "src"); const out = join(dir, "out");
  execFileSync(process.execPath, ["-e", `require("fs").mkdirSync(${JSON.stringify(src)},{recursive:true})`]);
  const A = "a".repeat(24), B = "b".repeat(24);
  // 1200x800: izquierda roja, derecha azul, con GPS en el EXIF
  const left = await sharp({ create: { width: 600, height: 800, channels: 3, background: "#ff0000" } }).png().toBuffer();
  const jpg = join(dir, "in.jpg");
  writeFileSync(jpg, await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#0000ff" } }).composite([{ input: left, left: 0, top: 0 }])
    .jpeg({ quality: 95 }).withExifMerge({ IFD3: { GPSLatitudeRef: "S", GPSLatitude: "34/1 27/1 44/1" }, IFD0: { Make: "iPhone de prueba" } }).toBuffer());
  const heic = join(src, `${A}.heic`);
  if (has("heif-enc")) execFileSync("heif-enc", ["-q", "85", "-o", heic, jpg], { stdio: "inherit" });
  else copyFileSync(process.env.HEIC_SAMPLE, heic);
  const head = readFileSync(heic).subarray(0, 12).toString("latin1");
  assert.match(head, /ftyp(heic|heix|mif1)/, "es un HEIC de verdad: " + JSON.stringify(head));
  const sharpAlone = await sharp(heic).toBuffer().then(() => true, () => false);
  console.log(`  sharp solo ${sharpAlone ? "SÍ" : "NO"} decodifica este HEIC (precompilado: se espera que no)`);
  writeFileSync(join(src, `${B}.heic`), Buffer.concat([Buffer.from("\0\0\0\x18ftypheic\0\0\0\0mif1heic", "binary"), Buffer.alloc(5000, 7)]));   // HEIC roto
  const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const list = join(dir, "list.json"), manifest = join(dir, "manifest.json"), report = join(dir, "report.json");
  writeFileSync(list, JSON.stringify([{ id: A, ext: "heic", w: 0, h: 0, sha256: sha(heic), status: "needs_convert", processed: false }, { id: B, ext: "heic", w: 0, h: 0, sha256: "x", status: "needs_convert", processed: false }]));
  const r = spawnSync(process.execPath, [join(ROOT, "scripts/panel-media.mjs"), "--src", src, "--list", list, "--manifest", manifest, "--out", out, "--report", report], { encoding: "utf8", env: process.env });
  console.log(r.stdout + r.stderr);
  assert.equal(r.status, 0, "una foto rota no hace fallar la publicación");
  const rep = JSON.parse(readFileSync(report, "utf8")); const man = JSON.parse(readFileSync(manifest, "utf8"));
  assert.deepEqual(rep.ok, [A]); assert.equal(rep.failed.length, 1); assert.equal(rep.failed[0].id, B); assert.match(rep.failed[0].error, /no se pudo convertir la foto HEIC/);
  assert.deepEqual(man.images[A].widths, [640, 1200]); assert.equal(man.images[A].h, 800); assert.equal(man.images[B], undefined);
  const f = join(out, `${A}-1200.webp`); assert.ok(existsSync(f) && existsSync(join(out, `${A}-640.avif`)));
  const meta = await sharp(f).metadata(); assert.equal(meta.exif, undefined, "sin EXIF ni GPS"); assert.equal(meta.width, 1200);
  const px = async (x) => [...(await sharp(f).extract({ left: x, top: 400, width: 1, height: 1 }).raw().toBuffer())];
  const [l, rr] = [await px(200), await px(1000)];
  assert.ok(l[0] > 180 && l[2] < 80, "izquierda roja: " + l); assert.ok(rr[2] > 180 && rr[0] < 80, "derecha azul: " + rr);
});
