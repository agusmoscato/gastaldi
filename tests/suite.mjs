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
  page.on("requestfailed", (r) => { if (!/google|gstatic|googletagmanager/.test(r.url())) problems.push(`requestfailed: ${r.url()}`); });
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
for (const [fecha, visible] of [["2026-12-19T12:00:00-03:00", false], ["2026-12-20T00:30:00-03:00", true], ["2027-01-15T23:30:00-03:00", true], ["2027-01-16T00:30:00-03:00", false]]) {
  T(`[${BR}] aviso de vacaciones ${visible ? "visible" : "oculto"} el ${fecha}`, async () => {
    const { ctx, page } = await open("/", { clock: fecha });
    await page.waitForTimeout(500);
    assert.equal(await page.locator('[role=region][aria-label=Aviso]').count(), visible ? 1 : 0);
    await ctx.close();
  });
}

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
