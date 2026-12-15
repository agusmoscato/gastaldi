#!/usr/bin/env node
/**
 * node scripts/logo-vector.mjs
 * Vectoriza media-raw/logo/_original.jpg (JPG del cliente) a SVG de dos colores y deja en media-raw/logo/:
 *   logo.svg (verde + negro), logo-blanco.svg (todo blanco), isotipo.svg (solo la "G", verde)
 * Es un vector PROVISORIO: el SVG oficial lo tiene que mandar el cliente (ver PENDIENTES.md).
 */
import potrace from "potrace";
import sharp from "sharp";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const DIR = join(resolve(fileURLToPath(import.meta.url), "../.."), "media-raw", "logo");
const SRC = join(DIR, "_original.jpg");
const SCALE = 4, GREEN = "#027035", BLACK = "#111111";
const trace = promisify(potrace.trace);

const meta = await sharp(SRC).metadata();
const W = meta.width * SCALE, H = meta.height * SCALE;
const { data } = await sharp(SRC).resize(W, H, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });

/** Máscara binaria (negro = tinta) según un predicado sobre RGB. */
async function mask(pred, crop) {
  const buf = Buffer.alloc(W * H, 255);
  for (let i = 0, p = 0; i < data.length; i += 3, p++) if (pred(data[i], data[i + 1], data[i + 2])) buf[p] = 0;
  let img = sharp(buf, { raw: { width: W, height: H, channels: 1 } });
  if (crop) img = img.extract(crop);
  return img.png().toBuffer();
}
const isGreen = (r, g, b) => g - r > 40 && g - b > 25;
const isBlack = (r, g, b) => r + g + b < 330 && Math.abs(r - g) < 50 && Math.abs(g - b) < 50;
const opts = { turdSize: 12, optTolerance: 0.35, alphaMax: 1.1, turnPolicy: "minority" };

const pathOf = async (buf) => {
  const svg = await trace(buf, opts);
  return [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]).join(" ");
};
const greenPath = await pathOf(await mask(isGreen));
const blackPath = await pathOf(await mask(isBlack));

// isotipo: columnas de la "G" (x < ~200 px del original)
const isoW = 200 * SCALE;
const isoBuf = await mask(isGreen, { left: 0, top: 0, width: isoW, height: H });
const isoPath = await pathOf(isoBuf);

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w / SCALE}" height="${h / SCALE}">${body}</svg>\n`;
writeFileSync(join(DIR, "logo.svg"), svg(W, H, `<path fill="${GREEN}" fill-rule="evenodd" d="${greenPath}"/><path fill="${BLACK}" fill-rule="evenodd" d="${blackPath}"/>`));
writeFileSync(join(DIR, "logo-blanco.svg"), svg(W, H, `<path fill="#fff" fill-rule="evenodd" d="${greenPath} ${blackPath}"/>`));
writeFileSync(join(DIR, "isotipo.svg"), svg(isoW, H, `<path fill="${GREEN}" fill-rule="evenodd" d="${isoPath}"/>`));
writeFileSync(join(DIR, "isotipo-blanco.svg"), svg(isoW, H, `<path fill="#fff" fill-rule="evenodd" d="${isoPath}"/>`));
console.log("logo.svg, logo-blanco.svg, isotipo.svg generados en media-raw/logo/");
