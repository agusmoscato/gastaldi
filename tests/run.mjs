#!/usr/bin/env node
/**
 * npm run test:e2e
 * 1) Fase "base": build estático real (sin medios) → php -S → suite.
 * 2) Fase "media": genera medios de prueba (fotos + videos), corre `npm run media`, rebuild → suite completa (galería, swipe, hero).
 *    Al terminar borra los medios de prueba y deja el sitio como estaba.
 * Opciones: E2E_BROWSERS=chromium,firefox,webkit (por defecto solo chromium)   E2E_MEDIA=0 para saltear la fase media.
 */
import { spawn, execSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, readdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import ffmpeg from "ffmpeg-static";

const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
const T = join(ROOT, "tests"), DATA = join(T, ".tmp"), RAW = join(ROOT, "media-raw");
const PORT = 3290, BASE = `http://127.0.0.1:${PORT}`;
const sh = (c) => execSync(c, { cwd: ROOT, stdio: "inherit" });
const browsers = (process.env.E2E_BROWSERS ?? "chromium").split(",");

function startServer() {
  rmSync(DATA, { recursive: true, force: true }); mkdirSync(DATA, { recursive: true });
  const p = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", join(ROOT, "out"), join(T, "router.php")], { env: { ...process.env, GASTALDI_CONFIG: join(T, "config.test.php") }, stdio: "ignore" });
  return new Promise((ok) => setTimeout(() => ok(p), 1200));
}
function suite(phase, browser) {
  const r = spawnSync(process.execPath, ["--test", "--test-concurrency=1", "--test-timeout=150000", join(T, "suite.mjs")], { cwd: ROOT, stdio: "inherit", env: { ...process.env, BASE, PHASE: phase, BROWSER: browser, MAILS: join(DATA, "mails.log"), DATA } });
  return r.status === 0;
}
const realMedia = () => ["fotos", "video", "logo"].some((d) => existsSync(join(RAW, d)) && readdirSync(join(RAW, d), { recursive: true }).some((f) => !String(f).includes(".gitkeep") && /\.[a-z0-9]+$/i.test(String(f))));

let ok = true;
// ---- Fase base
if (!process.env.E2E_SKIP_BUILD) sh("npm run build");
let srv = await startServer();
for (const b of browsers) { console.log(`\n=== FASE base · ${b} ===`); ok = suite("base", b) && ok; }
srv.kill();

// ---- Videos del panel (pipeline de publicación, sin servidor)
{ console.log("\n=== Videos del panel ==="); const r = spawnSync(process.execPath, ["--test", "--test-timeout=900000", join(T, "video.test.mjs")], { cwd: ROOT, stdio: "inherit" }); ok = r.status === 0 && ok; }

// ---- Fase panel (/admin): servidor propio, carpeta privada vacía y config de prueba aparte
{
  const PPORT = 3291, PDATA = join(DATA, "panel"); mkdirSync(PDATA, { recursive: true });
  const PRIV = join(DATA, "priv"); rmSync(PRIV, { recursive: true, force: true }); cpSync(join(ROOT, "panel-app"), join(PRIV, "app"), { recursive: true }); cpSync(join(ROOT, "content/data"), join(PRIV, "app/seed"), { recursive: true }); cpSync(join(ROOT, "content/media.generated.json"), join(PRIV, "app/seed/media.generated.json"));   // como en el servidor: código fuera de la web
  const penv = { ...process.env, GASTALDI_CONFIG: join(T, "config.panel.php"), PANEL_DATA: PDATA, PANEL_PORT: String(PPORT), GASTALDI_PRIVATE: PRIV, GASTALDI_WEB: join(ROOT, "out") };
  const psrv = spawn("php", ["-S", `127.0.0.1:${PPORT}`, "-t", join(ROOT, "out"), join(T, "router.php")], { env: penv, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 1200));
  console.log("\n=== FASE panel ===");
  const r = spawnSync(process.execPath, ["--test", "--test-concurrency=1", "--test-timeout=900000", join(T, "panel.test.mjs")], { cwd: ROOT, stdio: "inherit", env: { ...penv, BASE: `http://127.0.0.1:${PPORT}`, ROOT } });
  ok = r.status === 0 && ok; psrv.kill();
}

// ---- Fase media
if (process.env.E2E_MEDIA !== "0") {
  if (realMedia()) { console.log("\n⚠ media-raw tiene archivos reales: no genero medios de prueba para no pisarlos. Fase media omitida."); }
  else {
    const mk = (dir) => mkdirSync(join(RAW, dir), { recursive: true });
    mk("fotos/galeria"); mk("fotos/dron"); mk("video/hero");
    for (let i = 1; i <= 4; i++) await sharp({ create: { width: 1600, height: 1000, channels: 3, background: { r: 60 + i * 30, g: 90, b: 70 } } }).jpeg().toFile(join(RAW, `fotos/galeria/prueba-${i}.jpg`));
    await sharp({ create: { width: 2400, height: 1000, channels: 3, background: { r: 40, g: 80, b: 120 } } }).jpeg().toFile(join(RAW, "fotos/dron/dron.jpg"));
    for (const [n, size] of [["horizontal", "1280x720"], ["vertical", "720x1280"]]) execSync(`"${ffmpeg}" -y -f lavfi -i testsrc2=size=${size}:rate=30 -t 6 -pix_fmt yuv420p "${join(RAW, "video/hero", n + ".mp4")}"`, { stdio: "ignore" });
    try {
      sh("npm run media"); sh("npm run build");
      srv = await startServer();
      for (const b of browsers) { console.log(`\n=== FASE media · ${b} ===`); ok = suite("media", b) && ok; }
      srv.kill();
    } finally {
      for (const d of ["fotos/galeria", "fotos/dron", "video/hero"]) rmSync(join(RAW, d), { recursive: true, force: true });
      mkdirSync(join(RAW, "fotos/galeria"), { recursive: true }); mkdirSync(join(RAW, "fotos/dron"), { recursive: true }); mkdirSync(join(RAW, "video/hero"), { recursive: true });
      for (const d of ["fotos/galeria", "fotos/dron", "video/hero"]) writeFileSync(join(RAW, d, ".gitkeep"), "");
      sh("npm run media"); sh("npm run build");
    }
  }
}
rmSync(DATA, { recursive: true, force: true });
console.log(ok ? "\n✔ e2e OK" : "\n✘ e2e con fallas");
process.exit(ok ? 0 : 1);
