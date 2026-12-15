#!/usr/bin/env node
/** node scripts/selection-preview.mjs → docs/seleccion-preview.jpg (lámina con todas las imágenes elegidas, agrupadas por destino) */
import { readdirSync, existsSync, readFileSync } from "node:fs"; import { join } from "node:path"; import sharp from "sharp";
const R = "media-raw/fotos"; sharp.cache(false);
const order = ["rubros", "galeria", "equipo", "dron", "local", "deposito", "contacto", "cta", "og", "laser"];
const W = 300, H = 200, C = 6, items = [];
for (const d of order) { const dir = join(R, d); if (!existsSync(dir)) continue; for (const f of readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort()) items.push({ d, f, p: join(dir, f) }); }
const layers = [];
for (let i = 0; i < items.length; i++) { const x = (i % C) * W, y = Math.floor(i / C) * (H + 20);
  layers.push({ input: await sharp(readFileSync(items[i].p)).rotate().resize(W - 4, H, { fit: "contain", background: "#111" }).jpeg().toBuffer(), left: x, top: y });
  layers.push({ input: Buffer.from(`<svg width="${W - 4}" height="20"><rect width="100%" height="20" fill="#111"/><text x="3" y="14" font-size="12" font-family="Arial" fill="#ffd54a">${items[i].d}/${items[i].f.replace(".jpg", "")}</text></svg>`), left: x, top: y + H }); }
await sharp({ create: { width: C * W, height: Math.ceil(items.length / C) * (H + 20), channels: 3, background: "#000" } }).composite(layers).jpeg({ quality: 78 }).toFile("docs/seleccion-preview.jpg");
console.log(items.length, "imágenes");
