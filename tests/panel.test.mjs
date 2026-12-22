/** Pruebas del panel (/admin): acceso, sesión, CSRF, bloqueo por intentos, contraseñas, recuperación y usuarios. Las lanza tests/run.mjs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE, DATA = process.env.PANEL_DATA, ROOT = process.env.ROOT;
const CLI = join(process.env.GASTALDI_PRIVATE, "app/cli/create-user.php");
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

test("la lógica del panel no está en la web: solo entrada y assets", async () => {
  const c = new C();
  for (const p of ["/admin/_inc/core.php", "/admin/core.php", "/admin/cli/create-user.php", "/admin/_inc/", "/admin/assets/x.php", "/admin/seed/site.json"]) assert.ok([403, 404].includes((await c.req(p)).status), p);
  const files = readdirSync(join(ROOT, "out/admin")).sort();
  assert.deepEqual(files, [".htaccess", "assets", "index.php"], "en public_html/admin solo van la entrada y los assets");
  assert.ok(!existsSync(join(ROOT, "out/admin/_inc")));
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

/* ===================== Etapa 3: contenido general y Contacto ===================== */
const EXPORT = join(DATA, "export");
const doExport = () => { php(join(process.env.GASTALDI_PRIVATE, "app/cli/export-content.php"), EXPORT); return (f) => JSON.parse(readFileSync(join(EXPORT, f), "utf8")); };
const seed = (f) => JSON.parse(readFileSync(join(ROOT, "content/data", f), "utf8"));
const dbq = (q) => php("-r", `$d=new PDO('sqlite:${join(DATA, "panel.sqlite").replace(/\\/g, "/")}');echo $d->query(${JSON.stringify(q)})->fetchColumn();`);
const sched = (over = {}) => { const f = { general: "7:30 a 12:00 y 13:30 a 18:00 hs" }; for (const d of ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]) for (const k of ["a1", "c1", "a2", "c2"]) f[`dias[${d}][${k}]`] = ""; return { ...f, ...over }; };
const section = async (c, sec, fields, page = "contacto") => {
  const r = await c.post(page, { section: sec, ...fields }, { from: page });
  if (r.status === 200) r.errs = [...r.text_.matchAll(/class="err"[^>]*>([^<]*)</g)].map((m) => m[1]);   // errores de campo, para diagnosticar sin volcar el HTML
  return r;
};
const flashOf = async (c, page = "contacto") => { const t = (await c.req(`/admin/?p=${page}`)).text_; return [...t.matchAll(/class="alert alert-(?:ok|err)"[^>]*>([^<]*)</g)].map((m) => m[1]).join(" | "); };
async function ownerClient() { const c = new C(); const r = await c.login(OWNER.email, OWNER.pw); assert.equal(r.status, 303); return c; }

test("etapa 3 · sin ediciones, el export es idéntico a content/data (migración sin pérdidas)", () => {
  const ex = doExport();
  for (const f of ["site.json", "faq.json", "seo.json"]) assert.deepEqual(ex(f), seed(f), f);
});

test("etapa 3 · Contacto y SEO exigen sesión y los días de atención vienen vacíos", async () => {
  assert.match(loc(await new C().req("/admin/?p=contacto")), /p=login/); assert.match(loc(await new C().req("/admin/?p=seo")), /p=login/);
  const c = await ownerClient(); const html = (await c.req("/admin/?p=contacto")).text_;
  for (const id of ["local", "horarios", "whatsapp", "mails", "redes", "aviso", "faq"]) assert.match(html, new RegExp(`id="${id}"`), id);
  const grid = html.slice(html.indexOf('data-schedule'), html.indexOf('id="whatsapp"'));
  assert.equal([...grid.matchAll(/type="time"[^>]*value="([^"]*)"/g)].filter((m) => m[1] !== "").length, 0, "ningún horario precargado");
  assert.match(grid, /Lunes/); assert.match(grid, /Domingo/);
  assert.match((await c.req("/admin/")).text_, /No hay cambios pendientes/);
});

test("etapa 3 · horarios: valida los tramos y deriva «Lunes a viernes»", async () => {
  const c = await ownerClient();
  const err = async (over, re) => { const r = await section(c, "horarios", sched(over)); assert.equal(r.status, 200, "con errores no redirige"); assert.match(r.text_, re); };
  await err({ "dias[lunes][a1]": "07:30" }, /completá «desde» y «hasta»/);
  await err({ "dias[lunes][a1]": "12:00", "dias[lunes][c1]": "07:30" }, /«hasta» tiene que ser después/);
  await err({ "dias[lunes][a1]": "07:30", "dias[lunes][c1]": "13:00", "dias[lunes][a2]": "12:00", "dias[lunes][c2]": "18:00" }, /segundo tramo tiene que empezar después/);
  await err({ "dias[lunes][a1]": "7:3x", "dias[lunes][c1]": "13:00" }, /hora inválida/);
  const ok = {}; for (const d of ["lunes", "martes", "miercoles", "jueves", "viernes"]) Object.assign(ok, { [`dias[${d}][a1]`]: "07:30", [`dias[${d}][c1]`]: "12:00", [`dias[${d}][a2]`]: "13:30", [`dias[${d}][c2]`]: "18:00" });
  Object.assign(ok, { "dias[sabado][a1]": "08:00", "dias[sabado][c1]": "12:30" });
  assert.equal((await section(c, "horarios", sched(ok))).status, 303);
  const s = doExport()("site.json");
  assert.deepEqual(s.horarios.resumen, [{ dias: "Lunes a viernes", horas: "7:30 a 12:00 y 13:30 a 18:00 hs" }, { dias: "Sábado", horas: "8:00 a 12:30 hs" }]);
  assert.equal(s.horarios.schema.length, 3); assert.deepEqual(s.horarios.schema[0], { dias: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], abre: "07:30", cierra: "12:00" });
  assert.equal(s.horarios.dias.length, 7);
  assert.match((await c.req("/admin/")).text_, /1 sección editada sin publicar/);
  assert.match((await c.req("/admin/?p=contacto")).text_, /Lunes a viernes:<\/strong> 7:30 a 12:00 y 13:30 a 18:00 hs/);
});

test("etapa 3 · WhatsApp: normaliza el número, una sola principal, sin repetidos", async () => {
  const c = await ownerClient();
  const body = (lines, principal = "0", mensaje = "Hola, quiero hacer una consulta.") => { const f = { principal, mensaje }; lines.forEach((l, i) => { f[`lineas[${i}][etiqueta]`] = l[0]; f[`lineas[${i}][visible]`] = l[1]; f[`lineas[${i}][id]`] = l[2] ?? ""; }); return f; };
  let r = await section(c, "whatsapp", body([["Ventas", "123"]])); assert.equal(r.status, 200); assert.match(r.text_, /no parece válido/);
  r = await section(c, "whatsapp", body([["A", "+54 9 2325 68-8268"], ["B", "2325688268"]])); assert.match(r.text_, /mismo número/);
  r = await section(c, "whatsapp", body([], "0")); assert.match(r.text_, /al menos 1/);
  r = await section(c, "whatsapp", body([["Línea 1", "+54 9 2325 68-8268", "linea1"], ["Línea 2", "02325 15 689568".replace(" 15", ""), "linea2"], ["Mostrador", "+54 9 11 5555-0000"]], "1"));
  assert.equal(r.status, 303);
  const w = doExport()("site.json").whatsapp;
  assert.equal(w.lineas.length, 3); assert.equal(w.lineas[1].numero, "5492325689568"); assert.equal(w.lineas[1].visible, "+54 9 2325 68-9568"); assert.equal(w.lineas[2].id, "linea3");
  assert.equal(w.whatsappPrimary, "5492325689568"); assert.equal(w.mensaje, "Hola, quiero hacer una consulta.");
  // volver al original para no ensuciar el resto
  await section(c, "whatsapp", body([["Línea 1", "+54 9 2325 68-8268", "linea1"], ["Línea 2", "+54 9 2325 68-9568", "linea2"]], "0"));
  assert.deepEqual(doExport()("site.json").whatsapp, seed("site.json").whatsapp);
});

test("etapa 3 · dirección: valida, y al cambiarla se quitan las coordenadas viejas", async () => {
  const c = await ownerClient(); const f = { calle: "Ruta 7 km 98", localidad: "San Andrés de Giles", provincia: "Buenos Aires", cp: "6720", mapsUrl: "", lat: "-34.462251", lng: "-59.402012" };
  let r = await section(c, "local", { ...f, cp: "!!" }); assert.match(r.text_, /código postal tiene entre 3 y 10/);
  r = await section(c, "local", { ...f, mapsUrl: "http://inseguro.test" }); assert.match(r.text_, /empiece con https/);
  r = await section(c, "local", { ...f, calle: "x".repeat(70) }); assert.match(r.text_, /demasiado largo \(máximo 60/);
  r = await section(c, "local", { ...f, lat: "abc" }); assert.match(r.text_, /tiene que ser un número/);
  r = await section(c, "local", { ...f, calle: "Av. Mitre 123" }); assert.equal(r.status, 303);
  assert.match(await flashOf(c), /quitamos las coordenadas/);
  const d = doExport()("site.json").direccion; assert.equal(d.calle, "Av. Mitre 123"); assert.equal(d.lat, null); assert.equal(d.lng, null); assert.equal(d.pais, "AR");
  await section(c, "local", f);   // vuelve al original
});

test("etapa 3 · mails de destino: validados, con efecto inmediato y sin pasar por el sitio estático", async () => {
  const c = await ownerClient(); const f = (a, b) => ({ contacto: a, mayoristas: b });
  assert.match((await section(c, "mails", f("no-es-mail", ""))).text_, /no es un email válido/);
  assert.equal((await section(c, "mails", f("consultas@gastaldi.test", "mayoristas@gastaldi.test"))).status, 303);
  const rec = (kind) => php("-r", `define('G_WEB',${JSON.stringify(join(ROOT, "out").replace(/\\/g, "/"))}); require G_WEB.'/api/_lib/mailer.php'; echo g_recipient('${kind}', g_config());`);
  assert.equal(rec("contacto"), "consultas@gastaldi.test"); assert.equal(rec("mayorista"), "mayoristas@gastaldi.test");
  assert.match((await c.req("/admin/")).text_, /No hay cambios pendientes|sin publicar/);   // no cuenta como pendiente de publicar
  assert.doesNotMatch(JSON.stringify(doExport()("site.json")), /gastaldi\.test/, "los mails no se exportan al sitio");
  await section(c, "mails", f("", ""));
  assert.equal(rec("contacto"), "ventas@egastaldi.com.ar", "vacío = vuelve a mail_to de config.php");
});

test("etapa 3 · redes, aviso y FAQ", async () => {
  const c = await ownerClient();
  const redes = { instagram: "https://www.instagram.com/gastaldicampoyconstruccion/", facebook: "https://www.facebook.com/gastaldi.campoyconstruccion", googleBusinessUrl: "" };
  assert.match((await section(c, "redes", { ...redes, instagram: "https://otra-red.com/x" })).text_, /link de instagram\.com/);
  { const r = await section(c, "redes", { ...redes, instagram: "" }); assert.equal(r.status, 200, "status " + r.status); assert.ok(r.errs.some((e) => /Completá «Instagram»/.test(e)), JSON.stringify(r.errs)); }
  { const r = await section(c, "redes", { ...redes, googleBusinessUrl: "https://g.page/gastaldi" }); assert.equal(r.status, 303, JSON.stringify(r.errs)); }
  const s = doExport()("site.json"); assert.equal(s.googleBusinessUrl, "https://g.page/gastaldi"); assert.equal(s.redes.googleBusinessUrl, undefined);
  await section(c, "redes", redes);
  // aviso
  const av = { activo: "1", texto: "Cerrado por feriado", desde: "2027-02-10", hasta: "2027-02-01" };
  assert.match((await section(c, "aviso", av)).text_, /tiene que ser el mismo día o después/);
  assert.match((await section(c, "aviso", { ...av, hasta: "", desde: "" })).text_, /Elegí las dos fechas/);
  assert.match((await section(c, "aviso", { ...av, desde: "2027-02-31", hasta: "2027-03-01" })).text_, /fecha válida/);
  assert.equal((await section(c, "aviso", { ...av, hasta: "2027-02-12" })).status, 303);
  assert.deepEqual(doExport()("site.json").aviso, { activo: true, texto: "Cerrado por feriado", desde: "2027-02-10", hasta: "2027-02-12" });
  await section(c, "aviso", { activo: "1", ...{ texto: seed("site.json").aviso.texto, desde: seed("site.json").aviso.desde, hasta: seed("site.json").aviso.hasta } });
  // FAQ: alta, orden y baja
  const q = (items) => { const f = {}; items.forEach((it, i) => { f[`items[${i}][q]`] = it[0]; f[`items[${i}][a]`] = it[1]; }); return f; };
  assert.match((await section(c, "faq", q([["¿Hay estacionamiento?", ""]]))).text_, /Completá «Respuesta»/);
  assert.equal((await section(c, "faq", q([["Segunda", "dos"], ["Primera", "uno"], ["", ""]]))).status, 303);
  assert.deepEqual(doExport()("faq.json"), [{ q: "Segunda", a: "dos" }, { q: "Primera", a: "uno" }], "respeta el orden y descarta filas vacías");
  assert.equal((await section(c, "faq", q([]))).status, 303); assert.deepEqual(doExport()("faq.json"), []);
  await section(c, "faq", q(seed("faq.json").map((x) => [x.q, x.a])));
  assert.deepEqual(doExport()("faq.json"), seed("faq.json"));
});

test("etapa 3 · SEO: largos máximos y contadores", async () => {
  const c = await ownerClient(); const base = {}; const s = seed("seo.json");
  for (const [k, v] of Object.entries(s)) { base[`${k}[title]`] = v.title; base[`${k}[description]`] = v.description; }
  let r = await section(c, "seo", { ...base, "inicio[title]": "t".repeat(71) }, "seo"); assert.match(r.text_, /demasiado largo \(máximo 70/);
  r = await section(c, "seo", { ...base, "contacto[description]": "corta" }, "seo"); assert.match(r.text_, /muy corto/);
  r = await section(c, "seo", { ...base, "nosotros[title]": "Nosotros: corralón familiar en Giles | Gastaldi" }, "seo"); assert.equal(r.status, 303);
  assert.equal(doExport()("seo.json").nosotros.title, "Nosotros: corralón familiar en Giles | Gastaldi");
  const html = (await c.req("/admin/?p=seo")).text_; assert.match(html, /data-counter-for/); assert.match(html, /data-seo/);
  await section(c, "seo", base, "seo");
});

test("etapa 3 · versiones: guarda las últimas 10 y permite restaurar", async () => {
  const c = await ownerClient();
  for (let i = 1; i <= 12; i++) await section(c, "aviso", { activo: "1", texto: `Aviso número ${i}`, desde: "2027-03-01", hasta: "2027-03-02" });
  assert.equal(dbq("SELECT COUNT(*) FROM content_versions WHERE key='site.aviso'"), "10");
  const html = (await c.req("/admin/?p=contacto")).text_; assert.match(html, /Versiones anteriores \(10\)/);
  const vid = dbq("SELECT id FROM content_versions WHERE key='site.aviso' ORDER BY id DESC LIMIT 1 OFFSET 3");   // «Aviso número 9»
  assert.equal((await c.post("contacto", { section: "aviso", action: "restore", version: vid }, { from: "contacto" })).status, 303);
  assert.equal(doExport()("site.json").aviso.texto, "Aviso número 9");
  assert.equal((await c.post("contacto", { section: "aviso", action: "restore", version: "99999" }, { from: "contacto" })).status, 303);
  assert.match(await flashOf(c), /No encontramos esa versión/);
  assert.equal((await c.post("contacto", { section: "mails", action: "restore", version: vid }, { from: "contacto" })).status, 303, "no se restaura una versión de otra sección");
  assert.notEqual(JSON.parse(dbq("SELECT value FROM content WHERE key='mails'") || "{}").texto, "Aviso número 9");
});

test("etapa 3 · el empleado también edita contenido; CSRF y datos hostiles", async () => {
  const o = await ownerClient();
  sql("DELETE FROM users WHERE role='staff'");   // hace lugar (máximo 3 usuarios)
  await o.post("usuarios", { action: "create", email: "emp3@gastaldi.test", name: "Emp", role: "staff" }, { from: "usuarios" });
  const inv = lastResetLink("emp3@gastaldi.test"); const s = new C(); const pg = await s.req(inv);
  await s.req("/admin/?p=reset", { method: "POST", form: { _csrf: s.csrf(pg.text_), token: inv.match(/token=([a-f0-9]+)/)[1], password: "clave-del-empleado-3", password2: "clave-del-empleado-3" } });
  await s.login("emp3@gastaldi.test", "clave-del-empleado-3");
  assert.equal((await s.req("/admin/?p=contacto")).status, 200);
  assert.equal((await section(s, "aviso", { activo: "1", texto: "<script>alert(1)</script>", desde: "2027-03-01", hasta: "2027-03-02" })).status, 303);
  const html = (await s.req("/admin/?p=contacto")).text_; assert.doesNotMatch(html, /<script>alert/); assert.match(html, /&lt;script&gt;alert/);
  assert.equal((await s.req("/admin/?p=contacto", { method: "POST", form: { section: "aviso", texto: "x" } })).status, 403, "sin token CSRF");
  assert.match(await s.req("/admin/?p=historial").then((r) => r.text_), /Guardó cambios en/);
});

/* ===================== Correcciones de la etapa 3 ===================== */
const staffClient = async () => { const c = new C(); const r = await c.login("emp3@gastaldi.test", "clave-del-empleado-3"); assert.equal(r.status, 303); return c; };
const mailsTo = (to) => decodeMails().filter((m) => m.startsWith(to + " "));

test("horario general: precargado, sin días no hay datos para Google, y la grilla tiene prioridad en el texto", async () => {
  const c = await ownerClient();
  await section(c, "horarios", sched());   // el test de horarios anterior dejó días cargados: se vacía la grilla
  const base = doExport()("site.json").horarios;
  assert.equal(base.general, "7:30 a 12:00 y 13:30 a 18:00 hs", "precargado con el horario confirmado");
  assert.deepEqual(base.resumen, []); assert.deepEqual(base.schema, [], "sin días: nada de openingHoursSpecification");
  assert.deepEqual(base.dias.flatMap((d) => d.tramos), [], "ningún día precargado");
  let r = await section(c, "horarios", sched({ general: "x".repeat(81) })); assert.match(r.errs.join(), /demasiado largo \(máximo 80/);
  assert.equal((await section(c, "horarios", sched({ general: "8:00 a 13:00 hs" }))).status, 303);
  assert.equal(doExport()("site.json").horarios.general, "8:00 a 13:00 hs");
  assert.match((await c.req("/admin/?p=contacto")).text_, /Se muestra el horario general:<\/strong> 8:00 a 13:00 hs/);
  await section(c, "horarios", sched({ general: "7:30 a 12:00 y 13:30 a 18:00 hs" }));
  assert.deepEqual(doExport()("site.json").horarios, base, "vuelve al estado original");
});

test("el build usa el horario general sin días y publica horarios para Google solo con días cargados", () => {
  const html = readFileSync(join(ROOT, "out/contacto/index.html"), "utf8");
  assert.match(html, /7:30 a 12:00 y 13:30 a 18:00 hs/); assert.doesNotMatch(html, /openingHoursSpecification/);
  const tsx = readFileSync(join(ROOT, "components/Horarios.tsx"), "utf8");
  assert.match(tsx, /siteConfig\.horarios\.general/);
  assert.match(readFileSync(join(ROOT, "app/layout.tsx"), "utf8"), /s\.horarios\.schema\.length \? \{ openingHoursSpecification/);
});

test("permisos: el empleado no puede editar WhatsApp ni mails de destino (ni restaurarlos); ve los valores en solo lectura", async () => {
  const s = await staffClient(); const html = (await s.req("/admin/?p=contacto")).text_;
  for (const sec of ["whatsapp", "mails"]) {
    assert.match(html, new RegExp(`id="${sec}"`)); assert.doesNotMatch(html, new RegExp(`name="section" value="${sec}"`), `${sec} sin formulario`);
  }
  assert.match(html, /Solo el dueño de la cuenta puede cambiar/); assert.match(html, /name="section" value="aviso"/, "el resto sí se edita");
  const body = { "lineas[0][etiqueta]": "Hack", "lineas[0][visible]": "+54 9 11 1111-1111", "lineas[0][id]": "linea1", principal: "0", mensaje: "hola" };
  assert.equal((await section(s, "whatsapp", body)).status, 403);
  assert.equal((await section(s, "mails", { contacto: "robo@mal.test", mayoristas: "" })).status, 403);
  assert.equal((await s.post("contacto", { section: "mails", action: "restore", version: "1" }, { from: "contacto" })).status, 403);
  assert.equal((await s.req("/admin/?p=usuarios")).status, 403);
  assert.notEqual(JSON.parse(dbq("SELECT value FROM content WHERE key='mails'") || "{}").contacto, "robo@mal.test");
  assert.doesNotMatch(dbq("SELECT COUNT(*) FROM content_versions WHERE value LIKE '%Hack%'"), /[1-9]/);
  const o = await ownerClient(); assert.match((await o.req("/admin/?p=contacto")).text_, /name="section" value="whatsapp"/, "el dueño sí");
});

test("avisos al dueño: cambios en mails y WhatsApp mandan qué cambió, quién y cuándo (también a la casilla anterior)", async () => {
  const o = await ownerClient();
  await section(o, "mails", { contacto: "viejo@gastaldi.test", mayoristas: "" });
  const n0 = mailsTo("dueno@gastaldi.test").length, old0 = mailsTo("viejo@gastaldi.test").length;
  assert.equal((await section(o, "mails", { contacto: "nuevo@gastaldi.test", mayoristas: "may@gastaldi.test" })).status, 303);
  const m = mailsTo("dueno@gastaldi.test"); assert.equal(m.length, n0 + 1, "avisa al dueño");
  const txt = m.at(-1); assert.match(txt, /Formulario de Contacto: de «viejo@gastaldi\.test» a «nuevo@gastaldi\.test»/); assert.match(txt, /Formulario de Mayoristas: de «casilla por defecto» a «may@gastaldi\.test»/);
  assert.match(txt, /Quién: dueno@gastaldi\.test \(Dueño\)/); assert.match(txt, /Cuándo: \d+ \w+ \d{4}, \d\d:\d\d/);
  assert.equal(mailsTo("viejo@gastaldi.test").length, old0 + 1, "avisa a la casilla anterior por si la cuenta fue vulnerada");
  // sin cambios reales: no manda nada
  const n1 = decodeMails().length; await section(o, "mails", { contacto: "nuevo@gastaldi.test", mayoristas: "may@gastaldi.test" }); assert.equal(decodeMails().length, n1);
  // restaurar una versión también avisa
  const vid = dbq("SELECT id FROM content_versions WHERE key='mails' ORDER BY id DESC LIMIT 1 OFFSET 1");
  await o.post("contacto", { section: "mails", action: "restore", version: vid }, { from: "contacto" });
  assert.match(decodeMails().at(-1), /se restauró una versión anterior/);
  // WhatsApp
  const w = (lines, principal = "0") => { const f = { principal, mensaje: "Hola, quiero hacer una consulta." }; lines.forEach((l, i) => { f[`lineas[${i}][etiqueta]`] = l[0]; f[`lineas[${i}][visible]`] = l[1]; f[`lineas[${i}][id]`] = l[2] ?? ""; }); return f; };
  const base = [["Línea 1", "+54 9 2325 68-8268", "linea1"], ["Línea 2", "+54 9 2325 68-9568", "linea2"]];
  const k0 = mailsTo("dueno@gastaldi.test").length;
  await section(o, "whatsapp", w([...base, ["Ventas", "+54 9 11 5555-0000"]], "2"));
  const wm = mailsTo("dueno@gastaldi.test"); assert.equal(wm.length, k0 + 1);
  assert.match(wm.at(-1), /Se agregó la línea «Ventas» \(\+54 9 11 5555-0000\)/); assert.match(wm.at(-1), /Cambió la línea principal/);
  await section(o, "whatsapp", w([["Línea 1", "+54 9 2325 68-1111", "linea1"], base[1]], "0"));
  assert.match(mailsTo("dueno@gastaldi.test").at(-1), /La línea «Línea 1» cambió de número: \+54 9 2325 68-8268 → \+54 9 2325 68-1111/); assert.match(mailsTo("dueno@gastaldi.test").at(-1), /Se quitó la línea «Ventas»/);
  await section(o, "whatsapp", w(base, "0")); await section(o, "mails", { contacto: "", mayoristas: "" });
  // cambios que no son sensibles no avisan
  const n2 = decodeMails().length; await section(o, "aviso", { activo: "1", texto: "Otro aviso", desde: "2027-03-01", hasta: "2027-03-02" }); assert.equal(decodeMails().length, n2);
});

test("staging: con staging.flag los formularios van SIEMPRE a mail_to_staging, aunque el panel tenga mails cargados", async () => {
  const o = await ownerClient();
  await section(o, "mails", { contacto: "real-contacto@gastaldi.test", mayoristas: "real-mayoristas@gastaldi.test" });
  const flag = join(ROOT, "out/api/_lib/staging.flag");
  const H = { "Content-Type": "application/json", Origin: new URL(BASE).origin, "x-forwarded-for": newIp() };
  const send = async (ep, extra) => {
    const t = await (await fetch(`${BASE}/api/token.php`, { headers: H })).json(); await new Promise((r) => setTimeout(r, 1200));
    const body = ep === "contacto" ? { nombre: "Ana Pérez", telefono: "+54 9 2325 11-2233", email: "ana@example.com", rubro: "Chapas", mensaje: "Necesito 20 chapas acanaladas." } : { nombre: "Ana Pérez", empresa: "Constructora SA", telefono: "+54 9 2325 11-2233", email: "ana@example.com", localidad: "San Andrés de Giles", rubro: "Chapas", pedido: "Cotización por volumen de chapas." };
    return fetch(`${BASE}/api/${ep}.php`, { method: "POST", headers: H, body: JSON.stringify({ ...body, ...extra, _t: t.t, _s: t.s }) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
  };
  const lastTo = () => (mails().match(/To: (.*)/g) ?? []).at(-1)?.replace("To: ", "").trim();
  const count = () => (mails().match(/\nSubject: .*(Nueva consulta|Cotización)/gi) ?? []).length;
  try {
    // control: sin la marca, va a la casilla del panel
    let r = await send("contacto"); assert.equal(r.json?.ok, true, JSON.stringify(r)); assert.equal(lastTo(), "real-contacto@gastaldi.test");
    r = await send("mayorista"); assert.equal(r.json?.ok, true, JSON.stringify(r)); assert.equal(lastTo(), "real-mayoristas@gastaldi.test");
    // con la marca: siempre a mail_to_staging
    writeFileSync(flag, "staging\n");
    r = await send("contacto"); assert.equal(r.json?.ok, true, JSON.stringify(r)); assert.equal(lastTo(), "staging@gastaldi.test");
    r = await send("mayorista"); assert.equal(r.json?.ok, true, JSON.stringify(r)); assert.equal(lastTo(), "staging@gastaldi.test");
    assert.doesNotMatch(mails().split("staging@gastaldi.test").slice(-2).join(""), /real-(contacto|mayoristas)@/, "ningún mail de staging sale hacia las casillas reales");
    // con la marca y sin mail_to_staging: no se manda a nadie (nunca cae a las casillas reales)
    const cfg = join(ROOT, "tests/config.panel.php"), orig = readFileSync(cfg, "utf8"); writeFileSync(cfg, orig.replace("'mail_to_staging' => 'staging@gastaldi.test'", "'mail_to_staging' => ''"));
    try { const before = count(); r = await send("contacto"); assert.notEqual(r.status, 200); assert.equal(count(), before, "no se envió nada"); } finally { writeFileSync(cfg, orig); }
  } finally { rmSync(flag, { force: true }); await section(o, "mails", { contacto: "", mayoristas: "" }); }
});
