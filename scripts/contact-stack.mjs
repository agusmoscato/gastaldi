#!/usr/bin/env node
/** node scripts/contact-stack.mjs "<carpeta>" [por_imagen=6] → media-raw/_contactos/<carpeta>/_pag-N.jpg: varias hojas apiladas con su nombre y duración (para revisar de un vistazo). */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
const RAW = join(resolve(fileURLToPath(import.meta.url), "../.."), "media-raw");
const dir = process.argv[2], per = Number(process.argv[3] ?? 6);
const base = join(RAW, "_contactos", dir);
const inv = new Map(readFileSync(join(RAW, "_inventario.csv"), "utf8").split("\n").slice(1).filter(Boolean).map((l) => { const c = l.split(","); return [c[1] + "/" + c[0].replace(/\.[^.]+$/, ""), c]; }));
const files = readdirSync(base).filter((f) => f.endsWith(".jpg") && !f.startsWith("_")).sort();
const W = 1600;
for (let p = 0; p * per < files.length; p++) {
  const part = files.slice(p * per, p * per + per), layers = []; let y = 0;
  for (const f of part) {
    const buf = await sharp(join(base, f)).resize({ width: W }).jpeg({ quality: 78 }).toBuffer();
    const m = await sharp(buf).metadata();
    const c = inv.get(dir + "/" + f.replace(/\.jpg$/, ""));
    const stepTxt = existsSync(join(base, f.replace(/\.jpg$/, ".txt"))) ? readFileSync(join(base, f.replace(/\.jpg$/, ".txt")), "utf8").match(/cada (\d+)s/)?.[1] : "";
    const label = `${f.replace(/\.jpg$/, "")}  ·  ${c?.[2] ?? "foto"}s  ·  ${c?.[3] ?? ""}  ·  cada ${stepTxt}s`;
    layers.push({ input: Buffer.from(`<svg width="${W}" height="24"><rect width="${W}" height="24" fill="#111"/><text x="8" y="17" font-size="15" font-family="Arial" fill="#ffd54a">${label.replace(/&/g, "&amp;")}</text></svg>`), top: y, left: 0 });
    layers.push({ input: buf, top: y + 24, left: 0 }); y += 24 + m.height + 6;
  }
  await sharp({ create: { width: W, height: y, channels: 3, background: "#000" } }).composite(layers).jpeg({ quality: 75 }).toFile(join(base, `_pag-${p + 1}.jpg`));
  console.log(`_pag-${p + 1}.jpg (${part.length} hojas)`);
}
