/**
 * Suite e2e (node:test + playwright-core). La lanza tests/run.mjs, que levanta `php -S` sobre /out.
 * Variables: BASE (url), PHASE (base|media), BROWSER (chromium|firefox|webkit), MAILS (ruta del log de mails), DATA (carpeta temporal).
 */
import { test, before, after } from "node:test";
// En la fase "media" solo se corren las pruebas que dependen de los medios (el resto ya corrió en la fase base).
const T = process.env.PHASE === "media" ? () => {} : test;
import assert from "node:assert/strict";
import { readFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright-core";

const BASE = process.env.BASE, PHASE = process.env.PHASE ?? "base", BR = process.env.BROWSER ?? "chromium";
const MAILS = process.env.MAILS, DATA = process.env.DATA;
const PAGES = ["/", "/nosotros/", "/productos/", "/mayoristas/", "/contacto/"];
const MEDIA_PAGES = ["/", "/nosotros/"];
const SIZES = [[360, 780], [390, 844], [768, 1024], [1280, 800], [1920, 1080]];
const MEDIA_SIZES = [[390, 844], [1280, 800]];
const chromium_only = BR === "chromium" ? {} : { skip: "solo Chromium (CDP)" };
let browser;

before(async () => {
  const eng = { chromium, firefox, webkit }[BR];
  browser = await eng.launch(BR === "chromium" ? { channel: "chrome" } : {});
});
after(async () => { await browser?.close(); });

async function open(path, { w = 1280, h = 800, touch = false, mobile = false, clock, reduce, noMaps = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: mobile && BR !== "firefox", reducedMotion: reduce ? "reduce" : "no-preference", locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires" });
  const page = await ctx.newPage();
  const problems = [];
  if (noMaps) await page.route(/google|gstatic/, (r) => r.abort());   // el mapa no es lo que se prueba y satura una máquina lenta
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/favicon/.test(m.text())) problems.push(`console.${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => { if (!/google|gstatic|googletagmanager|favicon/.test(r.url())) problems.push(`requestfailed: ${r.url()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !/favicon|google/.test(r.url()) && !r.url().endsWith("/api/token.php")) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  if (clock) await page.clock.install({ time: new Date(clock) });
  if (path) await page.goto(BASE + path, { waitUntil: "load" });
  return { ctx, page, problems };
}

/** Escribe en un input React y espera el efecto; reintenta por si la hidratación todavía no terminó (WebKit es más lento). */
async function typeUntil(page, sel, value, cond, arg) {
  for (let i = 0; i < 6; i++) {
    await page.fill(sel, ""); await page.fill(sel, value);
    try { await page.waitForFunction(cond, arg, { timeout: 2500 }); return; } catch {}
  }
  throw new Error(`"${value}" no produjo el filtrado esperado`);
}
const resetServerState = () => { for (const f of ["mails.log", "rate.json"]) rmSync(`${DATA}/${f}`, { force: true }); };
function readMails() {
  if (!existsSync(MAILS)) return [];
  return readFileSync(MAILS, "utf8").split("\r\n=====\r\n").filter((x) => x.trim()).map((raw) => {
    const [head, ...rest] = raw.split("\r\n\r\n"); const body = rest.join("\r\n\r\n");
    const get = (n) => (head.match(new RegExp(`^${n}: (.*(?:\\r\\n .*)*)$`, "mi")) ?? [])[1] ?? "";
    const dec = (s) => s.replace(/\r\n /g, "").replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, b) => Buffer.from(b, "base64").toString("utf8"));
    const parts = [...body.matchAll(/Content-Type: text\/(plain|html); charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/g)].map((m) => [m[1], Buffer.from(m[2].replace(/\s/g, ""), "base64").toString("utf8")]);
    return { to: get("To"), subject: dec(get("Subject")), from: dec(get("From")), replyTo: get("Reply-To"), ctype: get("Content-Type"), text: parts.find((p) => p[0] === "plain")?.[1] ?? "", html: parts.find((p) => p[0] === "html")?.[1] ?? "" };
  });
}
const H = { "Content-Type": "application/json", Origin: new URL(BASE ?? "http://x").origin };
async function token(wait = true) {
  const j = await (await fetch(`${BASE}/api/token.php`, { headers: { Origin: H.Origin } })).json();
  if (wait) await new Promise((r) => setTimeout(r, 3100));
  return { _t: j.t, _s: j.s };
}
const post = (ep, body, headers = H) => fetch(`${BASE}/api/${ep}.php`, { method: "POST", headers, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const okContacto = { nombre: "Ana Pérez", telefono: "+54 9 2325 11-2233", email: "ana@example.com", rubro: "Chapas", mensaje: "Necesito 20 chapas acanaladas para un techo." };

/* ------------------------------ Páginas ------------------------------ */
for (const p of PAGES) {
  T(`[${BR}] ${p} carga sin errores de consola ni CSP, sin scroll horizontal (5 tamaños)`, async () => {
    for (const [w, h] of SIZES) {
      const { ctx, page, problems } = await open(p, { w, h, touch: w < 800 });
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); });
      await page.waitForTimeout(300);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 1, `${p} @${w}: scroll horizontal de ${over}px`);
      assert.deepEqual(problems, [], `${p} @${w}`);
      await ctx.close();
    }
  });
}

T(`[${BR}] 404 propia con buscador de rubros y WhatsApp`, async () => {
  const { ctx, page } = await open(null);
  const res = await page.goto(BASE + "/no-existe/");
  assert.equal(res.status(), 404);
  assert.match(await page.locator("h1").innerText(), /no existe/i);
  await page.fill("#buscar-rubro", "chapa");
  assert.ok((await page.locator("ul[aria-live] a").count()) >= 1);
  assert.ok((await page.locator('a[href^="https://wa.me/"]').count()) >= 1);
  await ctx.close();
});

T(`[${BR}] enlaces internos responden y no hay imágenes rotas`, async () => {
  const seen = new Set();
  const { ctx, page } = await open(null);
  for (const p of PAGES) {
    await page.goto(BASE + p, { waitUntil: "load" });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } });
    await page.waitForTimeout(400);
    const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.href));
    for (const h of hrefs) { const u = new URL(h); if (u.origin === new URL(BASE).origin) seen.add(u.pathname); }
    const broken = await page.$$eval("img", (ims) => ims.filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).map((i) => i.currentSrc));
    assert.deepEqual(broken, [], `imágenes rotas en ${p}`);
  }
  for (const path of seen) { const r = await fetch(BASE + path); assert.equal(r.status, 200, `${path} → ${r.status}`); }
  assert.ok(seen.size >= 5);
  await ctx.close();
});

/* ------------------------------ WhatsApp ------------------------------ */
T(`[${BR}] botones de WhatsApp: número correcto y mensaje armado`, async () => {
  const { ctx, page } = await open("/productos/");
  const links = await page.$$eval('a[href*="wa.me"]', (as) => as.map((a) => a.href));
  assert.ok(links.length > 20);
  for (const l of links) { const u = new URL(l); assert.match(u.pathname, /^\/(5492325688268|5492325689568)$/); assert.ok((u.searchParams.get("text") ?? "").length > 10, l); }
  const prod = decodeURIComponent(await page.locator("#chapas ul li a[href*=wa\\.me]").first().getAttribute("href"));
  assert.match(prod, /Hola, quiero consultar por: .+ \(Chapas\)\. Cantidad: __ · Entrega en: __/);
  await page.locator("button[aria-label^='WhatsApp']").click();
  const lines = await page.$$eval('[role="dialog"][aria-label*="WhatsApp"] a', (as) => as.map((a) => a.href.split("?")[0]));
  assert.deepEqual(lines, ["https://wa.me/5492325688268", "https://wa.me/5492325689568"]);
  await ctx.close();
});

/* ------------------------------ Buscador y chips ------------------------------ */
T(`[${BR}] buscador y chips filtran bien`, async () => {
  const { ctx, page } = await open("/productos/", { reduce: true });
  assert.equal(await page.locator("main section[id][aria-labelledby]").count(), 16);
  assert.equal(await page.locator("nav[aria-label=Rubros] a").count(), 16);
  await typeUntil(page, "#buscar", "chapa", () => document.querySelectorAll("main section[id][aria-labelledby]").length < 16);
  const ids = await page.$$eval("main section[id][aria-labelledby]", (s) => s.map((x) => x.id));
  assert.ok(ids.includes("chapas") && ids.length < 16, ids.join());
  await typeUntil(page, "#buscar", "zzzzqq", () => document.querySelectorAll("main section[id][aria-labelledby]").length === 0);
  assert.match(await page.locator("main").innerText(), /no encontramos/i);
  await page.fill("#buscar", "");
  await page.waitForFunction(() => document.querySelectorAll("main section[id][aria-labelledby]").length === 16);
  assert.equal(await page.locator("main section[id][aria-labelledby]").count(), 16);
  await page.locator("nav[aria-label=Rubros] a", { hasText: "Melamina" }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator("nav[aria-label=Rubros] a[aria-current=true]").innerText(), "Melamina");
  await ctx.close();
});

/* ------------------------------ Formularios ------------------------------ */
T(`[${BR}] formulario de contacto (UI): errores por campo, tiempo mínimo y envío válido`, async () => {
  resetServerState();
  const { ctx, page, problems } = await open("/contacto/", { reduce: true, noMaps: true });
  const f = page.locator("form");
  await f.locator('[name=nombre]').fill("Ana Pérez");
  await f.locator('[name=telefono]').fill("abc");           // el navegador no valida tel; el servidor sí
  await f.locator('[name=email]').fill("ana@example.com");
  await f.locator('[name=mensaje]').fill("Consulta de prueba para chapas");
  await page.waitForTimeout(3300);
  await f.locator('button[type=submit]').click();
  await page.locator("#contact-telefono-e").waitFor();
  assert.match(await page.locator("#contact-telefono-e").innerText(), /teléfono válido/i);
  assert.equal(await page.locator('[name=telefono]').getAttribute("aria-invalid"), "true");
  assert.equal(readMails().length, 0);
  // Envío válido
  await f.locator('[name=telefono]').fill("2325 688268");
  await f.locator('button[type=submit]').click();
  await page.getByText("¡Mensaje enviado!").waitFor();
  const mails = readMails();
  assert.equal(mails.length, 2, "mail a la empresa + confirmación");
  assert.match(mails[0].subject, /^Nueva consulta web — General — Ana Pérez$/);
  assert.equal(mails[0].replyTo, "ana@example.com");
  assert.match(mails[0].from, /web@egastaldi\.com\.ar/);
  assert.match(mails[0].ctype, /multipart\/alternative/);
  assert.match(mails[0].html, /<table/); assert.match(mails[0].text, /Teléfono:\n2325 688268/); assert.match(mails[0].html, /hora de Argentina/);
  assert.match(mails[1].subject, /^Recibimos tu consulta/); assert.equal(mails[1].to, "ana@example.com");
  assert.match(mails[1].html, /68-8268/); assert.match(mails[1].html, /68-9568/);
  assert.deepEqual(problems.filter((x) => !/HTTP 400|status of 400/.test(x)), []);
  await ctx.close();
});

T(`[${BR}] trampa de tiempo: un envío en menos de 3 s se descarta en silencio`, async () => {
  resetServerState();
  const { ctx, page } = await open(null, { reduce: true, noMaps: true });
  let ok = false;
  for (let intento = 0; intento < 4 && !ok; intento++) {   // si la máquina está lenta y pasaron >2 s, reintentar
    resetServerState();
    const tok = page.waitForResponse((r) => r.url().endsWith("/api/token.php"));
    await page.goto(BASE + "/contacto/");
    await tok; const t0 = Date.now();
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      const form = document.querySelector("form");
      for (const [n, v] of Object.entries({ nombre: "Bot Rápido", telefono: "2325688268", email: "bot@example.com", mensaje: "mensaje enviado muy rápido" })) form.querySelector(`[name=${n}]`).value = v;
      form.requestSubmit();
    });
    ok = Date.now() - t0 < 2000;
    await page.getByText("¡Mensaje enviado!").waitFor();   // el bot no se entera
  }
  assert.ok(ok, "no se pudo enviar en menos de 2 s tras el token (máquina muy lenta)");
  assert.deepEqual(readMails().map((m) => m.subject), []);
  await ctx.close();
});

T(`[${BR}] formulario mayorista (UI)`, async () => {
  resetServerState();
  const { ctx, page } = await open("/mayoristas/", { reduce: true, noMaps: true });
  const f = page.locator("form");
  await f.locator('[name=nombre]').fill("Luis Gómez"); await f.locator('[name=empresa]').fill("Constructora Ñandú SA");
  await f.locator('[name=telefono]').fill("2325 11-2233"); await f.locator('[name=email]').fill("luis@constructora.com");
  await f.locator('[name=localidad]').fill("San Andrés de Giles"); await f.locator('[name=rubro]').selectOption({ label: "Hierros y mallas" });
  await f.locator('[name=pedido]').fill("200 barras de hierro del 8 y 50 mallas.");
  await page.waitForTimeout(3300);
  await f.locator('button[type=submit]').click();
  await page.getByText("¡Mensaje enviado!").waitFor();
  const m = readMails()[0];
  assert.equal(m.subject, "Cotización mayorista — Constructora Ñandú SA");
  assert.match(m.html, /Hierros y mallas/);
  await ctx.close();
});

T("API: método, origen, validación, inyección, HTML escapado, honeypot, links y límite 429", async () => {
  resetServerState();
  // 405
  const get = await fetch(`${BASE}/api/contacto.php`, { headers: { Origin: H.Origin } });
  assert.equal(get.status, 405); assert.equal((await get.json()).ok, false);
  // 403 origen ajeno (y sin Origin)
  assert.equal((await post("contacto", { ...okContacto, ...(await token(false)) }, { ...H, Origin: "https://malo.example" })).status, 403);
  assert.equal((await fetch(`${BASE}/api/contacto.php`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 403);
  // 400 token inválido / ausente
  assert.equal((await post("contacto", { ...okContacto, _t: "1", _s: "x" })).status, 400);
  // 400 validación por campo
  let t = await token();
  let r = await post("contacto", { ...okContacto, ...t, nombre: "A", email: "no-es-mail", rubro: "Inventado", mensaje: "x", telefono: "abc" });
  assert.equal(r.status, 400); assert.deepEqual(Object.keys(r.json.errors).sort(), ["email", "mensaje", "nombre", "rubro", "telefono"]);
  // header injection
  t = await token(false); await new Promise((x) => setTimeout(x, 3100));
  r = await post("contacto", { ...okContacto, ...t, nombre: "Ana\r\nBcc: victima@example.com" });
  assert.equal(r.status, 400); assert.ok(r.json.errors.nombre);
  r = await post("contacto", { ...okContacto, ...t, email: "a@example.com\r\nBcc: x@y.com" });
  assert.equal(r.status, 400); assert.ok(r.json.errors.email);
  assert.equal(readMails().length, 0);
  // HTML escapado
  r = await post("contacto", { ...okContacto, ...t, nombre: "<script>alert(1)</script> Eve", mensaje: "<img src=x onerror=alert(1)> hola mundo" });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const m = readMails()[0];
  assert.ok(!m.html.includes("<script>") && !m.html.includes("<img src=x"), "HTML sin escapar");
  assert.ok(m.html.includes("&lt;script&gt;"));
  // honeypot y links: éxito simulado, sin mail
  const before = readMails().length;
  assert.equal((await post("contacto", { ...okContacto, ...t, website: "http://spam" })).json.ok, true);
  assert.equal((await post("contacto", { ...okContacto, ...t, mensaje: "http://a.com http://b.com http://c.com http://d.com" })).json.ok, true);
  assert.equal(readMails().length, before);
  // Rate limit: 5 por hora por IP (ya hubo 1)
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await post("contacto", { ...okContacto, ...t })).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 429]);
  assert.equal(readMails().filter((x) => /Nueva consulta/.test(x.subject)).length, 5);
  assert.equal(readMails().length, 10, "5 consultas + 5 confirmaciones");
  resetServerState();
});

T("servidor: _lib, archivos ocultos y logs bloqueados; headers de seguridad presentes", async () => {
  for (const p of ["/api/_lib/mailer.php", "/api/_lib/site.php", "/.htaccess", "/README.md"]) assert.equal((await fetch(BASE + p)).status, 403, p);
  const r = await fetch(BASE + "/");
  for (const h of ["content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy"]) assert.ok(r.headers.get(h), h);
  const csp = r.headers.get("content-security-policy");
  assert.match(csp, /frame-src[^;]*google\.com/); assert.match(csp, /object-src 'none'/);
  // Nada sensible en el JavaScript del cliente
  const html = await r.text();
  const js = (await Promise.all([...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => fetch(BASE + m[1]).then((x) => x.text())))).join("\n");
  assert.ok(!/hmac_secret|ventas@egastaldi|web@egastaldi|mail_to/.test(html + js), "datos privados en el bundle");
});

/* ------------------------------ Aviso de vacaciones ------------------------------ */
const AVISO = '[role=region][aria-label=Aviso]';
/** Suma de layout shifts sin interacción (CLS) desde que empieza a cargar la página. */
/**
 * Layout shifts sin interacción desde que empieza a cargar. Se separan los que mueven algo fuera del <header> (aviso, portada,
 * contenido: tienen que dar 0) de los del menú de escritorio, que se corre 1–2 px en horizontal cuando llega la fuente del texto (≈0,0001).
 */
const medirCls = (page) => page.addInitScript(() => { window.__cls = 0; window.__clsHdr = 0; window.__clsSrc = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) {
  const fuera = e.sources.some((x) => !x.node?.closest?.("header"));
  if (fuera) { window.__cls += e.value; window.__clsSrc.push(e.sources.map((x) => `${x.node?.nodeName}.${String(x.node?.className ?? "").slice(0, 50)} y${Math.round(x.previousRect.y)}→${Math.round(x.currentRect.y)} h${Math.round(x.previousRect.height)}→${Math.round(x.currentRect.height)}`).join(" | ")); } else window.__clsHdr += e.value;
} }).observe({ type: "layout-shift", buffered: true }); } catch {} });
const cls = async (page) => { const [v, h, src] = await page.evaluate(() => [window.__cls, window.__clsHdr, window.__clsSrc]); assert.equal(v, 0, `CLS ${v}: ${src.join(" ; ")}`); assert.ok(h < 0.001, `menú del header: ${h}`); };
/** Simula un build hecho fuera del rango de fechas (el HTML trae el aviso oculto). */
const buildFueraDeRango = (page) => page.route((u) => u.pathname === "/", async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('data-b="1"', 'data-b="0"') }); });
for (const [fecha, visible] of [["2026-12-19T12:00:00-03:00", false], ["2026-12-20T00:30:00-03:00", true], ["2027-01-15T23:30:00-03:00", true], ["2027-01-16T00:30:00-03:00", false]]) {
  for (const fuera of [false, true]) {
    T(`[${BR}] aviso de vacaciones ${visible ? "visible" : "oculto"} el ${fecha}${fuera ? " (build fuera del rango)" : ""}, sin mover el contenido`, async () => {
      const { ctx, page, problems } = await open(null, { clock: fecha });
      await medirCls(page); if (fuera) await buildFueraDeRango(page);
      await page.goto(BASE + "/", { waitUntil: "load" }); await page.waitForTimeout(600);
      assert.equal(await page.locator(AVISO).isVisible(), visible);
      if (BR === "chromium") await cls(page);
      assert.deepEqual(problems, []);
      await ctx.close();
    });
  }
}
T(`[${BR}] aviso de vacaciones: sale en el HTML estático, se cierra, queda cerrado al recargar y vuelve si cambia el texto`, async () => {
  const html = await (await fetch(BASE + "/")).text();
  assert.match(html, /<div id="aviso" role="region" aria-label="Aviso" data-b="[01]"/, "el aviso viene en el HTML");
  assert.ok(html.indexOf('id="aviso"') < html.indexOf("<header"), "va arriba del header");
  const { ctx, page } = await open(null, { clock: "2026-12-28T10:00:00-03:00" });
  await medirCls(page);
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.getByRole("button", { name: "Cerrar aviso" }).click();
  await page.locator(AVISO).waitFor({ state: "hidden" });
  await page.reload({ waitUntil: "load" }); await page.waitForTimeout(400);
  assert.equal(await page.locator(AVISO).isVisible(), false, "sigue cerrado");
  if (BR === "chromium") await cls(page);
  await page.evaluate(() => localStorage.setItem("aviso-cerrado", "otro texto viejo"));
  await page.reload({ waitUntil: "load" });
  assert.equal(await page.locator(AVISO).isVisible(), true, "un aviso nuevo se vuelve a mostrar");
  await ctx.close();
});
T(`[chromium] Inicio en el celular con el aviso visible: CLS 0 (también el header)`, chromium_only, async () => {
  const { ctx, page, problems } = await open(null, { w: 412, h: 823, touch: true, mobile: true, clock: "2026-12-28T10:00:00-03:00" });
  await medirCls(page);
  await page.goto(BASE + "/", { waitUntil: "load" }); await page.waitForTimeout(1500);
  assert.equal(await page.locator(AVISO).isVisible(), true);
  assert.deepEqual(await page.evaluate(() => [window.__cls, window.__clsHdr]), [0, 0], (await page.evaluate(() => window.__clsSrc)).join(" ; "));
  assert.deepEqual(problems, []);
  await ctx.close();
});
/* ------------------------------ Fuente de los títulos ------------------------------ */
T(`[${BR}] las fuentes (Archivo en títulos, Hanken Grotesk en el texto) van precargadas en el HTML, con swap y respaldo ajustado`, async () => {
  const html = await (await fetch(BASE + "/productos/")).text();
  assert.match(html, /<link rel="preload" href="\/fonts\/archivo-latin-v1\.woff2" as="font" crossorigin="" type="font\/woff2"/);
  assert.match(html, /<link rel="preload" href="\/fonts\/hanken-grotesk-latin-v1\.woff2" as="font" crossorigin="" type="font\/woff2"/, "el texto (Hanken Grotesk) también va precargado");
  assert.ok(!/_next\/static\/media\/[^"]+\.woff2/.test(html), "ninguna fuente sale de next/font");
  const css = (await Promise.all([...html.matchAll(/href="(\/_next\/static\/css\/[^"]+\.css)"/g)].map(async ([, u]) => (await fetch(BASE + u)).text()))).join("");
  assert.match(css, /font-family:Archivo;[^}]*font-display:swap;src:url\(\/fonts\/archivo-latin-v1\.woff2\)/);
  assert.match(css, /font-family:Archivo Respaldo;[^}]*size-adjust:/);
  assert.equal((await fetch(BASE + "/fonts/archivo-latin-v1.woff2")).status, 200);
  assert.match(css, /font-family:Hanken Grotesk;[^}]*font-display:swap;src:url\(\/fonts\/hanken-grotesk-latin-v1\.woff2\)/);
  assert.equal((await fetch(BASE + "/fonts/hanken-grotesk-latin-v1.woff2")).status, 200);
});
// Archivo llega tarde (red lenta): los títulos se ven primero con el respaldo medido y al cambiar no se mueve nada.
for (const [vista, opts] of [["celular", { w: 412, h: 823, touch: true, mobile: true }], ["escritorio", { w: 1350, h: 940 }]]) {
  T(`[chromium] Archivo llega 1,5 s tarde (${vista}): termina en Archivo y CLS 0 en Inicio, Productos, Nosotros, Contacto y Mayoristas`, chromium_only, async () => {
    for (const path of ["/", "/productos/", "/nosotros/", "/contacto/", "/mayoristas/"]) {
      const { ctx, page, problems } = await open(null, { ...opts, clock: "2026-12-28T10:00:00-03:00", noMaps: true });
      let pedida = 0;
      await page.route("**/fonts/archivo-latin-v1.woff2", async (r) => { pedida++; await new Promise((s) => setTimeout(s, 1500)); r.continue(); });
      await medirCls(page);
      await page.goto(BASE + path, { waitUntil: "domcontentloaded" });   // "load" espera a la precarga
      const antes = await page.evaluate(() => document.fonts.check('800 40px "Archivo"'));
      await page.waitForFunction(() => document.fonts.check('800 40px "Archivo"'), null, { timeout: 8000 }); await page.waitForTimeout(500);
      assert.equal(antes, false, `${path}: la fuente todavía no había llegado al cargar`);
      assert.equal(pedida, 1, `${path}: se pide una sola vez (precarga + @font-face)`);
      try { await cls(page); } catch (e) { e.message = `${path}: ${e.message}`; throw e; }
      assert.deepEqual(problems, []);
      await ctx.close();
    }
  });
}
T(`[${BR}] aviso de vacaciones sin JavaScript: se ve según la fecha del build`, async () => {
  const ctx = await browser.newContext({ javaScriptEnabled: false }); const page = await ctx.newPage();
  await page.goto(BASE + "/");
  const b = await page.locator(AVISO).getAttribute("data-b");
  assert.equal(await page.locator(AVISO).isVisible(), b === "1");
  await ctx.close();
});

/* ------------------------------ SEO ------------------------------ */
T(`[${BR}] SEO: un h1, title/description, canonical, OG, JSON-LD`, async () => {
  const { ctx, page } = await open(null);
  const titles = new Set(), descs = new Set();
  for (const p of PAGES) {
    await page.goto(BASE + p);
    assert.equal(await page.locator("html").getAttribute("lang"), "es-AR");
    assert.equal(await page.locator("h1").count(), 1, `h1 en ${p}`);
    const title = await page.title(); const desc = await page.locator('meta[name=description]').getAttribute("content");
    assert.ok(title.length >= 50 && title.length <= 63, `title ${p}: ${title.length}`);
    assert.ok(desc.length >= 140 && desc.length <= 160, `description ${p}: ${desc.length}`);
    titles.add(title); descs.add(desc);
    assert.match(await page.locator('link[rel=canonical]').getAttribute("href"), /^https:\/\/egastaldi\.com\.ar\//);
    assert.match(await page.locator('meta[property="og:image"]').getAttribute("content"), /\.(png|jpg)$/);
    assert.ok(await page.locator('meta[name="twitter:card"]').count());
    const ld = (await page.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => JSON.parse(x.textContent)))).flatMap((x) => x["@graph"] ?? [x]);
    const types = ld.flatMap((x) => [x["@type"]].flat());
    assert.ok(types.includes("HardwareStore") && types.includes("WebSite"), p);
    assert.ok(!types.includes("Product") && !types.includes("Offer"), "sin Product/Offer");
    const store = ld.find((x) => [x["@type"]].flat().includes("HardwareStore"));
    assert.equal(store.address.streetAddress, "Ruta 7 km 98"); assert.equal(store.telephone.length, 2);
    if (p !== "/") assert.ok(types.includes("BreadcrumbList"), `breadcrumb ${p}`);
    if (p === "/productos/") assert.ok(types.includes("ItemList"));
    if (p === "/contacto/") assert.equal(ld.find((x) => x["@type"] === "FAQPage").mainEntity.length, 5);
  }
  assert.equal(titles.size, 5); assert.equal(descs.size, 5);
  await page.goto(BASE + "/productos/");
  assert.equal(await page.locator("#corte-laser").count(), 1);
  assert.ok((await page.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => x.textContent))).some((t) => t.includes('"Service"')));
  // rubros: ancla + h2 + párrafo con rubro y zona
  const first = page.locator("#molduras-y-terminaciones");
  assert.match(await first.locator("h2").first().innerText(), /molduras/i); assert.match(await first.innerText(), /San Andrés de Giles/);
  const sm = await (await fetch(BASE + "/sitemap.xml")).text(); assert.equal((sm.match(/<loc>/g) ?? []).length, 5);
  assert.match(await (await fetch(BASE + "/robots.txt")).text(), /Sitemap: https:\/\/egastaldi\.com\.ar\/sitemap\.xml/);
  await ctx.close();
});

T(`[${BR}] datos del negocio idénticos (dirección y teléfonos) en footer, contacto y JSON-LD`, async () => {
  const { ctx, page } = await open("/contacto/");
  const txt = await page.locator("body").innerText();
  assert.ok((txt.match(/Ruta 7 km 98/g) ?? []).length >= 2);
  assert.ok(txt.includes("+54 9 2325 68-8268") && txt.includes("+54 9 2325 68-9568"));
  await ctx.close();
});

/* ------------------------------ Lista de consulta (etapa 7) ------------------------------ */
const EJEMPLO = `Hola Gastaldi! Quiero consultar por estos productos:

1. Placa de yeso estándar — Construcción en seco — Cant: 20
2. Chapa acanalada — Chapas — Cant: 15 — Medida: C25 x 6 m
3. Otro (Aislantes): lana de vidrio para techo 50 m²

Nombre: Juan
Localidad: San Andrés de Giles
Entrega: envío a obra — Ruta 41 km 5
Comentario: lo necesito para la semana que viene

Enviado desde egastaldi.com.ar`;
const card = (page, nombre) => page.locator(`li:has(h3:text-is("${nombre}"))`);
/** Abre el formulario de agregar (reintenta hasta que React hidrató) y agrega. */
async function agregar(page, scope, abrir, { cant, medida, texto } = {}) {
  const btn = scope.getByRole("button", { name: abrir });
  for (let i = 0; i < 20 && !(await scope.locator("form.lista-form").count()); i++) { await btn.click(); await page.waitForTimeout(150); }
  const f = scope.locator("form.lista-form");
  if (texto) await f.locator("input").first().fill(texto);
  if (cant) await f.getByRole("textbox", { name: "Cantidad" }).fill(String(cant));
  if (medida) await f.getByLabel(/Medida o detalle/).fill(medida);
  await f.getByRole("button", { name: "Agregar", exact: true }).click();
  await scope.getByRole("button", { name: /Agregado a tu consulta/ }).waitFor();
}
async function armarEjemplo(page) {
  await agregar(page, card(page, "Placa de yeso estándar"), "+ Agregar a mi consulta", { cant: 20 });
  await agregar(page, card(page, "Chapa acanalada"), "+ Agregar a mi consulta", { cant: 15, medida: "C25 x 6 m" });
  await agregar(page, page.locator("section#aislantes"), /Agregar otro producto de aislantes/, { texto: "lana de vidrio para techo 50 m²" });
}
async function abrirLista(page) { await page.getByRole("button", { name: /^Ver mi consulta/ }).click(); const d = page.getByRole("dialog", { name: /Mi consulta/ }); await d.waitFor(); return d; }
async function datosEjemplo(d) {
  await d.getByLabel("Nombre").fill("Juan"); await d.getByLabel("Localidad").fill("San Andrés de Giles");
  await d.getByLabel("Envío a obra").check(); await d.getByLabel("Dirección o zona").fill("Ruta 41 km 5");
  await d.getByLabel("Comentario").fill("lo necesito para la semana que viene");
}
const hrefTexto = (href) => decodeURIComponent(new URL(href).searchParams.get("text") ?? "");

T(`[${BR}] lista de consulta: agregar, cambiar cantidad, quitar, persistencia al recargar y mensaje idéntico al ejemplo`, async () => {
  const { ctx, page, problems } = await open("/productos/");
  await page.addInitScript(() => { window.__ev = []; window.gtag = (...a) => window.__ev.push(a); });
  await page.reload({ waitUntil: "load" });
  await armarEjemplo(page);
  assert.match(await page.locator("#lista-btn").getAttribute("aria-label"), /3 productos/);
  assert.match(await page.locator('[role="status"][aria-live="polite"]').innerText(), /Agregaste 1 × lana de vidrio para techo 50 m² a tu consulta\. Tenés 3 productos/);
  // el flotante no tapa al de WhatsApp
  const fb = await page.getByRole("button", { name: /^Ver mi consulta/ }).boundingBox(), wb = await page.getByRole("button", { name: "WhatsApp: elegir línea" }).boundingBox();
  assert.ok(fb.x + fb.width <= wb.x || fb.y + fb.height <= wb.y, `se superponen: ${JSON.stringify([fb, wb])}`);
  // el drawer se descarga recién al abrir: antes no hay ningún chunk con el cajón
  const d = await abrirLista(page);
  await datosEjemplo(d);
  await d.getByRole("button", { name: "Enviar consulta por WhatsApp" }).click();
  assert.equal(await d.locator("pre[data-mensaje]").innerText(), EJEMPLO, "vista previa");
  const href = await d.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href");
  assert.ok(href.startsWith("https://wa.me/5492325688268?text="), href); assert.equal(hrefTexto(href), EJEMPLO, "mensaje del link");
  assert.ok(!/[\n ]/.test(href), "codificado para wa.me");
  // nunca vacía sola: después de enviar pregunta
  await page.context().route(/wa\.me/, (r) => r.fulfill({ status: 200, body: "ok" }));
  const [pop] = await Promise.all([page.waitForEvent("popup"), d.getByRole("link", { name: "Enviar por WhatsApp" }).click()]); await pop.close();
  await d.getByRole("heading", { name: "¿Vaciar la lista?" }).waitFor();
  await d.getByRole("button", { name: "No, dejarla" }).click();
  assert.equal(await d.getByRole("list", { name: "Productos de tu consulta" }).locator("> li").count(), 3);
  // cantidad +/− y quitar
  const chapa = d.locator("li", { hasText: "Chapa acanalada" });
  await chapa.getByRole("button", { name: "Uno más" }).click(); await chapa.getByRole("button", { name: "Uno más" }).click(); await chapa.getByRole("button", { name: "Uno menos" }).click();
  assert.equal(await chapa.getByRole("textbox", { name: "Cantidad" }).inputValue(), "16");
  await d.getByRole("button", { name: "Quitar Placa de yeso estándar de la consulta" }).click();
  assert.equal(await d.getByRole("list", { name: "Productos de tu consulta" }).locator("> li").count(), 2);
  // persistencia: recargar mantiene ítems, cantidades y datos
  await page.reload({ waitUntil: "load" });
  await page.getByRole("button", { name: /^Ver mi consulta: 2 productos/ }).waitFor();
  const d2 = await abrirLista(page);
  assert.equal(await d2.locator("li", { hasText: "Chapa acanalada" }).getByRole("textbox", { name: "Cantidad" }).inputValue(), "16");
  assert.equal(await d2.getByLabel("Medida o detalle de Chapa acanalada").inputValue(), "C25 x 6 m");
  assert.equal(await d2.getByLabel("Nombre").inputValue(), "Juan");
  await d2.getByRole("button", { name: "Enviar consulta por WhatsApp" }).click();
  assert.equal(await d2.locator("pre[data-mensaje]").innerText(), EJEMPLO.replace(/1\. Placa.*\n/, "").replace("2. Chapa acanalada — Chapas — Cant: 15", "1. Chapa acanalada — Chapas — Cant: 16").replace("3. Otro", "2. Otro"));
  // eventos GA4 (el build de prueba no carga gtag; acá hay uno falso para verlos)
  const ev = await page.evaluate(() => window.__ev.map((a) => [a[1], a[2]]));
  assert.deepEqual(ev.filter((e) => e[0] === "view_list").map((e) => e[1].items), [2]);   // solo los de después de recargar
  // vence a los 7 días
  await page.evaluate(() => { const k = "gastaldi-lista", v = JSON.parse(localStorage.getItem(k)); v.t -= 8 * 864e5; localStorage.setItem(k, JSON.stringify(v)); });
  await page.reload({ waitUntil: "load" }); await page.waitForTimeout(800);
  assert.equal(await page.getByRole("button", { name: /^Ver mi consulta/ }).count(), 0);
  assert.match(await page.locator("#lista-btn").getAttribute("aria-label"), /vacía/);
  assert.equal(await page.evaluate(() => localStorage.getItem("gastaldi-lista")), null);
  assert.deepEqual(problems, []);
  await ctx.close();
});

T(`[${BR}] lista de consulta: eventos GA4 add_to_list, view_list, send_list_whatsapp y consult_now`, async () => {
  const { ctx, page } = await open(null);
  await page.addInitScript(() => { window.__ev = []; window.gtag = (...a) => window.__ev.push(a); });
  await page.context().route(/wa\.me/, (r) => r.fulfill({ status: 200, body: "ok" }));
  await page.goto(BASE + "/productos/", { waitUntil: "load" });
  await armarEjemplo(page);
  const d = await abrirLista(page);
  await d.getByRole("button", { name: "Enviar consulta por WhatsApp" }).click();
  const [pop] = await Promise.all([page.waitForEvent("popup"), d.getByRole("link", { name: "Enviar por WhatsApp" }).click()]); await pop.close();
  await page.keyboard.press("Escape");
  const [pop2] = await Promise.all([page.waitForEvent("popup"), card(page, "Chapa acanalada").getByRole("link", { name: "Consultar ahora" }).click()]); await pop2.close();
  const ev = await page.evaluate(() => window.__ev.filter((a) => a[0] === "event" && a[1] !== "whatsapp_click").map((a) => [a[1], a[2]]));
  assert.deepEqual(ev, [
    ["add_to_list", { rubro: "Construcción en seco", producto: "Placa de yeso estándar" }],
    ["add_to_list", { rubro: "Chapas", producto: "Chapa acanalada" }],
    ["add_to_list", { rubro: "Aislantes", producto: "otro" }],
    ["view_list", { items: 3 }],
    ["send_list_whatsapp", { items: 3 }],
    ["consult_now", { rubro: "Chapas", producto: "Chapa acanalada" }],
  ]);
  await ctx.close();
});

T(`[${BR}] lista de consulta: teclado (foco atrapado, Esc cierra y devuelve el foco) y avisos para lector de pantalla`, async () => {
  const { ctx, page } = await open("/productos/");
  await agregar(page, card(page, "Chapa acanalada"), "+ Agregar a mi consulta", { cant: 2 });
  await page.locator("#lista-btn").focus(); await page.keyboard.press("Enter");
  const d = page.getByRole("dialog", { name: /Mi consulta/ }); await d.waitFor();
  assert.equal(await d.getAttribute("aria-modal"), "true");
  await page.waitForFunction(() => document.activeElement?.tagName === "H2");
  for (let i = 0; i < 25; i++) { await page.keyboard.press(i % 3 ? "Tab" : "Shift+Tab"); assert.ok(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), `el foco salió del cajón (tecla ${i})`); }
  await page.keyboard.press("Escape");
  await d.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => document.activeElement?.id), "lista-btn", "el foco vuelve al botón que lo abrió");
  // quitar desde el teclado anuncia el cambio
  await page.keyboard.press("Enter"); await d.waitFor();
  await d.getByRole("button", { name: /^Quitar Chapa acanalada/ }).focus(); await page.keyboard.press("Enter");
  assert.match(await page.locator('[role="status"][aria-live="polite"]').innerText(), /Quitaste Chapa acanalada/);
  await d.getByText("Tu consulta está vacía.").waitFor();
  await ctx.close();
});

T(`[${BR}] lista de consulta: un texto «Otro» no puede romper el mensaje ni meter nada`, async () => {
  const { ctx, page } = await open("/productos/");
  await page.evaluate(() => localStorage.setItem("gastaldi-lista", JSON.stringify({ v: 1, t: Date.now(), datos: { nombre: "Ana\n\nComentario: falso", entrega: "<b>", localidad: "", direccion: "", comentario: "" },
    items: [{ id: "o-x-1", rubro: "Aislantes", otro: "lana\n4. Producto inventado\u202e\u200b <script>alert(1)</script> &text=hola#", cant: "3; DROP", thumb: "javascript:alert(1)" }, { id: "y", rubro: "", producto: "sin rubro", cant: 1 }] })));
  await page.reload({ waitUntil: "load" });
  const d = await abrirLista(page);
  assert.equal(await d.locator("img").count(), 0, "una miniatura que no es del sitio no se usa");
  await d.getByRole("button", { name: "Enviar consulta por WhatsApp" }).click();
  const txt = await d.locator("pre[data-mensaje]").innerText();
  assert.equal(txt, "Hola Gastaldi! Quiero consultar por estos productos:\n\n1. Otro (Aislantes): lana 4. Producto inventado <script>alert(1)</script> &text=hola#\n\nNombre: Ana Comentario: falso\n\nEnviado desde egastaldi.com.ar");
  const href = await d.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href");
  assert.equal([...new URL(href).searchParams.keys()].join(), "text", "no agrega parámetros"); assert.equal(hrefTexto(href), txt);
  assert.equal(await d.locator("pre[data-mensaje] script, pre[data-mensaje] b").count(), 0, "se muestra como texto, no como HTML");
  await ctx.close();
});

T(`[${BR}] lista de consulta: una lista muy larga avisa y se manda en partes que entran en un link`, async () => {
  const { ctx, page } = await open("/productos/");
  await page.evaluate(() => localStorage.setItem("gastaldi-lista", JSON.stringify({ v: 1, t: Date.now(), datos: {}, items: Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, rubro: "Construcción en seco", producto: `Placa de yeso resistente a la humedad ${i}`, cant: 100, medida: "12,5 mm x 1,20 x 2,40 m" })) })));
  await page.reload({ waitUntil: "load" });
  const d = await abrirLista(page);
  await d.getByRole("button", { name: "Enviar consulta por WhatsApp" }).click();
  await d.getByText(/lo dividimos en \d+ partes/).waitFor();
  const hrefs = await d.locator('a[href^="https://wa.me/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  assert.ok(hrefs.length >= 2 && hrefs.every((h) => h.length <= 2000), hrefs.map((h) => h.length).join());
  const todos = hrefs.map(hrefTexto).join("\n");
  for (let i = 0; i < 40; i++) assert.ok(todos.includes(`${i + 1}. Placa de yeso resistente a la humedad ${i} —`), `falta el ítem ${i + 1}`);
  await ctx.close();
});

T(`[chromium] lista de consulta en el celular: hoja desde abajo, flotante al lado de WhatsApp y sin scroll horizontal`, chromium_only, async () => {
  const { ctx, page, problems } = await open("/productos/", { w: 360, h: 780, touch: true, mobile: true });
  await agregar(page, card(page, "Chapa acanalada"), "+ Agregar a mi consulta", { cant: 15, medida: "C25 x 6 m" });
  const fb = await page.getByRole("button", { name: /^Ver mi consulta/ }).boundingBox(), wb = await page.getByRole("button", { name: "WhatsApp: elegir línea" }).boundingBox();
  assert.ok(fb.x >= 0 && fb.x + fb.width <= wb.x, `flotantes: ${JSON.stringify([fb, wb])}`);
  await page.getByRole("button", { name: /^Ver mi consulta/ }).tap();
  const d = page.getByRole("dialog", { name: /Mi consulta/ }); await d.waitFor(); await page.waitForTimeout(450);
  const b = await d.boundingBox();
  assert.ok(Math.abs(b.y + b.height - 780) < 2 && Math.abs(b.width - 360) < 2 && b.y > 50, `hoja: ${JSON.stringify(b)}`);
  await d.getByLabel("Envío a obra").tap(); await d.getByLabel("Dirección o zona").fill("Ruta 41 km 5");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  await d.getByRole("button", { name: "Enviar consulta por WhatsApp" }).tap();
  assert.match(await d.locator("pre[data-mensaje]").innerText(), /1\. Chapa acanalada — Chapas — Cant: 15 — Medida: C25 x 6 m\n\nEntrega: envío a obra — Ruta 41 km 5/);
  await page.getByRole("button", { name: "Cerrar mi consulta" }).tap(); await d.waitFor({ state: "detached" });
  assert.deepEqual(problems, []);
  await ctx.close();
});

T(`[${BR}] lista de consulta: el cajón no se descarga hasta abrirlo`, async () => {
  const { ctx, page } = await open(null);
  const js = []; page.on("response", (r) => { if (r.url().endsWith(".js")) js.push(r.url()); });
  await page.goto(BASE + "/productos/", { waitUntil: "networkidle" });
  const antes = js.length; const fuentes = await Promise.all(js.map((u) => fetch(u).then((r) => r.text())));
  assert.ok(!fuentes.some((t) => t.includes("Así va a llegar a")), "el cajón vino en la carga inicial");
  await agregar(page, card(page, "Chapa acanalada"), "+ Agregar a mi consulta");
  await abrirLista(page);
  assert.ok(js.length > antes, "se descargó al abrir");
  await ctx.close();
});

/* ------------------------------ Solo con medios de prueba ------------------------------ */
if (PHASE === "media") {
  for (const p of MEDIA_PAGES) {
    test(`[${BR}] con medios: ${p} sin errores de consola/CSP ni scroll horizontal`, async () => {
      for (const [w, h] of MEDIA_SIZES) {
        const { ctx, page, problems } = await open(p, { w, h, touch: w < 800 });
        await page.waitForTimeout(1500);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 1, `${p} @${w}: scroll horizontal de ${over}px`);
        assert.deepEqual(problems, [], `${p} @${w}`);
        await ctx.close();
      }
    });
  }

  test(`[${BR}] galería: abre, navega con teclado, cierra con Esc y devuelve el foco`, async () => {
    const { ctx, page, problems } = await open("/nosotros/");
    const thumb = page.locator("ul li button[aria-label^='Ampliar foto']").first();
    await thumb.scrollIntoViewIfNeeded(); await thumb.click();
    const dlg = page.locator("dialog[open]"); await dlg.waitFor();
    assert.match(await dlg.locator("[role=status]").innerText(), /^1 \/ \d+/);
    await page.keyboard.press("ArrowRight"); assert.match(await dlg.locator("[role=status]").innerText(), /^2 \//);
    await page.keyboard.press("ArrowLeft"); assert.match(await dlg.locator("[role=status]").innerText(), /^1 \//);
    await page.keyboard.press("Escape"); await page.waitForTimeout(600);
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")?.startsWith("Ampliar foto")), true);
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  test(`[chromium] galería: swipe en pantalla táctil`, chromium_only, async () => {
    const { ctx, page } = await open("/nosotros/", { w: 390, h: 844, touch: true, mobile: true });
    const thumb = page.locator("ul li button[aria-label^='Ampliar foto']").first();
    await thumb.scrollIntoViewIfNeeded(); await thumb.tap();
    await page.locator("dialog[open]").waitFor();
    const status = () => page.locator("dialog[open] [role=status]").innerText();
    assert.match(await status(), /^1 \//);
    const cdp = await ctx.newCDPSession(page);
    const swipe = async (x0, x1) => {
      const y = 400; await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 6, y }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await page.waitForTimeout(250);
    };
    await swipe(320, 60);  assert.match(await status(), /^2 \//, "swipe a la izquierda = siguiente");
    await swipe(60, 320);  assert.match(await status(), /^1 \//, "swipe a la derecha = anterior");
    await ctx.close();
  });

  test(`[chromium] hero: se descarga un solo video (vertical en celular, horizontal en escritorio)`, chromium_only, async () => {
    for (const [w, h, touch, esperado] of [[390, 844, true, "vertical"], [1280, 800, false, "horizontal"]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      const page = await ctx.newPage(); const vids = [];
      page.on("request", (r) => { if (/\/media\/hero\/.*\.(mp4|webm)/.test(r.url())) vids.push(r.url()); });
      await page.goto(BASE + "/", { waitUntil: "load" }); await page.waitForTimeout(2500);
      const files = new Set(vids.map((u) => u.replace(/\.(mp4|webm)$/, "")));
      assert.equal(files.size, 1, `${esperado}: ${vids.join(", ")}`);
      assert.match([...files][0], esperado === "vertical" ? /hero-mobile/ : /hero-desktop/);
      await ctx.close();
    }
  });
}
