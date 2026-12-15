import { execFileSync } from "node:child_process"; import { readdirSync, mkdirSync, rmSync, existsSync } from "node:fs"; import ffmpeg from "ffmpeg-static"; import ffprobe from "ffprobe-static"; import sharp from "sharp";
const [, , dir, out] = process.argv; const D = "media-raw/" + dir + "/"; const T = "media-raw/_tmp-c/"; mkdirSync(T, { recursive: true });
const files = readdirSync(D).filter((f) => /\.mp4$/i.test(f)).sort(); const cells = [];
for (const f of files) {
  const dur = Number(execFileSync(ffprobe.path, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", D + f]).toString());
  for (const q of [0.15, 0.4, 0.65, 0.88]) { const t = +(dur * q).toFixed(1), p = T + `${f}_${t}.jpg`;
    try { execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-ss", String(t), "-i", D + f, "-frames:v", "1", "-vf", "scale=440:-2", p]); if (existsSync(p)) cells.push({ p, label: `${f.replace(/\.MP4/i, "").replace("IMG_", "")}@${t}` }); } catch {} }
}
const W = 440, H = 248, C = 6; const layers = [];
for (let j = 0; j < cells.length; j++) { const x = (j % C) * W, y = Math.floor(j / C) * (H + 18);
  layers.push({ input: await sharp(cells[j].p).resize(W - 3, H, { fit: "cover" }).toBuffer(), left: x, top: y });
  layers.push({ input: Buffer.from(`<svg width="${W - 3}" height="18"><rect width="100%" height="18" fill="#111"/><text x="3" y="13" font-size="13" font-family="Arial" fill="#ffd54a">${cells[j].label}</text></svg>`), left: x, top: y + H }); }
await sharp({ create: { width: C * W, height: Math.ceil(cells.length / C) * (H + 18), channels: 3, background: "#000" } }).composite(layers).jpeg({ quality: 70 }).toFile(out);
rmSync(T, { recursive: true, force: true }); console.log(cells.length);
