/**
 * Videos subidos al panel → scripts/panel-media.mjs (lo corre la publicación). Sin servidor: un clip generado con ffmpeg.
 *   - un solo archivo horizontal → versión de escritorio (16:9) y de celular (9:16, recorte al centro);
 *   - topes de peso (portada < 3 MB) y de duración (los primeros 12 s);
 *   - el póster sale del segundo elegido, y cambiarlo regenera solo el póster (el video no se vuelve a comprimir);
 *   - un video imposible de dejar bajo el tope no corta la publicación: va al reporte y la web sigue con el anterior.
 *   node --test tests/video.test.mjs   (también lo corre npm run test:e2e)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import sharp from "sharp";
sharp.cache(false);   // en Windows la caché de sharp deja los archivos abiertos

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const dir = mkdtempSync(join(tmpdir(), "gastaldi-video-")); const src = join(dir, "src"), out = join(dir, "out");
mkdirSync(src, { recursive: true });
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const probe = (f) => JSON.parse(execFileSync(ffprobe.path, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", f]).toString());
const A = "a".repeat(24), N = "c".repeat(24);
const list = join(dir, "list.json"), manifest = join(dir, "manifest.json"), report = join(dir, "report.json");
const run = (entries) => {
  writeFileSync(list, JSON.stringify(entries));
  const r = spawnSync(process.execPath, [join(ROOT, "scripts/panel-media.mjs"), "--src", src, "--list", list, "--manifest", manifest, "--out", out, "--report", report], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return { log: r.stdout + r.stderr, man: JSON.parse(readFileSync(manifest, "utf8")), rep: JSON.parse(readFileSync(report, "utf8")) };
};
const renders = (id, poster) => ["desktop", "mobile"].map((variante) => ({ key: `${id}-hero-${variante}`, uso: "hero", variante, poster }));

// 16 s horizontales, 1920x1080: la mitad izquierda cambia de color a los 4 s (así se ve qué cuadro tomó el póster)
const clip = join(src, `${A}.mp4`);
execFileSync(ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=1920x1080:r=30:d=4", "-f", "lavfi", "-i", "color=c=blue:s=1920x1080:r=30:d=12",
  "-filter_complex", "[0][1]concat=n=2:v=1[v]", "-map", "[v]", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", clip]);

test("un solo video horizontal → escritorio 16:9 y celular 9:16, bajo 3 MB, recortado a 12 s, con el póster del segundo elegido", { timeout: 300000 }, async () => {
  const { man, rep, log } = run([{ id: A, kind: "video", ext: "mp4", sha256: sha(clip), renders: renders(A, 2) }]);
  assert.deepEqual(rep.failed, []); assert.deepEqual(rep.ok, [A]);
  const d = man.videos[`${A}-hero-desktop`], m = man.videos[`${A}-hero-mobile`];
  assert.ok(d && m, log);
  for (const [v, w, h] of [[d, 1920, 1080], [m, 608, 1080]]) {
    const f = join(out, "v", v.mp4.split("/").pop()); const p = probe(f);
    assert.equal(p.streams[0].width, w); assert.equal(p.streams[0].height, h);
    assert.ok(Math.abs(Number(p.format.duration) - 12) < 0.2, `dura ${p.format.duration} s (se usan los primeros 12)`);
    assert.ok(statSync(f).size < 3 * 1024 * 1024, `pesa ${statSync(f).size}`);
    assert.ok(existsSync(join(out, "v", v.webm.split("/").pop())));
    const px = await sharp(readFileSync(join(out, "v", v.posterWebp.split("/").pop()))).raw().toBuffer({ resolveWithObject: true });
    assert.equal(px.info.width, w); assert.ok(px.data[0] > 200 && px.data[2] < 60, "póster del segundo 2: rojo");
  }
});

test("cambiar solo el póster no vuelve a comprimir el video; el póster nuevo cambia de nombre (sin caché vieja) y el viejo se borra", { timeout: 300000 }, async () => {
  const before = run([{ id: A, kind: "video", ext: "mp4", sha256: sha(clip), renders: renders(A, 2) }]).man.videos[`${A}-hero-desktop`];
  const mp4 = join(out, "v", before.mp4.split("/").pop()), t0 = statSync(mp4).mtimeMs;
  const { man, log } = run([{ id: A, kind: "video", ext: "mp4", sha256: sha(clip), renders: renders(A, 6.5) }]);
  assert.match(log, /0 versiones generadas, 2 reusadas/);
  const after = man.videos[`${A}-hero-desktop`];
  assert.equal(statSync(mp4).mtimeMs, t0, "el MP4 es el mismo archivo");
  assert.notEqual(after.posterWebp, before.posterWebp); assert.match(after.posterWebp, /-p65\.webp$/);
  assert.ok(!existsSync(join(out, "v", before.posterWebp.split("/").pop())), "el póster anterior se borró");
  const px = await sharp(readFileSync(join(out, "v", after.posterWebp.split("/").pop()))).raw().toBuffer();
  assert.ok(px[2] > 200 && px[0] < 60, "póster del segundo 6,5: azul");
});

test("un video que no entra en 3 MB ni con la compresión máxima no corta la publicación: queda en el reporte con el motivo", { timeout: 600000 }, async () => {
  // ruido puro (no se puede comprimir): 12 s a 1080p pesa > 3 MB aun con CRF 40
  const noise = join(src, `${N}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", "nullsrc=s=1920x1080:r=30,geq=random(1)*255:128:128", "-t", "12", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p", noise]);
  const { man, rep } = run([{ id: A, kind: "video", ext: "mp4", sha256: sha(clip), renders: renders(A, 2) }, { id: N, kind: "video", ext: "mp4", sha256: sha(noise), renders: renders(N, null) }]);
  assert.deepEqual(rep.ok, [A]);
  assert.equal(rep.failed.length, 1); assert.equal(rep.failed[0].id, N); assert.match(rep.failed[0].error, /pesa demasiado/);
  assert.equal(man.videos[`${N}-hero-desktop`], undefined, "no se publica: la web sigue con el video anterior");
  assert.ok(man.videos[`${A}-hero-desktop`], "el otro video sigue");
  assert.ok(!readdirSync(join(out, "v")).some((f) => f.startsWith(N)), "no quedan archivos a medias");
});

test("punto de foco horizontal: el recorte 9:16 del celular se hace donde marcó el cliente (por defecto al centro) y cambiarlo regenera esa versión", { timeout: 300000 }, async () => {
  // 1920x1080: franja izquierda roja (0–600 px), centro azul, franja derecha verde (1320–1920 px)
  const F = "d".repeat(24), f = join(src, `${F}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=blue:s=1920x1080:r=24:d=3", "-vf", "drawbox=x=0:y=0:w=600:h=1080:c=red:t=fill,drawbox=x=1320:y=0:w=600:h=1080:c=green:t=fill",
    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", f]);
  const mobileColor = async (man) => { const v = man.videos[`${F}-hero-mobile`]; const { data } = await sharp(readFileSync(join(out, "v", v.posterWebp.split("/").pop()))).resize(1, 1).raw().toBuffer({ resolveWithObject: true }); return [...data]; };
  const entry = (foco) => ({ id: F, kind: "video", ext: "mp4", sha256: sha(f), renders: [{ key: `${F}-hero-desktop`, uso: "hero", variante: "desktop", poster: 1 }, { key: `${F}-hero-mobile`, uso: "hero", variante: "mobile", poster: 1, ...(foco === undefined ? {} : { foco }) }] });
  let r = run([entry(undefined)]); let [R, G, B] = await mobileColor(r.man);
  assert.ok(B > 180 && R < 80 && G < 80, `sin foco: al centro (azul) ${[R, G, B]}`);
  r = run([entry(0)]); [R, G, B] = await mobileColor(r.man);
  assert.ok(R > 180 && B < 80, `foco 0: la franja izquierda (roja) ${[R, G, B]}`);
  assert.match(r.log, /1 versiones generadas, 1 reusadas/, "el de escritorio no se toca");
  r = run([entry(100)]); [R, G, B] = await mobileColor(r.man);
  assert.ok(G > 100 && R < 80 && B < 80, `foco 100: la franja derecha (verde) ${[R, G, B]}`);
  assert.equal(r.man.videos[`${F}-hero-mobile`].foco, 100);
});
