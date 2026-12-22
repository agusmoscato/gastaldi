/** Pruebas del panel (/admin): acceso, sesión, CSRF, bloqueo por intentos, contraseñas, recuperación y usuarios. Las lanza tests/run.mjs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE, DATA = process.env.PANEL_DATA, ROOT = process.env.ROOT;
const CLI = join(ROOT, "public/admin/_inc/cli/create-user.php");
const env = { ...process.env, GASTALDI_CONFIG: join(ROOT, "tests/config.panel.php") };
const php = (...args) => execFileSync("php", args, { env, encoding: "utf8" });
let ipN = 10;
const newIp = () => `10.20.${Math.floor(ipN / 250)}.${ipN++ % 250}`;

/** Cliente HTTP con cookies, sin seguir redirecciones, con su propia IP simulada. */
class C {
  constructor(ip = newIp()) { this.jar = {}; this.ip = ip; this.headers = {}; }
  cookies() { return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(path, { method = "GET", form, headers = {} } = {}) {
    const r = await fetch(BASE + path, { method, redirect: "manual", body: form ? new URLSearchParams(form) : undefined,
      headers: { cookie: this.cookies(), "x-forwarded-for": this.ip, ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}), ...this.headers, ...headers } });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === "" || /expires=Thu, 01 Jan 1970/i.test(sc)) delete this.jar[k]; else this.jar[k] = v; }
    r.text_ = await r.text(); r.setCookie = r.headers.getSetCookie();
    return r;
  }
  csrf(html) { const m = html.match(/name="_csrf" value="([a-f0-9]+)"/); assert.ok(m, "la página no trae token CSRF"); return m[1]; }
  async post(page, fields, { from = page, headers } = {}) {
    const g = await this.req(`/admin/?p=${from}`);
    return this.req(`/admin/?p=${page}`, { method: "POST", form: { _csrf: this.csrf(g.text_), ...fields }, headers });
  }
  async login(email, password) { return this.post("login", { email, password }); }
  get sid() { return this.jar.gast_admin; }
}
const loc = (r) => r.headers.get("location") ?? "";
const mails = () => (existsSync(join(DATA, "mails.log")) ? readFileSync(join(DATA, "mails.log"), "utf8") : "");
const decodeMails = () => { const out = []; for (const m of mails().split("=====")) { if (!/^\s*To: /.test(m)) continue; const parts = m.split(/Content-Transfer-Encoding: base64\r?\n\r?\n/).slice(1); out.push(m.match(/To: (.*)/)?.[1]?.trim() + " " + parts.map((p) => Buffer.from(p.split("--")[0].replace(/\s/g, ""), "base64").toString("utf8")).join("\n")); } return out; };
const lastResetLink = (to) => { const ms = decodeMails().filter((m) => m.startsWith(to + " ")); const l = ms.at(-1)?.match(/https?:\/\/\S+token=[a-f0-9]{64}/); return l ? l[0].replace(/^http:\/\/127\.0\.0\.1:\d+/, "") : null; };
const sql = (q) => php("-r", `$d=new PDO('sqlite:${join(DATA, "panel.sqlite").replace(/\\/g, "/")}');$d->exec(${JSON.stringify(q)});`);
const tmpPass = (out) => out.match(/Contraseña temporal[^:]*: (\S+)/)[1];

let OWNER, STAFF_CLI, MOSCODE;
const NEWPW = "una-clave-larga-y-segura-1";

test("preparación: usuarios iniciales por consola", () => {
  OWNER = { email: "dueno@gastaldi.test", pw: tmpPass(php(CLI, "dueno@gastaldi.test", "Dueño de prueba", "owner")) };
  MOSCODE = { email: "soporte@moscode.test", pw: tmpPass(php(CLI, "soporte@moscode.test", "Moscode", "moscode")) };
});
test("la consola no crea un usuario repetido ni un rol inválido", () => {
  assert.throws(() => execFileSync("php", [CLI, "dueno@gastaldi.test", "x", "owner"], { env, stdio: "pipe" }));
  assert.throws(() => execFileSync("php", [CLI, "otro@gastaldi.test", "x", "admin"], { env, stdio: "pipe" }));
});

test("sin sesión no se entra a ninguna pantalla del panel", async () => {
  const c = new C();
  for (const p of ["", "?p=inicio", "?p=usuarios", "?p=cuenta", "?p=historial", "?p=pronto&s=seo", "?p=cualquiera"]) {
    const r = await c.req(`/admin/${p}`);
    assert.equal(r.status, 303, p); assert.match(loc(r), /p=login/, p);
  }
});

test("el panel no se indexa y lleva CSP estricta", async () => {
  const r = await new C().req("/admin/?p=login");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("x-robots-tag"), /noindex/);
  const csp = r.headers.get("content-security-policy");
  assert.match(csp, /script-src 'self'(;|$)/); assert.match(csp, /frame-ancestors 'none'/); assert.doesNotMatch(csp, /unsafe-inline/);
  assert.match(r.headers.get("cache-control"), /no-store/); assert.equal(r.headers.get("referrer-policy"), "same-origin");
  assert.doesNotMatch(r.text_, /<script(?![^>]*\bsrc=)/i, "hay un <script> en línea");
  assert.doesNotMatch(r.text_, /\sstyle="/i, "hay un style en línea");
  assert.match(r.text_, /noindex/);
  const robots = readFileSync(join(ROOT, "out/robots.txt"), "utf8");
  assert.match(robots, /Disallow: \/admin\//);
  assert.doesNotMatch(readFileSync(join(ROOT, "out/sitemap.xml"), "utf8"), /admin/);
});

test("carpetas internas y archivos .php sueltos del panel no se sirven", async () => {
  const c = new C();
  for (const p of ["/admin/_inc/core.php", "/admin/_inc/cli/create-user.php", "/admin/_inc/", "/admin/assets/x.php"]) assert.equal((await c.req(p)).status, 403, p);
});

test("login: error genérico (no revela si el email existe) y cookie segura", async () => {
  const a = new C(), b = new C();
  const r1 = await a.login("nadie@nada.test", "cualquier-cosa-123");
  const r2 = await b.login(OWNER.email, "mala-contraseña-123");
  for (const r of [r1, r2]) { assert.equal(r.status, 200); assert.match(r.text_, /El email o la contraseña no son correctos/); }
  const ok = await a.login(OWNER.email, OWNER.pw);
  assert.equal(ok.status, 303);
  const sc = ok.setCookie.find((s) => s.startsWith("gast_admin="));
  assert.match(sc, /HttpOnly/i); assert.match(sc, /SameSite=Strict/i); assert.match(sc, /path=\/admin\//i); assert.doesNotMatch(sc, /expires=/i, "tiene que ser cookie de sesión");
});

test("cookie Secure cuando el sitio va por HTTPS", async () => {
  const c = new C(); c.headers["x-forwarded-proto"] = "https";
  const r = await c.req("/admin/?p=login");
  assert.match(r.setCookie.find((s) => s.startsWith("gast_admin=")), /; secure/i);
  assert.match(r.headers.get("strict-transport-security") ?? "", /max-age/);
});

test("el ID de sesión cambia al ingresar", async () => {
  const c = new C(); await c.req("/admin/?p=login"); const before = c.sid;
  const r = await c.login(OWNER.email, OWNER.pw); assert.equal(r.status, 303);
  assert.ok(c.sid && c.sid !== before);
});

test("CSRF: sin token, con token falso u Origin ajeno se rechaza", async () => {
  const c = new C();
  const g = await c.req("/admin/?p=login"); const tok = c.csrf(g.text_);
  assert.equal((await c.req("/admin/?p=login", { method: "POST", form: { email: OWNER.email, password: OWNER.pw } })).status, 403);
  assert.equal((await c.req("/admin/?p=login", { method: "POST", form: { _csrf: "0".repeat(64), email: OWNER.email, password: OWNER.pw } })).status, 403);
  assert.equal((await c.req("/admin/?p=login", { method: "POST", form: { _csrf: tok, email: OWNER.email, password: OWNER.pw }, headers: { origin: "https://sitio-malo.example" } })).status, 403);
  assert.equal((await c.req("/admin/?p=login", { method: "POST", form: { _csrf: tok, email: OWNER.email, password: OWNER.pw }, headers: { origin: "null" } })).status, 403, "Origin: null");
  const host = new URL(BASE).host;
  assert.equal((await c.req("/admin/?p=login", { method: "POST", form: { _csrf: tok, email: OWNER.email, password: OWNER.pw }, headers: { origin: "http://" + host } })).status, 303, "mismo Origin + token válido sí entra");
  // el token de una sesión no sirve en otra
  const d = new C(); const g2 = await d.req("/admin/?p=login");
  assert.equal((await d.req("/admin/?p=login", { method: "POST", form: { _csrf: tok, email: OWNER.email, password: OWNER.pw } })).status, 403); void g2;
});

test("primer ingreso: obliga a cambiar la contraseña antes de seguir", async () => {
  const c = new C(); const r = await c.login(OWNER.email, OWNER.pw);
  assert.match(loc(r), /p=cuenta/);
  for (const p of ["", "?p=usuarios", "?p=historial"]) assert.match(loc(await c.req(`/admin/${p}`)), /p=cuenta/, p);
  assert.equal((await c.req("/admin/?p=cuenta")).status, 200);
});

test("cambio de contraseña: valida, exige la actual y cierra las otras sesiones", async () => {
  const c = new C(), other = new C();
  await c.login(OWNER.email, OWNER.pw); await other.login(OWNER.email, OWNER.pw);
  const pw = (cur, n, n2 = n) => c.post("cuenta", { current: cur, password: n, password2: n2 });
  const chk = async (r, re) => { assert.equal(r.status, 303); assert.match((await c.req("/admin/?p=cuenta")).text_, re); };
  await chk(await pw("incorrecta-123", NEWPW), /La contraseña actual no es correcta/);
  await chk(await pw(OWNER.pw, "corta"), /al menos 10 caracteres/);
  await chk(await pw(OWNER.pw, "aaaaaaaaaaaa"), /muy fácil/);
  await chk(await pw(OWNER.pw, NEWPW, "otra-distinta-123"), /no coinciden/);
  await chk(await pw(OWNER.pw, OWNER.pw), /distinta de la actual/);
  await chk(await pw(OWNER.pw, NEWPW), /Cambiaste tu contraseña/);
  assert.equal((await c.req("/admin/")).status, 200, "la sesión actual sigue");
  assert.match(loc(await other.req("/admin/")), /p=login/, "la otra sesión se cerró");
  assert.match((await new C().login(OWNER.email, OWNER.pw)).text_, /no son correctos/);
  OWNER.pw = NEWPW;
  assert.equal((await new C().login(OWNER.email, OWNER.pw)).status, 303);
});

test("sesión: vence a los 60 min sin uso y a las 8 h", async () => {
  for (const [field, secs, msg] of [["last", 3700, "sin uso"], ["born", 8 * 3600 + 100, "total"]]) {
    const c = new C(); await c.login(OWNER.email, OWNER.pw);
    const f = join(DATA, "sessions", "sess_" + c.sid);
    const raw = readFileSync(f, "utf8");
    writeFileSync(f, raw.replace(new RegExp(`${field}\\|i:\\d+;`), `${field}|i:${Math.floor(Date.now() / 1000) - secs};`));
    assert.match(loc(await c.req("/admin/")), /p=login/, msg);
  }
});

test("cerrar sesión: solo por POST con token, y la sesión deja de servir", async () => {
  const c = new C(); await c.login(OWNER.email, OWNER.pw);
  assert.equal((await c.req("/admin/?p=logout")).status, 303); assert.equal((await c.req("/admin/")).status, 200, "un GET no cierra la sesión");
  assert.equal((await c.req("/admin/?p=logout", { method: "POST", form: {} })).status, 403);
  const old = c.sid; const r = await c.post("logout", {}, { from: "inicio" });
  assert.match(loc(r), /p=login/);
  const d = new C(); d.jar.gast_admin = old; assert.match(loc(await d.req("/admin/")), /p=login/, "el ID viejo no sirve");
});

test("bloqueo: 5 intentos fallidos por usuario (aunque cambie la IP) y por IP", async () => {
  // por usuario, desde 5 IPs distintas
  for (let i = 0; i < 5; i++) assert.match((await new C().login(OWNER.email, "mala-" + i + "-contraseña")).text_, i < 4 ? /no son correctos/ : /Demasiados intentos/);
  const r = await new C().login(OWNER.email, OWNER.pw);   // contraseña correcta, pero bloqueado
  assert.equal(r.status, 200); assert.match(r.text_, /Demasiados intentos.*\d+ minutos?/);
  // por IP: una IP que prueba 5 usuarios distintos
  const c = new C();
  for (let i = 0; i < 5; i++) await c.login(`probando${i}@x.test`, "mala-contraseña-1");
  const blocked = await c.login(MOSCODE.email, MOSCODE.pw);
  assert.match(blocked.text_, /Demasiados intentos/);
  assert.match((await new C().login(MOSCODE.email, MOSCODE.pw)).headers.get("location") ?? "", /p=cuenta/, "otra IP, otro usuario: entra normal");
  // al vencer la ventana vuelve a funcionar
  sql("UPDATE attempts SET at = at - 1000");
  assert.equal((await new C().login(OWNER.email, OWNER.pw)).status, 303);
});

test("recuperación por mail: link de un solo uso, vence a los 30 min, no revela si el email existe", async () => {
  const before = decodeMails().length;
  const a = new C(), b = new C();
  const r1 = await a.post("forgot", { email: "nadie@nada.test" }), r2 = await b.post("forgot", { email: OWNER.email });
  assert.match(r1.text_, /Si el email corresponde/); assert.match(r2.text_, /Si el email corresponde/);
  assert.equal(decodeMails().length, before + 1, "solo el email real recibe mail");
  const link = lastResetLink(OWNER.email); assert.ok(link, "el mail trae el link");
  assert.match(decodeMails().at(-1), /30 minutos/);
  // otro pedido invalida el link anterior
  await new C().post("forgot", { email: OWNER.email }); const link2 = lastResetLink(OWNER.email);
  assert.notEqual(link, link2);
  assert.match((await new C().req(link)).text_, /Link vencido/);
  // link vigente: contraseñas que no cumplen
  const c = new C(); const page = await c.req(link2); assert.match(page.text_, /Elegí una contraseña nueva/);
  const tok = link2.match(/token=([a-f0-9]+)/)[1];
  const send = (pw, pw2 = pw) => c.req("/admin/?p=reset", { method: "POST", form: { _csrf: c.csrf(page.text_), token: tok, password: pw, password2: pw2 } });
  assert.match((await send("corta")).text_, /al menos 10/); assert.match((await send("larga-contraseña-ok-1", "distinta-contraseña-2")).text_, /no coinciden/);
  const done = await send("recuperada-2026-ok"); assert.equal(done.status, 303);
  OWNER.pw = "recuperada-2026-ok";
  assert.equal((await new C().login(OWNER.email, OWNER.pw)).status, 303);
  assert.match((await new C().req(link2)).text_, /Link vencido/, "no se puede usar dos veces");
  // vencimiento a los 30 min
  await new C().post("forgot", { email: OWNER.email }); const link3 = lastResetLink(OWNER.email);
  sql("UPDATE reset_tokens SET expires_at = " + (Math.floor(Date.now() / 1000) - 5) + " WHERE used_at IS NULL");
  assert.match((await new C().req(link3)).text_, /Link vencido/);
  const bad = await new C().req("/admin/?p=reset&token=" + "a".repeat(64)); assert.match(bad.text_, /Link vencido/);
});

test("recuperación: límite de pedidos por IP", async () => {
  const c = new C(); let last;
  for (let i = 0; i < 6; i++) { last = await c.post("forgot", { email: `x${i}@x.test` }); }
  assert.match((await c.req("/admin/?p=forgot")).text_, /muchos pedidos seguidos/);
});

test("usuarios: alta por invitación, máximo 3, empleado sin acceso, soporte protegido", async () => {
  const o = new C(); assert.equal((await o.login(OWNER.email, OWNER.pw)).status, 303);
  const add = (email, role = "staff") => o.post("usuarios", { action: "create", email, name: "Prueba", role });
  const msg = async () => (await o.req("/admin/?p=usuarios")).text_;
  assert.equal((await add("empleado@gastaldi.test")).status, 303);
  assert.match(await msg(), /empleado@gastaldi\.test/);
  const inv = lastResetLink("empleado@gastaldi.test"); assert.ok(inv);
  assert.match(decodeMails().at(-1), /48 horas/);
  await add("mal-email"); assert.match(await msg(), /email válido/);
  await add("empleado@gastaldi.test"); assert.match(await msg(), /Ya existe/);
  await add("tercero@gastaldi.test"); assert.match(await msg(), /3 de 3/);
  await add("cuarto@gastaldi.test"); const html = await msg();
  assert.doesNotMatch(html, /cuarto@gastaldi/); assert.match(html, /máximo de 3 usuarios|No hay|Se alcanzó/);
  // el empleado crea su contraseña con la invitación y entra
  const s = new C(); const pg = await s.req(inv); assert.match(pg.text_, /Creá tu contraseña/);
  await s.req("/admin/?p=reset", { method: "POST", form: { _csrf: s.csrf(pg.text_), token: inv.match(/token=([a-f0-9]+)/)[1], password: "clave-del-empleado-1", password2: "clave-del-empleado-1" } });
  assert.equal((await s.login("empleado@gastaldi.test", "clave-del-empleado-1")).status, 303);
  assert.equal((await s.req("/admin/?p=usuarios")).status, 403, "el empleado no administra usuarios");
  assert.equal((await s.req("/admin/?p=historial")).status, 200);
  assert.equal((await s.post("usuarios", { action: "create", email: "x@x.test", role: "owner" }, { from: "inicio" })).status, 403);
  // el soporte no aparece ni se puede borrar
  assert.doesNotMatch(await msg(), /soporte@moscode\.test/); assert.match(await msg(), /Soporte Moscode/);
  const id = php("-r", `$d=new PDO('sqlite:${join(DATA, "panel.sqlite").replace(/\\/g, "/")}');echo $d->query("SELECT id FROM users WHERE role='moscode'")->fetchColumn();`);
  await o.post("usuarios", { action: "delete", id }); assert.match(await msg(), /no se puede modificar/);
  assert.equal(php("-r", `$d=new PDO('sqlite:${join(DATA, "panel.sqlite").replace(/\\/g, "/")}');echo $d->query("SELECT COUNT(*) FROM users WHERE role='moscode'")->fetchColumn();`), "1");
  // no puede borrarse a sí mismo; sí puede borrar al empleado, que pierde el acceso
  const me = php("-r", `$d=new PDO('sqlite:${join(DATA, "panel.sqlite").replace(/\\/g, "/")}');echo $d->query("SELECT id FROM users WHERE email='${OWNER.email}'")->fetchColumn();`);
  await o.post("usuarios", { action: "delete", id: me }); assert.match(await msg(), /No podés eliminar tu propio usuario/);
  const emp = php("-r", `$d=new PDO('sqlite:${join(DATA, "panel.sqlite").replace(/\\/g, "/")}');echo $d->query("SELECT id FROM users WHERE email='empleado@gastaldi.test'")->fetchColumn();`);
  await o.post("usuarios", { action: "delete", id: emp });
  assert.match(loc(await s.req("/admin/")), /p=login/, "su sesión dejó de valer");
});

test("historial: registra ingresos, intentos fallidos y altas de usuarios", async () => {
  const o = new C(); await o.login(OWNER.email, OWNER.pw);
  const h = (await o.req("/admin/?p=historial")).text_;
  for (const re of [/Ingresó al panel/, /Intento de ingreso fallido/, /Agregó un usuario/, /Eliminó un usuario/, /Cambió su contraseña/]) assert.match(h, re);
  assert.doesNotMatch(h, new RegExp(OWNER.pw), "nunca se guardan contraseñas");
});

test("el HTML no se rompe con datos hostiles (XSS en nombre/email)", async () => {
  const o = new C(); await o.login(OWNER.email, OWNER.pw);
  await o.post("usuarios", { action: "create", email: "x@x.test", name: '<img src=x onerror=alert(1)>"', role: "staff" });
  const html = (await o.req("/admin/?p=usuarios")).text_;
  assert.doesNotMatch(html, /<img src=x/); assert.match(html, /&lt;img src=x/);
});
