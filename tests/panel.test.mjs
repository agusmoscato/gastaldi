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

/* ===================== Etapa 4: subidas, rubros y productos ===================== */
import sharp from "sharp";
const UP = join(DATA, "uploads");
const ORIGIN = new URL(BASE).origin;
/** Token CSRF de la sesión (sale de cualquier pantalla con formulario). */
const csrfOf = async (c) => c.csrf((await c.req("/admin/?p=productos")).text_);
const api = async (c, a, { id, i, body, json, tok, origin = ORIGIN } = {}) => {
  const qs = `&a=${a}` + (id ? `&id=${id}` : "") + (i !== undefined ? `&i=${i}` : "");
  const headers = { ...(tok !== null && a !== "status" ? { "X-CSRF-Token": tok ?? (await csrfOf(c)) } : {}), ...(origin ? { Origin: origin } : {}), ...(json ? { "content-type": "application/json" } : {}) };
  const r = await fetch(`${BASE}/admin/?p=upload${qs}`, { method: a === "status" ? "GET" : "POST", redirect: "manual", body: json ? JSON.stringify(json) : body, headers: { cookie: c.cookies(), "x-forwarded-for": c.ip, ...headers } });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
/** Sube un archivo completo en partes de 2 MB. Devuelve la respuesta de finish. */
async function uploadBuf(c, buf, name, kind = "image") {
  const tok = await csrfOf(c);
  const init = await api(c, "init", { tok, json: { name, size: buf.length, kind } });
  if (!init.json.ok) return init;
  for (let i = 0; i < init.json.total; i++) { const r = await api(c, "chunk", { tok, id: init.json.id, i, body: buf.subarray(i * init.json.chunk, (i + 1) * init.json.chunk) }); assert.equal(r.status, 200, JSON.stringify(r.json)); }
  return api(c, "finish", { tok, id: init.json.id });
}
const mediaFile = (m, ext) => join(UP, "media", `${m.id}.${ext}`);
const pad = (head, n = 4096) => Buffer.concat([Buffer.from(head, "binary"), Buffer.alloc(n, 0x41)]);
async function exifJpeg() {   // 400x200: izquierda roja, derecha azul · Orientation 6 (girar 90°) · con GPS
  const left = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ff0000" } }).png().toBuffer();
  return sharp({ create: { width: 400, height: 200, channels: 3, background: "#0000ff" } }).composite([{ input: left, left: 0, top: 0 }])
    .jpeg().withMetadata({ orientation: 6 }).withExifMerge({ IFD3: { GPSLatitudeRef: "S", GPSLatitude: "34/1 27/1 44/1" }, IFD0: { Make: "iPhone de prueba" } }).toBuffer();
}
const noiseJpeg = (w, h, q = 95) => sharp({ create: { width: w, height: h, channels: 3, noise: { type: "gaussian", mean: 128, sigma: 70 } } }).jpeg({ quality: q }).toBuffer();
const exifOf = (file) => JSON.parse(php("-r", "echo json_encode(@exif_read_data($argv[1]) ?: []);", file) || "{}");

test("etapa 4 · foto con EXIF: se endereza, se achica y se le borran TODOS los metadatos (GPS incluido)", async () => {
  const o = await ownerClient(); const src = await exifJpeg();
  const ex = exifOf(writeTmp("src-o6.jpg", src)); assert.equal(ex.Orientation, 6); assert.equal(ex.GPSLatitudeRef, "S", "la foto de prueba sí trae GPS");
  const r = await uploadBuf(o, src, "IMG_0001.JPG");
  assert.equal(r.status, 200, JSON.stringify(r.json)); const m = r.json.media;
  assert.equal(m.kind, "image"); assert.equal(m.status, "ready"); assert.equal(m.w, 200); assert.equal(m.h, 400, "quedó vertical (orientación aplicada)");
  const f = mediaFile(m, "jpg"); const meta = await sharp(f).metadata();
  assert.equal(meta.exif, undefined, "sin bloque EXIF"); assert.equal(meta.orientation, undefined);
  assert.deepEqual(exifOf(f).GPSLatitude, undefined); assert.doesNotMatch(readFileSync(f).toString("latin1"), /iPhone de prueba|GPS/);
  const px = async (y) => [...(await sharp(f).extract({ left: 100, top: y, width: 1, height: 1 }).raw().toBuffer())];
  const [top, bottom] = [await px(20), await px(380)];
  assert.ok(top[0] > 200 && top[2] < 60, "arriba quedó el rojo: " + top); assert.ok(bottom[2] > 200 && bottom[0] < 60, "abajo el azul: " + bottom);
  assert.ok(existsSync(join(UP, "media", `${m.id}-t.jpg`)), "miniatura");
  // se ve solo con sesión, con cabeceras seguras
  assert.equal((await new C().req(`/admin/?p=media&id=${m.id}`)).status, 401);
  const g = await o.req(`/admin/?p=media&id=${m.id}`); assert.equal(g.status, 200); assert.equal(g.headers.get("content-type"), "image/jpeg");
  assert.equal(g.headers.get("x-content-type-options"), "nosniff"); assert.match(g.headers.get("content-security-policy"), /sandbox/);
  assert.match(readFileSync(join(UP, ".htaccess"), "utf8"), /Require all denied/);
  assert.match(dbq(`SELECT action||' '||detail FROM audit_log WHERE action='media.upload' ORDER BY id DESC LIMIT 1`), /IMG_0001\.JPG/);
});
function writeTmp(name, buf) { const p = join(DATA, name); writeFileSync(p, buf); return p; }

test("etapa 4 · fotos de más de 3000 px se achican en el servidor aunque el navegador no lo haya hecho", async () => {
  const o = await ownerClient(); const big = await noiseJpeg(3600, 2400, 80);
  assert.ok(big.length > 2 * 1024 * 1024, "ocupa varias partes"); const r = await uploadBuf(o, big, "grande.jpg");
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.media.w, 3000); assert.equal(r.json.media.h, 2000);
});

test("etapa 4 · subida cortada: «status» dice qué llegó y se retoma sin empezar de cero", async () => {
  const o = await ownerClient(); const tok = await csrfOf(o); const buf = await noiseJpeg(2400, 1800, 92);
  const init = await api(o, "init", { tok, json: { name: "corte.jpg", size: buf.length, kind: "image" } });
  assert.equal(init.status, 200); const { id, total, chunk } = init.json; assert.ok(total >= 2, "al menos 2 partes");
  assert.equal((await api(o, "chunk", { tok, id, i: 0, body: buf.subarray(0, chunk) })).status, 200);
  const cut = await api(o, "chunk", { tok, id, i: 1, body: buf.subarray(chunk, chunk + 1000) });   // se corta a mitad de la parte
  assert.equal(cut.status, 400); assert.match(cut.json.error, /incompleta/);
  assert.deepEqual((await api(o, "status", { id })).json.received, [0], "la parte cortada no cuenta");
  assert.equal((await api(o, "finish", { tok, id })).status, 409, "no termina con partes faltantes");
  for (let i = 1; i < total; i++) assert.equal((await api(o, "chunk", { tok, id, i, body: buf.subarray(i * chunk, (i + 1) * chunk) })).status, 200);
  const fin = await api(o, "finish", { tok, id }); assert.equal(fin.status, 200, JSON.stringify(fin.json)); assert.equal(fin.json.media.w, 2400);
  assert.ok(!existsSync(join(UP, "tmp", id)), "se limpian las partes");
  // otro usuario no ve ni toca subidas ajenas
  const tok2 = await csrfOf(o); const i2 = await api(o, "init", { tok: tok2, json: { name: "x.jpg", size: 5000, kind: "image" } });
  const m = await staffClient();
  assert.equal((await api(m, "status", { id: i2.json.id })).status, 404);
  await api(o, "cancel", { tok: tok2, id: i2.json.id }); assert.ok(!existsSync(join(UP, "tmp", i2.json.id)));
});

test("etapa 4 · se valida por el contenido real: PHP disfrazado, GIF, SVG y HTML se rechazan", async () => {
  const o = await ownerClient(); const before = readdirSync(join(UP, "media")).length;
  for (const [name, buf] of [
    ["foto.jpg", pad("<?php echo 'hola'; ?>")], ["foto.php", pad("<?php system($_GET['c']); ?>")], ["foto.gif", pad("GIF89a")],
    ["dibujo.svg", pad('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')], ["pagina.jpg", pad("<!doctype html><script>alert(1)</script>")],
    ["roto.jpg", pad("\xFF\xD8\xFF\xE0<?php echo 1; ?>")],   // firma JPEG pero no es una foto: no se puede decodificar
  ]) { const r = await uploadBuf(o, buf, name); assert.equal(r.status, 422, name + " " + JSON.stringify(r.json)); assert.equal(r.json.ok, false); }
  assert.equal(readdirSync(join(UP, "media")).length, before, "no quedó nada guardado");
  // una foto válida con código PHP escondido al final: se re-codifica y el código desaparece
  const sneaky = Buffer.concat([await noiseJpeg(300, 200), Buffer.from("<?php system('id'); ?>")]);
  const r = await uploadBuf(o, sneaky, "camuflada.php.jpg"); assert.equal(r.status, 200);
  assert.doesNotMatch(readFileSync(mediaFile(r.json.media, "jpg")).toString("latin1"), /<\?php/);
  assert.match(r.json.media.id, /^[a-f0-9]{24}$/, "se renombra: el nombre original no se usa en disco");
  assert.ok(readdirSync(join(UP, "media")).every((f) => /^[a-f0-9]{24}(-t)?\.(jpg|png|heic|mov|mp4)$/.test(f)), "nombres seguros");
});

test("etapa 4 · HEIC que el navegador no pudo convertir queda guardado para convertir al publicar · MOV se acepta como video", async () => {
  const o = await ownerClient();
  const heic = await uploadBuf(o, pad("\0\0\0\x18ftypheic\0\0\0\0mif1heic", 20000), "IMG_1234.HEIC");
  assert.equal(heic.status, 200, JSON.stringify(heic.json)); assert.equal(heic.json.media.status, "needs_convert");
  assert.ok(existsSync(mediaFile(heic.json.media, "heic")));
  const ph = await o.req(`/admin/?p=media&id=${heic.json.media.id}&v=thumb`); assert.equal(ph.headers.get("content-type"), "image/svg+xml"); assert.match(ph.text_, /Se convierte a JPG/);
  const mov = await uploadBuf(o, pad("\0\0\0\x14ftypqt  \0\0\0\0qt  ", 50000), "IMG_5678.MOV", "video");
  assert.equal(mov.status, 200, JSON.stringify(mov.json)); assert.equal(mov.json.media.kind, "video");
  const part = await o.req(`/admin/?p=media&id=${mov.json.media.id}`, { headers: { Range: "bytes=0-9" } });
  assert.equal(part.status, 206); assert.equal(part.headers.get("content-range"), `bytes 0-9/${50000 + 20}`); assert.equal(part.headers.get("content-type"), "video/quicktime");
  const mp4 = await uploadBuf(o, pad("\0\0\0\x18ftypmp42\0\0\0\0isommp42", 30000), "video.mp4", "video"); assert.equal(mp4.json.media.kind, "video");
});

test("etapa 4 · topes de tamaño, CSRF, sesión y origen en la API de subida", async () => {
  const o = await ownerClient();
  let r = await api(o, "init", { json: { name: "x.jpg", size: 41 * 1024 * 1024, kind: "image" } }); assert.equal(r.status, 400); assert.match(r.json.error, /40 MB/);
  r = await api(o, "init", { json: { name: "x.mov", size: 601 * 1024 * 1024, kind: "video" } }); assert.equal(r.status, 400); assert.match(r.json.error, /600 MB/);
  r = await api(o, "init", { json: { name: "x.jpg", size: 1000, kind: "image" }, tok: null }); assert.equal(r.status, 403, "sin token");
  r = await api(o, "init", { json: { name: "x.jpg", size: 1000, kind: "image" }, tok: "a".repeat(64) }); assert.equal(r.status, 403, "token equivocado");
  r = await api(o, "init", { json: { name: "x.jpg", size: 1000, kind: "image" }, origin: "https://evil.test" }); assert.equal(r.status, 403, "otro origen");
  r = await api(new C(), "init", { json: { name: "x.jpg", size: 1000, kind: "image" }, tok: "x" }); assert.equal(r.status, 401, "sin sesión");
  assert.equal((await o.req("/admin/?p=upload&a=init")).status, 405, "GET no sube");
  r = await api(o, "chunk", { id: "../../etc", i: 0, body: "x" }); assert.equal(r.status, 400);
});

/* ---------- Catálogo ---------- */
const prodForm = (over = {}) => ({ action: "save", nombre: "Chapa trapezoidal", rubro_id: "chapas", descripcion: "Para techos de galpones.", activo: "1", media_id: "", alt: "", foco_x: "", foco_y: "", ...over });
const flashAt = async (c, path) => { const t = (await c.req(path)).text_; return [...t.matchAll(/class="alert alert-(?:ok|err)"[^>]*>([^<]*)</g)].map((m) => m[1]).join(" | "); };
const errsOf = (r) => [...r.text_.matchAll(/class="err"[^>]*>([^<]*)</g)].map((m) => m[1]);

test("etapa 4 · sin ediciones, rubros.json y productos.json exportados son idénticos a content/data", () => {
  const ex = doExport();
  for (const f of ["rubros.json", "productos.json", "panel-media.json"]) assert.deepEqual(ex(f), seed(f), f);
  for (const f of ["site.json", "faq.json", "seo.json"]) assert.ok(existsSync(join(EXPORT, f)));
});

test("etapa 4 · lista de productos: sesión, paginado de a 20, buscador sin tildes y filtros", async () => {
  assert.match(loc(await new C().req("/admin/?p=productos")), /p=login/); assert.match(loc(await new C().req("/admin/?p=producto&nuevo=1")), /p=login/);
  const o = await ownerClient(); const total = seed("productos.json").length;
  const page = async (qs) => (await o.req(`/admin/?p=productos${qs}`)).text_;
  const rows = (html) => [...html.matchAll(/class="row-title" href="[^"]*p=producto&(?:amp;)?id=([^"&]+)"/g)].map((m) => decodeURIComponent(m[1]));
  let h = await page(""); assert.match(h, new RegExp(`${total} productos`)); assert.equal(rows(h).length, Math.min(20, total));
  if (total > 20) { assert.match(h, /class="pager"/); assert.equal(rows(await page("&pag=2")).length, Math.min(20, total - 20)); }
  assert.ok(rows(await page("&q=malla")).includes("hierros-malla-electrosoldada"));
  assert.ok(rows(await page("&q=ELECTROSOLDADA")).includes("hierros-malla-electrosoldada"), "sin distinguir mayúsculas");
  const seco = seed("productos.json").filter((p) => p.rubroId === "seco").map((p) => p.id);
  assert.deepEqual(rows(await page("&rubro=seco")).sort(), seco.slice(0, 20).sort());
  if (seco.length) assert.ok(rows(await page("&q=construccion")).some((id) => seco.includes(id)), "«construccion» encuentra el rubro «Construcción en seco»");
  assert.match(await page("&estado=pausados"), /No encontramos productos/);
  assert.match(await page("&q=zzzznada"), /No encontramos productos/);
  const x = await page('&q=<script>alert(1)</script>'); assert.doesNotMatch(x, /<script>alert/); assert.match(x, /&lt;script&gt;/);
});

let FOTO;   // una foto subida, para usar en el catálogo
test("etapa 4 · alta de producto: valida, genera un id estable, guarda la foto con su punto de foco y se exporta", async () => {
  const o = await ownerClient();
  FOTO = (await uploadBuf(o, await noiseJpeg(1200, 800), "chapa.jpg")).json.media;
  const bad = async (over, re) => { const r = await o.post("producto&nuevo=1", prodForm(over), { from: "producto&nuevo=1" }); assert.equal(r.status, 200, "con errores no redirige"); assert.match(errsOf(r).join(" | "), re); };
  await bad({ nombre: "" }, /Completá «Nombre del producto»/);
  await bad({ descripcion: "x".repeat(161) }, /demasiado largo \(máximo 160/);
  await bad({ rubro_id: "no-existe" }, /Elegí una opción|Elegí un rubro/);
  await bad({ nombre: "Chapa acanalada" }, /Ya hay un producto con ese nombre/);
  await bad({ media_id: "f".repeat(24) }, /ya no está disponible/);
  const many = {}; for (let i = 0; i < 21; i++) many[`variantes[${i}][v]`] = `Medida ${i}`; await bad(many, /Como máximo 20/);
  await bad({ "variantes[0][v]": "x".repeat(61) }, /máximo 60/);
  const r = await o.post("producto&nuevo=1", prodForm({ "variantes[0][v]": "0,50 mm", "variantes[1][v]": "Galvanizada", "variantes[2][v]": "", "variantes[3][v]": "galvanizada", destacado: "1", media_id: FOTO.id, alt: "Chapas trapezoidales apiladas", foco_x: "30", foco_y: "70.55" }), { from: "producto&nuevo=1" });
  assert.equal(r.status, 303, errsOf(r).join(" | ")); assert.match(loc(r), /p=producto&id=chapas-chapa-trapezoidal/);
  const p = doExport()("productos.json").at(-1);
  assert.deepEqual(p, { id: "chapas-chapa-trapezoidal", rubroId: "chapas", nombre: "Chapa trapezoidal", descripcion: "Para techos de galpones.", destacado: true, activo: true, variantes: ["0,50 mm", "Galvanizada"], imagen: { media: FOTO.id, alt: "Chapas trapezoidales apiladas", foco: { x: 30, y: 70.6 } } });
  const pm = doExport()("panel-media.json"); assert.equal(pm.length, 1); assert.equal(pm[0].id, FOTO.id); assert.match(pm[0].sha256, /^[a-f0-9]{64}$/);
  // renombrar no cambia el id (los links no se rompen); un segundo producto con nombre parecido en otro rubro sí se puede
  assert.equal((await o.post("producto&id=chapas-chapa-trapezoidal", prodForm({ nombre: "Chapa trapezoidal T101", media_id: FOTO.id }), { from: "producto&id=chapas-chapa-trapezoidal" })).status, 303);
  assert.ok(doExport()("productos.json").some((x) => x.id === "chapas-chapa-trapezoidal" && x.nombre === "Chapa trapezoidal T101"));
  const ed = (await o.req("/admin/?p=producto&id=chapas-chapa-trapezoidal")).text_;
  assert.match(ed, /data-imgfield/); assert.match(ed, /assets\/upload\.js/); assert.match(ed, /accept="image\/jpeg,image\/png,image\/webp,image\/avif"/); assert.match(ed, /capture="environment"/);
  assert.doesNotMatch(ed, /\sstyle="/i); assert.doesNotMatch(ed, /<script(?![^>]*\bsrc=)/i);
  assert.match((await o.req("/admin/")).text_, /Rubros y productos/, "Inicio avisa que hay cambios sin publicar");
});

test("etapa 4 · versiones de un producto: se guardan las últimas 10 y se puede volver atrás", async () => {
  const o = await ownerClient(); const id = "chapas-chapa-trapezoidal";
  for (let i = 1; i <= 11; i++) await o.post(`producto&id=${id}`, prodForm({ nombre: `Chapa trapezoidal v${i}` }), { from: `producto&id=${id}` });
  assert.equal(+dbq(`SELECT COUNT(*) FROM item_versions WHERE kind='producto' AND item_id='${id}'`), 10);
  const vid = dbq(`SELECT id FROM item_versions WHERE kind='producto' AND item_id='${id}' ORDER BY id DESC LIMIT 1 OFFSET 1`);
  assert.equal((await o.post(`producto&id=${id}`, { action: "restore", version: vid }, { from: `producto&id=${id}` })).status, 303);
  assert.equal(doExport()("productos.json").find((x) => x.id === id).nombre, "Chapa trapezoidal v10");
  assert.equal((await o.post(`producto&id=${id}`, prodForm({ nombre: "Chapa trapezoidal T101", media_id: FOTO.id, alt: "Chapas trapezoidales apiladas", foco_x: "30", foco_y: "70.6" }), { from: `producto&id=${id}` })).status, 303);
});

test("etapa 4 · pausar/activar desde la lista, papelera y recuperar", async () => {
  const o = await ownerClient(); const id = "chapas-chapa-trapezoidal";
  assert.equal((await o.post("productos", { toggle: id })).status, 303);
  assert.equal(doExport()("productos.json").find((x) => x.id === id).activo, false);
  assert.match(await flashAt(o, "/admin/?p=productos&estado=pausados"), /Pausamos el producto/);
  assert.match((await o.req("/admin/?p=productos&estado=pausados")).text_, /Chapa trapezoidal T101/);
  await o.post("productos", { toggle: id });
  assert.equal((await o.post(`producto&id=${id}`, { action: "trash" }, { from: `producto&id=${id}` })).status, 303);
  assert.ok(!doExport()("productos.json").some((x) => x.id === id), "en la papelera no se publica");
  assert.match((await o.req("/admin/?p=productos&v=papelera")).text_, /Chapa trapezoidal T101/);
  assert.equal((await o.post("productos&v=papelera", { action: "restore", kind: "producto", id }, { from: "productos&v=papelera" })).status, 303);
  assert.equal(doExport()("productos.json").at(-1).id, id, "vuelve al final");
});

test("etapa 4 · rubros: alta con dirección fija, no se borra con productos, orden por arrastre y papelera", async () => {
  const o = await ownerClient();
  let r = await o.post("rubro&nuevo=1", { action: "save", nombre: "Herramientas eléctricas", descripcion: "Amoladoras, taladros y más.", activo: "1" }, { from: "rubro&nuevo=1" });
  assert.equal(r.status, 303, errsOf(r).join()); assert.match(loc(r), /id=herramientas-electricas/);
  r = await o.post("rubro&nuevo=1", { action: "save", nombre: "Chapas", descripcion: "Otra vez.", activo: "1" }, { from: "rubro&nuevo=1" }); assert.match(errsOf(r).join(), /Ya hay un rubro con ese nombre/);
  r = await o.post("rubro&nuevo=1", { action: "save", nombre: "x".repeat(61), descripcion: "", activo: "1" }, { from: "rubro&nuevo=1" }); assert.match(errsOf(r).join(" | "), /máximo 60.*Completá «Descripción corta»/s);
  // renombrar no cambia el slug
  await o.post("rubro&id=herramientas-electricas", { action: "save", nombre: "Herramientas", descripcion: "Amoladoras, taladros y más.", activo: "1" }, { from: "rubro&id=herramientas-electricas" });
  let rs = doExport()("rubros.json"); const nuevo = rs.at(-1);
  assert.deepEqual(nuevo, { id: "herramientas-electricas", slug: "herramientas-electricas", nombre: "Herramientas", descripcion: "Amoladoras, taladros y más.", orden: seed("rubros.json").length + 1, activo: true });
  // con productos no va a la papelera
  await o.post("rubro&id=chapas", { action: "trash" }, { from: "rubro&id=chapas" });
  assert.match(await flashAt(o, "/admin/?p=rubro&id=chapas"), /tiene \d+ productos/); assert.ok(doExport()("rubros.json").some((x) => x.id === "chapas"));
  // ordenar: el nuevo primero
  const ids = rs.map((x) => x.id); const order = ["herramientas-electricas", ...ids.filter((x) => x !== "herramientas-electricas")];
  const form = new URLSearchParams(); form.append("action", "order"); for (const x of order) form.append("orden[]", x);
  const g = await o.req("/admin/?p=productos&v=rubros"); assert.match(g.text_, /data-sortable/); form.append("_csrf", o.csrf(g.text_));
  r = await fetch(`${BASE}/admin/?p=productos&v=rubros`, { method: "POST", redirect: "manual", body: form, headers: { cookie: o.cookies(), "x-forwarded-for": o.ip, "content-type": "application/x-www-form-urlencoded" } }); assert.equal(r.status, 303);
  rs = doExport()("rubros.json"); assert.deepEqual(rs.map((x) => x.id), order); assert.deepEqual(rs.map((x) => x.orden), order.map((_, i) => i + 1));
  // una lista vieja (falta un rubro) no se aplica
  const bad = new URLSearchParams(); bad.append("action", "order"); for (const x of order.slice(1)) bad.append("orden[]", x); bad.append("_csrf", o.csrf((await o.req("/admin/?p=productos&v=rubros")).text_));
  await fetch(`${BASE}/admin/?p=productos&v=rubros`, { method: "POST", redirect: "manual", body: bad, headers: { cookie: o.cookies(), "x-forwarded-for": o.ip, "content-type": "application/x-www-form-urlencoded" } });
  assert.deepEqual(doExport()("rubros.json").map((x) => x.id), order);
  // pausar un rubro: se exporta con activo=false (la web lo oculta junto con sus productos)
  await o.post("productos&v=rubros", { toggle: "herramientas-electricas" }, { from: "productos&v=rubros" });
  assert.equal(doExport()("rubros.json")[0].activo, false);
  // papelera → recuperar → borrar para siempre (solo dueño)
  await o.post("rubro&id=herramientas-electricas", { action: "trash" }, { from: "rubro&id=herramientas-electricas" });
  assert.ok(!doExport()("rubros.json").some((x) => x.id === "herramientas-electricas"));
  const s = await staffClient(); assert.doesNotMatch((await s.req("/admin/?p=productos&v=papelera")).text_, /Borrar para siempre/);
  await s.post("productos&v=papelera", { action: "purge", kind: "rubro", id: "herramientas-electricas" }, { from: "productos&v=papelera" });
  assert.equal(dbq("SELECT COUNT(*) FROM rubros WHERE id='herramientas-electricas'"), "1", "el empleado no borra definitivo");
  await o.post("productos&v=papelera", { action: "purge", kind: "rubro", id: "herramientas-electricas" }, { from: "productos&v=papelera" });
  assert.equal(dbq("SELECT COUNT(*) FROM rubros WHERE id='herramientas-electricas'"), "0");
  // volver al orden original
  const back = new URLSearchParams(); back.append("action", "order"); for (const x of ids.filter((x) => x !== "herramientas-electricas")) back.append("orden[]", x); back.append("_csrf", o.csrf((await o.req("/admin/?p=productos&v=rubros")).text_));
  await fetch(`${BASE}/admin/?p=productos&v=rubros`, { method: "POST", redirect: "manual", body: back, headers: { cookie: o.cookies(), "x-forwarded-for": o.ip, "content-type": "application/x-www-form-urlencoded" } });
  assert.deepEqual(doExport()("rubros.json"), seed("rubros.json"));
});

test("etapa 4 · ordenar productos de un rubro reusa sus lugares: el resto del catálogo no se mueve", async () => {
  const o = await ownerClient(); const before = doExport()("productos.json");
  const ch = before.filter((p) => p.rubroId === "chapas").map((p) => p.id); assert.ok(ch.length >= 2);
  const rev = [...ch].reverse();
  const f = new URLSearchParams(); f.append("action", "order"); for (const x of rev) f.append("orden[]", x); f.append("_csrf", o.csrf((await o.req("/admin/?p=productos&v=ordenar&rubro=chapas")).text_));
  const r = await fetch(`${BASE}/admin/?p=productos&v=ordenar&rubro=chapas`, { method: "POST", redirect: "manual", body: f, headers: { cookie: o.cookies(), "x-forwarded-for": o.ip, "content-type": "application/x-www-form-urlencoded" } }); assert.equal(r.status, 303);
  const after = doExport()("productos.json");
  assert.deepEqual(after.filter((p) => p.rubroId === "chapas").map((p) => p.id), rev);
  assert.deepEqual(after.filter((p) => p.rubroId !== "chapas").map((p) => p.id), before.filter((p) => p.rubroId !== "chapas").map((p) => p.id), "los demás quedan igual");
  const slots = (arr) => arr.map((p, i) => (p.rubroId === "chapas" ? i : null)).filter((x) => x !== null);
  assert.deepEqual(slots(after), slots(before), "ocupan las mismas posiciones");
});

test("etapa 4 · el empleado edita el catálogo; el historial registra quién hizo qué", async () => {
  const s = await staffClient();
  const r = await s.post("producto&id=chapas-chapa-trapezoidal", prodForm({ nombre: "Chapa trapezoidal T101", descripcion: "Editado por el empleado.", media_id: FOTO.id, alt: "Chapas trapezoidales apiladas", foco_x: "30", foco_y: "70.6", "variantes[0][v]": "0,50 mm" }), { from: "producto&id=chapas-chapa-trapezoidal" });
  assert.equal(r.status, 303);
  assert.match(dbq("SELECT user_email||' '||action||' '||detail FROM audit_log WHERE action='producto.save' ORDER BY id DESC LIMIT 1"), /emp3@gastaldi\.test producto\.save Chapa trapezoidal T101/);
  const o = await ownerClient(); assert.match((await o.req("/admin/?p=historial")).text_, /Editó el producto/);
});

test("etapa 4 · HEIC que no se pudo convertir al publicar: el panel lo marca en esa foto y la publicación sigue con la foto anterior", async () => {
  const o = await ownerClient(); const id = "chapas-chapa-lisa-laminada"; const from = `producto&id=${id}`;
  const base = { nombre: "Chapa lisa laminada", descripcion: "Para trabajos a medida y corte láser.", destacado: "1" };
  const h = (await uploadBuf(o, pad("\0\0\0\x18ftypheic\0\0\0\0mif1heic", 20000), "IMG_9999.HEIC")).json.media;
  assert.equal((await o.post(from, prodForm({ ...base, media_id: h.id }), { from })).status, 303);
  let ex = doExport(); assert.equal(ex("productos.json").find((x) => x.id === id).imagen.media, h.id);
  assert.equal(ex("panel-media.json").find((x) => x.id === h.id).status, "needs_convert", "la publicación intenta convertirla");
  const rep = writeTmp("reporte.json", JSON.stringify({ ok: [], failed: [{ id: h.id, error: "heif-convert: Unsupported feature: Unsupported codec" }] }));
  const cli = join(process.env.GASTALDI_PRIVATE, "app/cli/media-report.php");
  assert.match(php(cli, rep), /1 marcadas con error/); assert.match(php(cli, rep), /0 marcadas/, "aplicar dos veces no duplica");
  ex = doExport(); assert.equal(ex("productos.json").find((x) => x.id === id).imagen, undefined, "la web vuelve a la foto anterior");
  assert.ok(!ex("panel-media.json").some((x) => x.id === h.id), "no se reintenta en cada publicación");
  assert.match((await o.req(`/admin/?p=${from}`)).text_, /No pudimos convertir esta foto \(formato HEIC del iPhone\)/);
  assert.match((await o.req("/admin/?p=productos&q=lisa")).text_, /Foto con error/);
  assert.match((await o.req("/admin/")).text_, /Hay 1 foto que no se pudo publicar/);
  assert.match((await o.req(`/admin/?p=media&id=${h.id}&v=thumb`)).text_, /No se pudo convertir/);
  assert.match(dbq("SELECT detail FROM audit_log WHERE action='media.convert_failed' ORDER BY id DESC LIMIT 1"), /Unsupported codec/);
  // al subir otra foto (o quitarla) el aviso desaparece
  assert.equal((await o.post(from, prodForm({ ...base, media_id: "" }), { from })).status, 303);
  assert.doesNotMatch((await o.req("/admin/")).text_, /no se pudo publicar/);
});

test("etapa 4 · [Chromium, celular] foto grande: se achica a 3000 px y sin GPS en el navegador, muestra el progreso y tras un corte se retoma sin empezar de cero", { timeout: 240000 }, async () => {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: { "x-forwarded-for": newIp() },
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
    const page = await ctx.newPage();
    await page.goto(BASE + "/admin/?p=login"); await page.fill("#email", OWNER.email); await page.fill("#password", OWNER.pw);
    await Promise.all([page.waitForURL(/p=inicio|admin\/$/), page.click("form button[type=submit]")]);
    await page.goto(BASE + "/admin/?p=producto&id=chapas-chapa-acanalada");
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, noise: { type: "gaussian", mean: 128, sigma: 60 } } }).jpeg({ quality: 92 })
      .withExifMerge({ IFD3: { GPSLatitudeRef: "S", GPSLatitude: "34/1 27/1 44/1" }, IFD0: { Make: "iPhone de prueba" } }).toBuffer();
    assert.equal(exifOf(writeTmp("cel.jpg", big)).GPSLatitudeRef, "S");
    const seen = { init: [], chunk: [] }; let first = null;
    page.on("request", (rq) => { const u = rq.url(); if (/a=init/.test(u)) seen.init.push(JSON.parse(rq.postData())); const m = u.match(/a=chunk.*&i=(\d+)/); if (m) { seen.chunk.push(+m[1]); if (m[1] === "0" && !first) first = rq.postDataBuffer(); } });
    let cuts = 4;   // la parte 1 falla 4 veces seguidas (intento + 3 reintentos automáticos): aparece «Reintentar»
    await page.route(/a=chunk.*&i=1$/, (route) => (cuts-- > 0 ? route.abort("internetdisconnected") : route.continue()));
    await page.setInputFiles("#img-pick", { name: "IMG_0001.JPG", mimeType: "image/jpeg", buffer: big });
    await page.waitForFunction(() => document.querySelector("[data-bar]").value > 0, null, { timeout: 30000 });
    await page.locator("[data-up-retry]").waitFor({ state: "visible", timeout: 60000 });
    assert.match(await page.textContent("[data-up-text]"), /Se cortó la conexión/);
    assert.ok(await page.isVisible("progress[data-bar]"));
    await page.click("[data-up-retry]");
    await page.waitForFunction(() => /Foto subida/.test(document.querySelector("[data-up-text]").textContent), null, { timeout: 60000 });
    assert.equal(seen.init.length, 1, "no se volvió a empezar"); assert.equal(seen.chunk.filter((i) => i === 0).length, 1, "la parte 0 se mandó una sola vez");
    assert.ok(seen.init[0].size < big.length, `el navegador la achicó: ${seen.init[0].size} < ${big.length}`); assert.match(seen.init[0].name, /\.jpg$/);
    assert.doesNotMatch(first.subarray(0, 4096).toString("latin1"), /Exif|GPS|iPhone de prueba/, "lo que viaja ya no tiene metadatos");
    const id = await page.inputValue("[data-media]"); assert.match(id, /^[a-f0-9]{24}$/);
    assert.equal(dbq(`SELECT w||'x'||h FROM media WHERE id='${id}'`), "3000x2250");
    assert.equal(exifOf(join(UP, "media", `${id}.jpg`)).GPSLatitudeRef, undefined);
    // punto de foco: tocar la foto arriba a la izquierda y guardar
    const box = await page.locator("[data-img]").boundingBox();
    await page.locator("[data-focus-box]").click({ position: { x: box.width * 0.25, y: box.height * 0.2 } });
    await page.fill("#f-alt", "Chapas acanaladas en el depósito");
    await Promise.all([page.waitForURL(/p=producto&id=chapas-chapa-acanalada/), page.click("[data-item-form] .form-actions button[type=submit]")]);
    const p = doExport()("productos.json").find((x) => x.id === "chapas-chapa-acanalada");
    assert.equal(p.imagen.media, id); assert.ok(Math.abs(p.imagen.foco.x - 25) <= 2 && Math.abs(p.imagen.foco.y - 20) <= 2, JSON.stringify(p.imagen.foco));
    assert.equal(p.imagen.alt, "Chapas acanaladas en el depósito");
  } finally { await browser.close(); }
});

test("etapa 4 · build: el producto nuevo, su foto optimizada y su punto de foco llegan al HTML estático", { timeout: 600000 }, async () => {
  const tmp = join(DATA, "build-data"); rmSync(tmp, { recursive: true, force: true });
  sql("UPDATE productos SET destacado=0 WHERE id='chapas-chapa-trapezoidal'");   // un no destacado que en el panel va primero en Chapas
  php(join(process.env.GASTALDI_PRIVATE, "app/cli/export-content.php"), tmp);
  const ex = JSON.parse(readFileSync(join(tmp, "productos.json"), "utf8"));
  const chapas = ex.filter((p) => p.rubroId === "chapas" && p.activo);
  assert.equal(chapas[0].id, "chapas-chapa-trapezoidal", "en el export (orden del panel) va primero");
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, env: process.env, encoding: "utf8", stdio: "pipe", maxBuffer: 256 * 1024 * 1024 });
  // build sin caché de webpack: con la caché caliente y el JSON de fotos recién cambiado, webpack 5 a veces falla adentro (WasmHash) — en CI y en la publicación el build siempre es limpio
  const build = () => { rmSync(join(ROOT, ".next/cache"), { recursive: true, force: true }); run(process.execPath, ["scripts/gen-php-data.mjs"]); run(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "build"]); };
  // se pone el export en content/data (guardando una copia en memoria de cada archivo) y se restaura byte a byte al final
  const DATA_DIR = join(ROOT, "content/data"); const saved = {};
  for (const f of readdirSync(tmp)) { const p = join(DATA_DIR, f); saved[f] = existsSync(p) ? readFileSync(p) : null; }
  const manifest = join(ROOT, "content/media.panel.generated.json"); const savedManifest = existsSync(manifest) ? readFileSync(manifest) : null;
  try {
    for (const f of readdirSync(tmp)) writeFileSync(join(DATA_DIR, f), readFileSync(join(tmp, f)));
    const n = JSON.parse(readFileSync(join(tmp, "panel-media.json"), "utf8")).length; assert.ok(n >= 1);
    let out = run(process.execPath, ["scripts/panel-media.mjs", "--src", join(UP, "media")]); assert.match(out, new RegExp(`${n} procesadas`));
    out = run(process.execPath, ["scripts/panel-media.mjs", "--src", join(UP, "media")]); assert.match(out, new RegExp(`0 procesadas, ${n} reusadas`), "segunda corrida: todo de la caché");
    assert.ok(existsSync(join(ROOT, `public/media/p/${FOTO.id}-640.webp`)));
    build();   // usa content/data recién exportado
    const html = readFileSync(join(ROOT, "out/productos/index.html"), "utf8");
    assert.match(html, /Chapa trapezoidal T101/); assert.match(html, new RegExp(`/media/p/${FOTO.id}-640\\.avif`)); assert.match(html, /object-position:30% 70\.6%/);
    assert.match(html, /0,50 mm/);
    // destacados: primero dentro de su rubro y con la marca
    const pos = (n) => html.indexOf(`>${n}</h3>`);
    for (const p of chapas.filter((p) => p.destacado)) assert.ok(pos(p.nombre) > 0 && pos(p.nombre) < pos("Chapa trapezoidal T101"), `${p.nombre} (destacado) va antes que el no destacado`);
    const activeRubros = new Set(JSON.parse(readFileSync(join(tmp, "rubros.json"), "utf8")).filter((r) => r.activo).map((r) => r.id));
    assert.equal((html.match(/>Destacado<\/span>/g) ?? []).length, ex.filter((p) => p.activo && p.destacado && activeRubros.has(p.rubroId)).length, "una marca por destacado");
    const cel = doExport()("productos.json").find((x) => x.id === "chapas-chapa-acanalada").imagen;
    assert.match(html, new RegExp(`object-position:${cel.foco.x}% ${cel.foco.y}%`.replace(/\./g, "\\.")), "también el foco elegido tocando la foto en el celular");
  } finally {
    for (const [f, b] of Object.entries(saved)) { const p = join(DATA_DIR, f); if (b === null) rmSync(p, { force: true }); else writeFileSync(p, b); }
    if (savedManifest === null) rmSync(manifest, { force: true }); else writeFileSync(manifest, savedManifest);
    rmSync(join(ROOT, "public/media/p"), { recursive: true, force: true });
    build();   // deja out/ como estaba
  }
});

/* =============================== Etapa 5: Inicio y Nosotros =============================== */
/** Objeto → campos de formulario como los arma el navegador (a[b][0][c]). true → "1"; false y null no se mandan. */
const toForm = (o, pre = "", f = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const n = pre ? `${pre}[${k}]` : k;
    if (v === null || v === false || v === undefined) continue;
    if (typeof v === "object") toForm(v, n, f); else f[n] = v === true ? "1" : String(v);
  }
  return f;
};
const seedSec = (file, sec) => structuredClone(seed(file)[sec]);
const tinyVideo = (secs = 3) => { const f = join(DATA, `v${secs}.mp4`); execFileSync(require_ffmpeg(), ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=size=640x360:rate=24:duration=${secs}`, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", f]); return readFileSync(f); };
function require_ffmpeg() { return execFileSync(process.execPath, ["-e", "process.stdout.write(require('ffmpeg-static'))"], { cwd: ROOT, encoding: "utf8" }); }
const S5 = {};   // ids de lo que se sube en estas pruebas (lo usa la prueba del build)

test("etapa 5 · sin ediciones, inicio.json y nosotros.json exportados son idénticos a content/data", () => {
  const ex = doExport();
  for (const f of ["inicio.json", "nosotros.json"]) assert.deepEqual(ex(f), seed(f), f);
  assert.equal(ex("panel-media.json").filter((m) => m.kind === "video").length, 0);
});

test("etapa 5 · Página de inicio y Nosotros: con sesión, todas las secciones, y el empleado también edita", async () => {
  const anon = new C();
  for (const p of ["home", "nosotros"]) assert.match(loc(await anon.req(`/admin/?p=${p}`)), /p=login/);
  const o = await ownerClient();
  const home = (await o.req("/admin/?p=home")).text_;
  for (const id of ["portada", "franja", "ventana", "laser", "porque", "galeria", "cta"]) assert.match(home, new RegExp(`<section class="card sec" id="${id}"`), id);
  assert.match(home, /data-vidfield/); assert.match(home, /data-galfield/); assert.match(home, /Cuadrícula \(rubros\)/);
  const nos = (await o.req("/admin/?p=nosotros")).text_;
  for (const id of ["historia", "n-fotos", "n-video", "n-local", "n-zona", "equipo"]) assert.match(nos, new RegExp(`id="${id}"`), id);
  assert.match(nos, /data-rte/); assert.match(nos, /Nombre \(opcional\)/);
  assert.match(home, /La web muestra hoy estas \d+ fotos|No hay fotos/, "galería sin fotos propias: se ven las de hoy (o el aviso)");
  const st = await staffClient();
  const r = await section(st, "n-zona", toForm({ ...seedSec("nosotros.json", "zona"), activo: false }), "nosotros");
  assert.equal(r.status, 303, JSON.stringify(r.errs)); assert.equal(doExport()("nosotros.json").zona.activo, false);
});

test("etapa 5 · textos de Inicio: validación, franja con {rubros} y «Desde 1970», corte láser con sus 4 cajitas, «Por qué Gastaldi»", async () => {
  const o = await ownerClient();
  const p = seedSec("inicio.json", "portada");
  let r = await section(o, "portada", toForm({ ...p, titulo: "" }), "home"); assert.equal(r.status, 200); assert.ok(r.errs.some((e) => /Completá «Título»/.test(e)), r.errs.join());
  r = await section(o, "portada", toForm({ ...p, botonProductos: "x".repeat(40) }), "home"); assert.ok(r.errs.some((e) => /demasiado largo/.test(e)));
  r = await section(o, "portada", toForm({ ...p, titulo: "Materiales para tu obra en Giles" }), "home"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  assert.equal(doExport()("inicio.json").portada.titulo, "Materiales para tu obra en Giles");
  const fr = seedSec("inicio.json", "franja");
  r = await section(o, "franja", toForm({ items: fr.items.map((i) => ({ ...i, activo: false })) }), "home"); assert.ok(r.errs.some((e) => /al menos un dato prendido/.test(e)));
  r = await section(o, "franja", toForm({ items: fr.items.map((i, n) => ({ ...i, icono: n === 0 ? "<script>" : i.icono })) }), "home"); assert.ok(r.errs.some((e) => /Elegí una opción/.test(e)));
  r = await section(o, "franja", toForm({ items: fr.items.map((i) => ({ ...i, activo: true })) }), "home"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  const exFr = doExport()("inicio.json").franja.items;
  assert.equal(exFr.length, 5); assert.ok(exFr.every((i) => i.activo)); assert.equal(exFr[0].titulo, "{rubros} rubros"); assert.equal(exFr[4].titulo, "Desde 1970");
  const la = seedSec("inicio.json", "laser");
  r = await section(o, "laser", toForm({ ...la, cajas: la.cajas.slice(0, 3) }), "home"); assert.ok(r.errs.some((e) => /al menos 4/.test(e)), r.errs.join());
  r = await section(o, "laser", toForm({ ...la, activo: false, cajas: [la.cajas[1], la.cajas[0], la.cajas[2], la.cajas[3]] }), "home"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  const exLa = doExport()("inicio.json").laser; assert.equal(exLa.activo, false); assert.equal(exLa.cajas[0].titulo, "Tu diseño");
  r = await section(o, "porque", toForm({ items: [{ icono: "truck", titulo: "Entrega en obra", texto: "Llevamos el material a tu obra en Giles y la zona." }, { icono: "advice", titulo: "Asesoramiento", texto: "Te ayudamos a elegir." }] }), "home");
  assert.equal(r.status, 303, JSON.stringify(r.errs));
  assert.deepEqual(doExport()("inicio.json").porque.items.map((i) => i.icono), ["truck", "advice"]);
});

test("etapa 5 · historia con formato: queda solo negrita, cursiva, párrafos, listas y links seguros", async () => {
  const o = await ownerClient();
  const dirty = `<p>Hola <b>negrita</b> e <i>itálica</i></p><div>Div como párrafo</div><script>alert(1)</script><p onclick="x()" style="color:red">Click <a href="javascript:alert(2)">malo</a> <a href="https://egastaldi.com.ar/productos/" onmouseover="y()">bueno</a> <a href="mailto:ventas@egastaldi.com.ar">mail</a> <a href="//evil.example">sin esquema</a></p><ul><li>uno</li><li style="color:red">dos <span class="x">tres</span></li></ul><img src=x onerror=alert(3)><iframe src="https://evil.example"></iframe><h2>Título suelto</h2>`;
  let r = await section(o, "historia", { titulo: "Una empresa familiar", html: dirty }, "nosotros"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  const html = doExport()("nosotros.json").historia.html;
  assert.equal(html, '<p>Hola <strong>negrita</strong> e <em>itálica</em></p><p>Div como párrafo</p><p>Click malo <a href="https://egastaldi.com.ar/productos/" rel="noopener noreferrer" target="_blank">bueno</a> <a href="mailto:ventas@egastaldi.com.ar">mail</a> sin esquema</p><ul><li>uno</li><li>dos tres</li></ul><p>Título suelto</p>');
  r = await section(o, "historia", { titulo: "Una empresa familiar", html: "<p> </p><script>x</script>" }, "nosotros"); assert.ok(r.errs.some((e) => /Completá «Texto»/.test(e)));
  r = await section(o, "historia", { titulo: "Una empresa familiar", html: `<p>Gastaldi nació en <strong>1970</strong>, en San Andrés de Giles.</p><ul><li>Maderas</li><li>Materiales</li></ul>` }, "nosotros");
  assert.equal(r.status, 303);
  const page = (await o.req("/admin/?p=nosotros")).text_;
  assert.match(page, /&lt;strong&gt;1970&lt;\/strong&gt;/, "en el panel el HTML va escapado dentro del textarea (el editor lo arma con JS)");
});

test("etapa 5 · fotos y galerías: alt obligatorio, orden, nombre opcional del equipo, y sin tocar la galería sigue la de hoy", async () => {
  const o = await ownerClient();
  const ids = [];
  for (let i = 0; i < 4; i++) { const r = await uploadBuf(o, await noiseJpeg(900 + i * 10, 600), `g${i}.jpg`); assert.equal(r.status, 200, JSON.stringify(r.json)); ids.push(r.json.media.id); }
  S5.fotos = ids;
  // guardar el título sin fotos: «_mode=site» deja la galería como estaba (la de npm run media)
  let r = await section(o, "galeria", { titulo: "Conocé el corralón", "fotos[_mode]": "site" }, "home"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  assert.equal(doExport()("inicio.json").galeria.fotos, null);
  r = await section(o, "galeria", toForm({ titulo: "Conocé el corralón", fotos: { _mode: "own", 0: { media: ids[0], alt: "Frente" }, 1: { media: ids[1], alt: "" } } }), "home");
  assert.equal(r.status, 200); assert.ok(r.errs.some((e) => /es obligatorio/.test(e)), r.errs.join());
  r = await section(o, "galeria", toForm({ titulo: "Conocé el corralón", fotos: { _mode: "own", 0: { media: ids[2], alt: "Depósito de chapas" }, 1: { media: ids[0], alt: "Frente del local" }, 2: { media: ids[1], alt: "Playón" } } }), "home");
  assert.equal(r.status, 303, JSON.stringify(r.errs));
  assert.deepEqual(doExport()("inicio.json").galeria.fotos, [{ media: ids[2], alt: "Depósito de chapas" }, { media: ids[0], alt: "Frente del local" }, { media: ids[1], alt: "Playón" }]);
  const page = (await o.req("/admin/?p=home")).text_; assert.ok(page.indexOf(ids[2]) < page.indexOf(ids[0]), "el panel las muestra en el orden guardado");
  r = await section(o, "galeria", toForm({ titulo: "Conocé el corralón", fotos: { _mode: "own" } }), "home"); assert.equal(r.status, 303);
  assert.deepEqual(doExport()("inicio.json").galeria.fotos, [], "vaciarla a propósito: la sección deja de mostrarse");
  r = await section(o, "galeria", toForm({ titulo: "Conocé el corralón", fotos: { _mode: "own", 0: { media: ids[2], alt: "Depósito de chapas" }, 1: { media: ids[0], alt: "Frente del local" } } }), "home"); assert.equal(r.status, 303);
  // equipo: nombre opcional
  r = await section(o, "equipo", toForm({ activo: true, titulo: "El equipo", fotos: { _mode: "own", 0: { media: ids[3], alt: "El equipo en el mostrador", nombre: "Marcela y Juan" }, 1: { media: ids[1], alt: "En el depósito" } } }), "nosotros");
  assert.equal(r.status, 303, JSON.stringify(r.errs));
  assert.deepEqual(doExport()("nosotros.json").equipo.fotos, [{ media: ids[3], alt: "El equipo en el mostrador", nombre: "Marcela y Juan" }, { media: ids[1], alt: "En el depósito" }]);
  // foto suelta: alt obligatorio (si no es de fondo), punto de foco, y un video no sirve como foto
  const fo = { local: { media: ids[0], alt: "", fx: "", fy: "" }, deposito: { media: "", alt: "" }, aereas: { _mode: "site" } };
  r = await section(o, "n-fotos", toForm(fo), "nosotros"); assert.ok(r.errs.some((e) => /qué se ve en la foto/.test(e)), r.errs.join());
  const vid = await uploadBuf(o, pad("\0\0\0\x18ftypmp42\0\0\0\0isommp42", 30000), "x.mp4", "video");
  r = await section(o, "n-fotos", toForm({ ...fo, local: { media: vid.json.media.id, alt: "x" } }), "nosotros"); assert.ok(r.errs.some((e) => /ya no está disponible/.test(e)));
  r = await section(o, "n-fotos", toForm({ ...fo, local: { media: ids[0], alt: "El local sobre la Ruta 7", fx: "30", fy: "60" } }), "nosotros"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  const fx = doExport()("nosotros.json").fotos;
  assert.deepEqual(fx.local, { media: ids[0], alt: "El local sobre la Ruta 7", foco: { x: 30, y: 60 } }); assert.equal(fx.deposito, null); assert.equal(fx.aereas, null);
  r = await section(o, "ventana", toForm({ frase: "Ruta 7 km 98 · San Andrés de Giles", imagen: { media: ids[1], alt: "se ignora: es de fondo" } }), "home"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  assert.deepEqual(doExport()("inicio.json").ventana.imagen, { media: ids[1] });
  const pm = doExport()("panel-media.json"); for (const id of ids) assert.ok(pm.some((m) => m.id === id && !m.kind), `${id} en la lista que procesa el build`);
});

test("etapa 5 · videos: uno solo sirve para escritorio y celular, el cuadro del póster se valida, y cada uso tiene sus claves", async () => {
  const o = await ownerClient();
  const up = await uploadBuf(o, tinyVideo(3), "portada.mp4", "video"); assert.equal(up.status, 200, JSON.stringify(up.json));
  const id = up.json.media.id; S5.video = id;
  const part = await o.req(`/admin/?p=media&id=${id}`, { headers: { Range: "bytes=0-99" } }); assert.equal(part.status, 206); assert.equal(part.headers.get("content-type"), "video/mp4");
  const p = seedSec("inicio.json", "portada");
  let r = await section(o, "portada", toForm({ ...p, video: { desktop: id, mobile: "", p_desktop: "15" } }), "home"); assert.ok(r.errs.some((e) => /entre el segundo 0 y el 12/.test(e)), r.errs.join());
  r = await section(o, "portada", toForm({ ...p, video: { desktop: S5.fotos[0], mobile: "" } }), "home"); assert.ok(r.errs.some((e) => /ya no está disponible/.test(e)), "una foto no sirve como video");
  r = await section(o, "portada", toForm({ ...p, titulo: "Materiales para tu obra en Giles", video: { desktop: id, mobile: "", p_desktop: "1,5" } }), "home"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  let ex = doExport();
  assert.deepEqual(ex("inicio.json").portada.video, { desktop: `${id}-hero-desktop`, mobile: `${id}-hero-mobile` });
  assert.deepEqual(ex("panel-media.json").find((m) => m.id === id), { id, kind: "video", ext: "mp4", sha256: dbq(`SELECT sha256 FROM media WHERE id='${id}'`), renders: [
    { key: `${id}-hero-desktop`, uso: "hero", variante: "desktop", poster: 1.5 }, { key: `${id}-hero-mobile`, uso: "hero", variante: "mobile", poster: 1.5 }] });
  const page = (await o.req("/admin/?p=home")).text_; assert.match(page, /value="1,5"/); assert.match(page, new RegExp(`\\?p=media&amp;id=${id}`));
  // punto de foco horizontal para el recorte del celular (solo cuando el celular sale del video de escritorio)
  r = await section(o, "portada", toForm({ ...p, titulo: "Materiales para tu obra en Giles", video: { desktop: id, mobile: "", p_desktop: "1,5", f_desktop: "120" } }), "home"); assert.ok(r.errs.some((e) => /punto de foco del video/.test(e)));
  r = await section(o, "portada", toForm({ ...p, titulo: "Materiales para tu obra en Giles", video: { desktop: id, mobile: "", p_desktop: "1,5", f_desktop: "25" } }), "home"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  const rd = doExport()("panel-media.json").find((m) => m.id === id).renders;
  assert.equal(rd.find((x) => x.variante === "mobile").foco, 25); assert.equal(rd.find((x) => x.variante === "desktop").foco, undefined);
  assert.match((await o.req("/admin/?p=home")).text_, /name="video\[f_desktop\]" value="25"/);
  // el mismo archivo en Nosotros: claves «local» (otro tope: 20 s)
  r = await section(o, "n-video", toForm({ activo: true, titulo: "El local por dentro", video: { desktop: "", mobile: id, p_mobile: "18" } }), "nosotros"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  ex = doExport();
  assert.deepEqual(ex("nosotros.json").video, { activo: true, titulo: "El local por dentro", video: { desktop: `${id}-local-desktop`, mobile: `${id}-local-mobile` } });
  assert.equal(ex("panel-media.json").find((m) => m.id === id).renders.length, 4, "una sola entrada por archivo, con las 4 versiones");
});

test("etapa 5 · un video o una foto que falló al publicar se marca: aviso en el inicio del panel y la web sigue con lo anterior", async () => {
  const o = await ownerClient();
  const rep = join(DATA, "rep5.json"); writeFileSync(rep, JSON.stringify({ ok: [], failed: [{ id: S5.video, error: "el video pesa demasiado aun comprimido al máximo (más de 3 MB)" }] }));
  php(join(process.env.GASTALDI_PRIVATE, "app/cli/media-report.php"), rep);
  const ini = (await o.req("/admin/?p=inicio")).text_;
  assert.match(ini, /no se pudieron publicar|no se pudo publicar/); assert.match(ini, /Inicio: Portada/); assert.match(ini, /Nosotros: Video «El local por dentro»/);
  const home = (await o.req("/admin/?p=home")).text_; assert.match(home, /No pudimos procesar este video al publicar: el video pesa demasiado/);
  assert.deepEqual(doExport()("inicio.json").portada.video, { desktop: null, mobile: null });
  sql(`UPDATE media SET status='ready', error='' WHERE id='${S5.video}'`);   // para la prueba del build
});

test("etapa 5 · build: textos, fotos, video con su póster, galería, historia con formato y secciones apagadas llegan al HTML estático", { timeout: 900000 }, async () => {
  const o = await ownerClient();
  await section(o, "n-zona", toForm({ ...seedSec("nosotros.json", "zona"), activo: false }), "nosotros");
  await section(o, "n-local", toForm({ ...seedSec("nosotros.json", "local"), texto: "Un solo local sobre la Ruta 7.\n\nCon depósito propio." }), "nosotros");
  const tmp = join(DATA, "build-data5"); rmSync(tmp, { recursive: true, force: true });
  php(join(process.env.GASTALDI_PRIVATE, "app/cli/export-content.php"), tmp);
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, env: process.env, encoding: "utf8", stdio: "pipe", maxBuffer: 256 * 1024 * 1024 });
  const build = () => { rmSync(join(ROOT, ".next/cache"), { recursive: true, force: true }); run(process.execPath, ["scripts/gen-php-data.mjs"]); run(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "build"]); };
  const DATA_DIR = join(ROOT, "content/data"); const saved = {};
  for (const f of readdirSync(tmp)) { const p = join(DATA_DIR, f); saved[f] = existsSync(p) ? readFileSync(p) : null; }
  const manifest = join(ROOT, "content/media.panel.generated.json"); const savedManifest = existsSync(manifest) ? readFileSync(manifest) : null;
  try {
    for (const f of readdirSync(tmp)) writeFileSync(join(DATA_DIR, f), readFileSync(join(tmp, f)));
    const out = run(process.execPath, ["scripts/panel-media.mjs", "--src", join(UP, "media")]);
    assert.match(out, /videos del panel: 4 versiones generadas/, out);
    const man = JSON.parse(readFileSync(manifest, "utf8"));
    const hd = man.videos[`${S5.video}-hero-desktop`]; assert.ok(hd, out); assert.match(hd.posterWebp, /-p15\.webp$/);
    assert.equal(man.videos[`${S5.video}-hero-mobile`].h, 360, "celular desde el video horizontal: recorte 9:16 al centro"); assert.equal(man.videos[`${S5.video}-hero-mobile`].w, 202);
    build();
    const idx = readFileSync(join(ROOT, "out/index.html"), "utf8");
    assert.match(idx, />Materiales para tu obra en Giles<\/h1>/); assert.doesNotMatch(idx, /Todo para el campo y la construcción<\/h1>/);
    assert.match(idx, new RegExp(`/media/p/v/${S5.video}-hero-desktop-p15\\.webp`), "póster del cuadro elegido en el HTML (LCP)");
    assert.match(idx, new RegExp(`/media/p/${S5.fotos[2]}-640\\.avif`)); assert.match(idx, /alt="Depósito de chapas"/);
    assert.match(idx, /Desde 1970/); assert.match(idx, /lg:grid-cols-5/);
    assert.doesNotMatch(idx, /id="corte-laser"/, "corte láser apagado"); assert.match(idx, />Entrega en obra</);
    const nos = readFileSync(join(ROOT, "out/nosotros/index.html"), "utf8");
    assert.match(nos, /<strong>1970<\/strong>/); assert.match(nos, /<ul><li>Maderas<\/li><li>Materiales<\/li><\/ul>/);
    assert.match(nos, />Marcela y Juan</); assert.doesNotMatch(nos, />Zona de entrega</);
    assert.match(nos, /<p>Un solo local sobre la Ruta 7\.<\/p><p>Con depósito propio\.<\/p>/);
    assert.match(nos, /object-position:30% 60%/);
  } finally {
    for (const [f, b] of Object.entries(saved)) { const p = join(DATA_DIR, f); if (b === null) rmSync(p, { force: true }); else writeFileSync(p, b); }
    if (savedManifest === null) rmSync(manifest, { force: true }); else writeFileSync(manifest, savedManifest);
    rmSync(join(ROOT, "public/media/p"), { recursive: true, force: true });
    build();
  }
});

test("importación inicial: alts desde .alt.txt, SELECCION.json o los que ya publica la web; sin ninguno queda «Revisar»", async () => {
  const dir = join(DATA, "imp-fotos"), IDATA = join(DATA, "imp-data"); rmSync(dir, { recursive: true, force: true }); rmSync(IDATA, { recursive: true, force: true });
  // SELECCION.json propio (el real está en media-raw/, que no va al repositorio): al lado de la carpeta, que es donde lo busca por defecto
  const eq = { dest: "equipo", name: "eq-mostrador", alt: "Dos personas del equipo atendiendo en el mostrador del corralón" };   // solo en SELECCION.json
  writeFileSync(join(DATA, "SELECCION.json"), JSON.stringify({ frames: [{ dest: "galeria", name: "otra", alt: "" }], fotos: [eq] }));
  const site = JSON.parse(readFileSync(join(ROOT, "content/media.generated.json"), "utf8"));
  const loc0 = site.fotos.local[0]; const locName = loc0.base.split("/").pop();   // solo en content (lo que publica la web)
  const mk = (rel, alt) => { const p = join(dir, rel); execFileSync(process.execPath, ["-e", `require("fs").mkdirSync(${JSON.stringify(join(p, ".."))},{recursive:true})`]); return noiseJpeg(320, 240).then((b) => { writeFileSync(p, b); if (alt) writeFileSync(p.replace(/\.jpg$/, ".alt.txt"), alt); }); };
  await mk("galeria/g01-propia.jpg", "Texto del alt.txt"); await mk("galeria/g02-sin-nada.jpg"); await mk(`equipo/${eq.name}.jpg`); await mk(`local/${locName}.jpg`);
  const ienv = { ...env, PANEL_DATA: IDATA };
  const out = execFileSync("php", [join(process.env.GASTALDI_PRIVATE, "app/cli/import-media.php"), dir], { env: ienv, encoding: "utf8" });
  assert.match(out, /Sin descripción \(quedan marcadas «Revisar» en el panel\): galeria\/g02-sin-nada\.jpg\n/);
  execFileSync("php", [join(process.env.GASTALDI_PRIVATE, "app/cli/export-content.php"), join(IDATA, "ex")], { env: ienv });
  const ini = JSON.parse(readFileSync(join(IDATA, "ex/inicio.json"), "utf8")), nos = JSON.parse(readFileSync(join(IDATA, "ex/nosotros.json"), "utf8"));
  assert.equal(ini.galeria.fotos[0].alt, "Texto del alt.txt"); assert.equal(ini.galeria.fotos[1].alt, undefined, "sin alt: no se inventa uno");
  assert.equal(nos.equipo.fotos[0].alt, eq.alt.slice(0, 140)); assert.equal(nos.fotos.local.alt, loc0.alt.slice(0, 140));
  assert.doesNotMatch(JSON.stringify([ini, nos]), /Foto del corralón Gastaldi|El equipo de Gastaldi"/, "ya no hay descripciones genéricas");
});

test("fotos sin descripción: el panel las marca «Revisar» en la foto y avisa en el inicio", async () => {
  const o = await ownerClient();
  sql(`UPDATE content SET value=json_set(value, '$.fotos[1].alt', '') WHERE key='inicio.galeria'`);
  const ini = (await o.req("/admin/?p=inicio")).text_;
  assert.match(ini, /Fotos para revisar/); assert.match(ini, /Inicio: Galería «Conocé el corralón»/);
  assert.match((await o.req("/admin/?p=home")).text_, /Revisar: falta la descripción de esta foto/);
});

/* =============================== Mayoristas e imagen para compartir =============================== */
test("Mayoristas e imagen para compartir: sin ediciones el export es idéntico a content/data", () => {
  const ex = doExport();
  for (const f of ["mayoristas.json", "og.json"]) assert.deepEqual(ex(f), seed(f), f);
});

test("Mayoristas: textos, beneficios y rubros del formulario (todos, algunos o extra), con validación", async () => {
  const anon = new C(); assert.match(loc(await anon.req("/admin/?p=mayoristas")), /p=login/);
  const o = await ownerClient();
  const page = (await o.req("/admin/?p=mayoristas")).text_;
  for (const id of ["m-portada", "m-beneficios", "m-whatsapp", "m-formulario"]) assert.match(page, new RegExp(`id="${id}"`), id);
  assert.match(page, /name="todos" value="1" checked/, "por defecto: todos los rubros activos");
  let r = await section(o, "m-beneficios", toForm({ items: [{ titulo: "Precio por volumen", texto: "Cotizamos según cantidad y rubro." }, { titulo: "Cuenta corriente", texto: "Para clientes frecuentes, consultá condiciones." }] }), "mayoristas");
  assert.equal(r.status, 303, JSON.stringify(r.errs));
  r = await section(o, "m-beneficios", toForm({ items: [{ titulo: "x".repeat(40), texto: "y" }] }), "mayoristas"); assert.ok(r.errs.some((e) => /demasiado largo/.test(e)));
  r = await section(o, "m-formulario", { titulo: "Pedí tu cotización" }, "mayoristas"); assert.ok(r.errs.some((e) => /Elegí al menos un rubro/.test(e)));
  r = await section(o, "m-formulario", { titulo: "Pedí tu cotización", "rubros[]": "chapas", "extra[0][v]": "Varios rubros" }, "mayoristas");
  assert.equal(r.status, 303, JSON.stringify(r.errs));
  // dos rubros: URLSearchParams no repite claves desde un objeto, así que se manda a mano
  const c = new C(o.ip); c.jar = o.jar; const g = await c.req("/admin/?p=mayoristas");
  const body = new URLSearchParams([["_csrf", c.csrf(g.text_)], ["section", "m-formulario"], ["titulo", "Pedí tu cotización"], ["rubros[]", "chapas"], ["rubros[]", "seco"], ["rubros[]", "<script>"], ["extra[0][v]", "Varios rubros"]]);
  const rr = await fetch(`${BASE}/admin/?p=mayoristas`, { method: "POST", redirect: "manual", body, headers: { cookie: c.cookies(), "x-forwarded-for": c.ip, "content-type": "application/x-www-form-urlencoded" } });
  assert.equal(rr.status, 303);
  const f = doExport()("mayoristas.json").formulario;
  assert.deepEqual({ ...f, rubros: [...f.rubros].sort() }, { titulo: "Pedí tu cotización", rubros: ["chapas", "seco"], extra: ["Varios rubros"] }, "solo ids de rubros existentes");
  assert.equal(doExport()("mayoristas.json").beneficios.items[1].titulo, "Cuenta corriente");
});

test("SEO: imagen para compartir por página, con recorte 1200×630 en el punto de foco y vista previa con título y descripción", async () => {
  const o = await ownerClient();
  const up = await uploadBuf(o, await noiseJpeg(2000, 1400), "og.jpg"); const id = up.json.media.id; S5.og = id;
  const r = await section(o, "seo-img", toForm({ inicio: { media: id, fx: "30", fy: "40" } }), "seo"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  const ex = doExport();
  assert.deepEqual(ex("og.json").inicio, { media: id, foco: { x: 30, y: 40 } }); assert.equal(ex("og.json").nosotros, null);
  assert.deepEqual(ex("panel-media.json").find((m) => m.id === id).crops, [{ w: 1200, h: 630, x: 30, y: 40 }]);
  const page = (await o.req("/admin/?p=seo")).text_;
  assert.match(page, /Así se ve al compartir el link \(recorte 1200 × 630\)/); assert.match(page, /class="share-card"/);
  assert.match(page, new RegExp(`<strong>${ex("seo.json").inicio.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/&/g, "&amp;")}</strong>`), "la vista previa usa el título del SEO");
});

test("build: Mayoristas (beneficios y opciones del formulario, también en el PHP) e imagen para compartir 1200×630 en el HTML", { timeout: 900000 }, async () => {
  const tmp = join(DATA, "build-data-m"); rmSync(tmp, { recursive: true, force: true });
  php(join(process.env.GASTALDI_PRIVATE, "app/cli/export-content.php"), tmp);
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, env: process.env, encoding: "utf8", stdio: "pipe", maxBuffer: 256 * 1024 * 1024 });
  const build = () => { rmSync(join(ROOT, ".next/cache"), { recursive: true, force: true }); run(process.execPath, ["scripts/gen-php-data.mjs"]); run(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "build"]); };
  const DATA_DIR = join(ROOT, "content/data"); const saved = {};
  for (const f of readdirSync(tmp)) { const p = join(DATA_DIR, f); saved[f] = existsSync(p) ? readFileSync(p) : null; }
  const manifest = join(ROOT, "content/media.panel.generated.json"); const savedManifest = existsSync(manifest) ? readFileSync(manifest) : null;
  try {
    for (const f of readdirSync(tmp)) writeFileSync(join(DATA_DIR, f), readFileSync(join(tmp, f)));
    run(process.execPath, ["scripts/panel-media.mjs", "--src", join(UP, "media")]);
    const crop = join(ROOT, `public/media/p/${S5.og}-c1200x630-30-40.jpg`);
    assert.ok(existsSync(crop)); const meta = await sharp(readFileSync(crop)).metadata(); assert.equal(meta.width, 1200); assert.equal(meta.height, 630); assert.equal(meta.exif, undefined);
    build();
    const idx = readFileSync(join(ROOT, "out/index.html"), "utf8"), nos = readFileSync(join(ROOT, "out/nosotros/index.html"), "utf8"), may = readFileSync(join(ROOT, "out/mayoristas/index.html"), "utf8");
    assert.match(idx, new RegExp(`<meta property="og:image" content="[^"]*/media/p/${S5.og}-c1200x630-30-40\\.jpg"`)); assert.match(idx, new RegExp(`name="twitter:image" content="[^"]*${S5.og}-c1200x630`));
    assert.doesNotMatch(nos, new RegExp(S5.og), "Nosotros sigue con la imagen general"); assert.match(nos, /og-image\.jpg/);
    assert.match(may, />Cuenta corriente</);
    const opts = [...may.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
    assert.ok(opts.includes("Varios rubros") && opts.includes("Chapas") && opts.length === 3, opts.join(" | "));
    const sitePhp = readFileSync(join(ROOT, "public/api/_lib/site.php"), "utf8");
    assert.match(sitePhp, /'rubrosMayoristas' => \[[^\]]*'Chapas'[^\]]*'Varios rubros'\]/); assert.doesNotMatch(sitePhp.split("'rubrosMayoristas'")[1], /'Pisos'/);
  } finally {
    for (const [f, b] of Object.entries(saved)) { const p = join(DATA_DIR, f); if (b === null) rmSync(p, { force: true }); else writeFileSync(p, b); }
    if (savedManifest === null) rmSync(manifest, { force: true }); else writeFileSync(manifest, savedManifest);
    rmSync(join(ROOT, "public/media/p"), { recursive: true, force: true });
    build();
  }
});

/* =============================== Etapa 7: lista de consulta =============================== */
test("etapa 7 · Lista de consulta en el panel: prender/apagar y textos del mensaje, con vista previa y export", async () => {
  assert.deepEqual(doExport()("lista.json"), seed("lista.json"), "sin ediciones el export es idéntico");
  assert.match(loc(await new C().req("/admin/?p=lista")), /p=login/);
  const o = await ownerClient();
  let page = (await o.req("/admin/?p=lista")).text_;
  assert.match(page, /id="l-estado"/); assert.match(page, /id="l-mensaje"/); assert.match(page, /name="activa" value="1" checked/);
  assert.match(page, /<pre class="wa-prev">Hola Gastaldi! Quiero consultar por estos productos:\n\n1\. Placa de yeso estándar — Construcción en seco — Cant: 20/);
  let r = await section(o, "l-mensaje", { saludo: "", pie: "", retiro: "retiro en el local", envio: "envío a obra" }, "lista"); assert.equal(r.status, 200); assert.ok(r.errs.length >= 1);
  r = await section(o, "l-mensaje", { saludo: "Hola! Les paso mi lista:", pie: "", retiro: "paso a buscar", envio: "envío" }, "lista"); assert.equal(r.status, 303, JSON.stringify(r.errs));
  r = await section(o, "l-estado", {}, "lista"); assert.equal(r.status, 303);
  const ex = doExport()("lista.json");
  assert.deepEqual(ex, { estado: { activa: false }, mensaje: { saludo: "Hola! Les paso mi lista:", pie: "", retiro: "paso a buscar", envio: "envío" } });
  page = (await o.req("/admin/?p=lista")).text_;
  assert.match(page, /<pre class="wa-prev">Hola! Les paso mi lista:/); assert.doesNotMatch(page, /name="activa" value="1" checked/);
  assert.match(page, /Entrega: envío — Ruta 41 km 5/); assert.doesNotMatch(page.split('class="wa-prev"')[1].split("</pre>")[0], /egastaldi/, "sin pie no hay última línea");
  // dejarla como estaba para las pruebas que siguen
  assert.equal((await section(o, "l-estado", { activa: "1" }, "lista")).status, 303);
  assert.equal((await section(o, "l-mensaje", seed("lista.json").mensaje, "lista")).status, 303);
  assert.deepEqual(doExport()("lista.json"), seed("lista.json"));
});

/* =============================== Publicación manual (sin deploy automático) =============================== */
const zipList = (f) => JSON.parse(php("-r", `$z=new ZipArchive;$z->open(${JSON.stringify(f.replace(/\\/g, "/"))});$o=[];for($i=0;$i<$z->numFiles;$i++)$o[]=$z->getNameIndex($i);echo json_encode($o);`));
const zipRead = (f, entry) => php("-r", `$z=new ZipArchive;$z->open(${JSON.stringify(f.replace(/\\/g, "/"))});echo $z->getFromName(${JSON.stringify(entry)});`);
const statusCard = (t) => t.split('class="card status"')[1].split("</section>")[0];
let PUB;   // usuario de soporte para estas pruebas (ya cambió la contraseña)
async function moscodeClient() {
  if (!PUB) {
    const pw = tmpPass(php(CLI, "publica@moscode.test", "Soporte", "moscode")); const c = new C();
    assert.match(loc(await c.login("publica@moscode.test", pw)), /p=cuenta/);
    assert.equal((await c.post("cuenta", { current: pw, password: "clave-de-soporte-para-publicar", password2: "clave-de-soporte-para-publicar" })).status, 303);
    PUB = "clave-de-soporte-para-publicar";
  }
  const c = new C(); assert.equal((await c.login("publica@moscode.test", PUB)).status, 303); return c;
}

test("publicación · «Avisar a Moscode» reemplaza a Publicar: lista lo pendiente, manda el resumen y no repite el mail", async () => {
  const o = await ownerClient();
  let card = statusCard((await o.req("/admin/")).text_);
  assert.match(card, /secciones editadas sin publicar/); assert.match(card, /<li>Rubros y productos<\/li>/); assert.match(card, />Avisar a Moscode</);
  assert.doesNotMatch(card, /Publicar cambios|disabled/, "ya no está el botón Publicar deshabilitado");
  assert.equal((await o.req("/admin/?p=avisar", { method: "POST", form: { _csrf: "x" } })).status, 403, "sin CSRF no avisa");
  const before = decodeMails().length;
  assert.equal((await o.post("avisar", {}, { from: "inicio" })).status, 303);
  const sent = decodeMails().slice(before);
  assert.equal(sent.length, 1); assert.match(sent[0], /^avisos@moscode\.test /); assert.match(sent[0], /avisa que hay cambios guardados/);
  assert.match(sent[0], /Secciones pendientes:\n- /); assert.match(sent[0], /- Rubros y productos/); assert.match(sent[0], /Cambios desde la última publicación|Cambios:\n- /, "con el detalle del historial"); assert.match(sent[0], /: (Guardó cambios en|Creó el producto|Editó el producto)/);
  assert.doesNotMatch(mails().split("=====").at(-1), /\[PRUEBA\]/, "producción: sin la marca de prueba");
  card = statusCard((await o.req("/admin/")).text_);
  assert.match(card, /Le avisaste a Moscode el/); assert.doesNotMatch(card, />Avisar a Moscode</);
  await o.post("avisar", {}, { from: "inicio" });
  assert.equal(decodeMails().length, before + 1, "sin cambios nuevos no se vuelve a mandar enseguida");
  // un cambio nuevo después del aviso: vuelve a ofrecer avisar
  await new Promise((s) => setTimeout(s, 1100));   // las horas se guardan en segundos
  assert.equal((await section(o, "aviso", { texto: "Cerrado por inventario el 2 de enero", desde: "2027-01-02", hasta: "2027-01-02" })).status, 303);
  card = statusCard((await o.req("/admin/")).text_);
  assert.match(card, /Hiciste cambios después del último aviso/); assert.match(card, />Avisar a Moscode</);
  assert.match((await o.req("/admin/?p=historial")).text_, /Avisó a Moscode que hay cambios para publicar/);
});

test("publicación · paquete y «Ya lo publiqué»: solo Moscode; queda publicado lo que había al bajarlo", async () => {
  const o = await ownerClient();
  assert.doesNotMatch((await o.req("/admin/")).text_, /Publicación manual/, "el dueño no ve la tarjeta de Moscode");
  assert.equal((await o.req("/admin/?p=paquete")).status, 403);
  assert.equal((await o.post("publicado", { export_at: "1" }, { from: "inicio" })).status, 403);
  const m = await moscodeClient();
  assert.match((await m.req("/admin/")).text_, /Publicación manual/);
  const r = await m.req("/admin/?p=paquete");
  assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "application/zip"); assert.match(r.headers.get("content-disposition"), /attachment; filename="gastaldi-\d{8}-\d{6}\.zip"/);
  const f = join(DATA, "paquete.zip");
  const g = await fetch(BASE + "/admin/?p=paquete", { headers: { cookie: m.cookies(), "x-forwarded-for": m.ip } }); writeFileSync(f, Buffer.from(await g.arrayBuffer()));
  const names = zipList(f);
  for (const n of ["content/data/site.json", "content/data/productos.json", "content/data/panel-media.json", "paquete.json"]) assert.ok(names.includes(n), n);
  const ex = doExport();
  assert.deepEqual(JSON.parse(zipRead(f, "content/data/site.json")), ex("site.json"), "el paquete trae lo mismo que el export");
  const media = JSON.parse(zipRead(f, "content/data/panel-media.json")), orig = names.filter((n) => n.startsWith("originales/"));
  assert.ok(orig.length >= 1, "trae originales"); for (const o2 of orig) assert.ok(media.some((x) => o2 === `originales/${x.id}.${x.ext}`), o2);
  const info = JSON.parse(zipRead(f, "paquete.json")); assert.equal(info.con_medios, true); assert.equal(info.prueba, false); assert.ok(info.pendientes.length >= 1);
  const t = (await m.req("/admin/?p=paquete&solo=textos")); assert.equal(t.status, 200);
  let page = (await m.req("/admin/")).text_;
  const exportAt = page.match(/name="export_at" value="(\d+)"/)[1];
  assert.equal((await m.post("publicado", { export_at: String(Number(exportAt) - 5) }, { from: "inicio" })).status, 303);
  assert.match(await flashOf(m, "inicio"), /no es el último que se descargó/);
  assert.equal((await m.post("publicado", { export_at: exportAt }, { from: "inicio" })).status, 303);
  page = (await m.req("/admin/")).text_;
  assert.match(statusCard(page), /No hay cambios pendientes/); assert.match(statusCard(page), /Última publicación:/);
  // lo que se edita después del paquete queda pendiente
  await new Promise((s) => setTimeout(s, 1100));
  assert.equal((await section(o, "aviso", { texto: "Cerrado por balance el 3 de enero", desde: "2027-01-03", hasta: "2027-01-03" })).status, 303);
  assert.match(statusCard((await o.req("/admin/")).text_), /1 sección editada sin publicar/);
});

test("publicación · API firmada para la Action (HMAC, 5 minutos): sin firma o vencida no entrega nada", async () => {
  const SECRET = "secreto-de-publicacion-de-prueba-0123456789abcdef";
  const { createHmac } = await import("node:crypto");
  const sign = (accion, ts = Math.floor(Date.now() / 1000)) => ({ "x-gastaldi-ts": String(ts), "x-gastaldi-firma": createHmac("sha256", SECRET).update(`${ts}\n${accion}`).digest("hex") });
  const c = new C();
  assert.equal((await c.req("/admin/?p=api-paquete", { method: "POST" })).status, 403);
  assert.equal((await c.req("/admin/?p=api-paquete", { method: "POST", headers: sign("paquete", Math.floor(Date.now() / 1000) - 400) })).status, 403, "vencida");
  assert.equal((await c.req("/admin/?p=api-paquete", { method: "POST", headers: sign("publicado") })).status, 403, "firma de otra acción");
  assert.equal((await c.req("/admin/?p=api-paquete", { headers: sign("paquete") })).status, 405);
  const ok = await fetch(BASE + "/admin/?p=api-paquete", { method: "POST", headers: { ...sign("paquete"), "x-forwarded-for": newIp() } });
  assert.equal(ok.status, 200); assert.equal(ok.headers.get("content-type"), "application/zip");
  const ts = ok.headers.get("x-gastaldi-paquete"); assert.match(ts, /^\d+$/); await ok.arrayBuffer();
  const pub = await new C().req("/admin/?p=api-publicado", { method: "POST", headers: sign("publicado"), form: { paquete: ts, reporte: JSON.stringify({ ok: [], failed: [] }) } });
  assert.equal(pub.status, 200, pub.text_); assert.equal(JSON.parse(pub.text_).published_at, Number(ts));
  const bad = new C();
  for (let i = 0; i < 5; i++) await bad.req("/admin/?p=api-publicado", { method: "POST" });
  assert.equal((await bad.req("/admin/?p=api-publicado", { method: "POST", headers: sign("publicado"), form: { paquete: ts } })).status, 429, "5 firmas malas bloquean la IP");
  assert.match((await (await ownerClient()).req("/admin/?p=historial")).text_, /publicación automática/);
});

test("backup diario por Cron: base comprimida y consistente, originales semanales, guarda las últimas 14", () => {
  const BK = join(DATA, "backups"), BACKUP = join(process.env.GASTALDI_PRIVATE, "app/cli/backup.php");
  rmSync(BK, { recursive: true, force: true });
  const genv = { ...env, GASTALDI_WEB: process.env.GASTALDI_WEB };
  assert.equal(execFileSync("php", [BACKUP], { env: genv, encoding: "utf8" }), "", "sin --ver no escribe nada (el Cron no manda mails)");
  let files = readdirSync(BK);
  const db = files.find((f) => /^panel-\d{8}-\d{6}\.sqlite\.gz$/.test(f)); assert.ok(db, files.join());
  assert.ok(files.some((f) => /^uploads-\d{8}-\d{6}\.zip$/.test(f)), "primer backup: también los originales");
  const plain = join(DATA, "restaurada.sqlite"); writeFileSync(plain, require_gunzip(join(BK, db)));
  assert.match(php("-r", `$d=new PDO('sqlite:${plain.replace(/\\/g, "/")}');echo $d->query('SELECT COUNT(*) FROM users')->fetchColumn(),' ',$d->query('PRAGMA integrity_check')->fetchColumn();`), /^\d+ ok$/);
  for (let i = 1; i <= 15; i++) writeFileSync(join(BK, `panel-2026010${String(i).padStart(2, "0")}-000000.sqlite.gz`.replace("2026010", "202601")), "viejo");
  execFileSync("php", [BACKUP], { env: genv });
  files = readdirSync(BK);
  assert.equal(files.filter((f) => f.endsWith(".sqlite.gz")).length, 14); assert.ok(!files.includes("panel-20260101-000000.sqlite.gz"), "se borra el más viejo");
  assert.equal(files.filter((f) => f.endsWith(".zip")).length, 1, "los originales no se repiten en el mismo día");
});
function require_gunzip(f) { return execFileSync(process.execPath, ["-e", `process.stdout.write(require("zlib").gunzipSync(require("fs").readFileSync(${JSON.stringify(f)})))`], { maxBuffer: 1 << 28 }); }

test("instalador web de un solo uso: con la clave crea el primer usuario, se borra solo y después no existe más", { timeout: 60000 }, async () => {
  const { spawn } = await import("node:child_process"); const { cpSync, mkdirSync } = await import("node:fs");
  const I = join(DATA, "inst"), PRIV = join(I, "priv"), IDATA = join(I, "data"), PORT = 3293, IB = `http://127.0.0.1:${PORT}`;
  rmSync(I, { recursive: true, force: true }); mkdirSync(IDATA, { recursive: true });
  cpSync(join(ROOT, "panel-app"), join(PRIV, "app"), { recursive: true }); cpSync(join(ROOT, "content/data"), join(PRIV, "app/seed"), { recursive: true }); cpSync(join(ROOT, "content/media.generated.json"), join(PRIV, "app/seed/media.generated.json"));
  const cfg = join(I, "config.php");
  writeFileSync(cfg, `<?php $c = require ${JSON.stringify(join(ROOT, "tests/config.panel.php").replace(/\\/g, "/"))}; $c['data_dir'] = ${JSON.stringify(IDATA.replace(/\\/g, "/"))}; $c['mail_file'] = $c['data_dir'] . '/mails.log'; $c['panel_url'] = '${IB}/admin/'; return $c;`);
  const ienv = { ...process.env, GASTALDI_CONFIG: cfg, GASTALDI_PRIVATE: PRIV, GASTALDI_WEB: join(ROOT, "out"), PANEL_DATA: IDATA };
  const KEY = "ABCD-EFGH-JKMN-PQRS";
  assert.match(execFileSync("php", [join(PRIV, "app/cli/init-db.php")], { env: { ...ienv, INSTALL_KEY: KEY }, encoding: "utf8" }), /base lista: \d+ rubros, \d+ productos, instalador habilitado/);
  assert.throws(() => execFileSync("php", [join(PRIV, "app/cli/init-db.php")], { env: ienv, stdio: "pipe" }), "no pisa una base existente");
  const srv = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", join(ROOT, "out"), join(ROOT, "tests/router.php")], { env: ienv, stdio: "ignore" });
  try {
    await new Promise((s) => setTimeout(s, 1000));
    const ireq = (c, path, opt = {}) => { return fetch(IB + path, { method: opt.method ?? "GET", redirect: "manual", body: opt.form ? new URLSearchParams(opt.form) : undefined, headers: { cookie: c.cookies(), "x-forwarded-for": c.ip, ...(opt.form ? { "content-type": "application/x-www-form-urlencoded" } : {}) } }).then(async (r) => { for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(";"); const i = kv.indexOf("="); c.jar[kv.slice(0, i)] = kv.slice(i + 1); } r.text_ = await r.text(); return r; }); };
    const c = new C();
    let r = await ireq(c, "/admin/");
    assert.equal(r.status, 200); assert.match(r.text_, /Instalar el panel/); assert.doesNotMatch(r.text_, /class="bad"/, "todo fuera de la carpeta del sitio");
    assert.equal((await ireq(c, "/admin/?p=login")).status, 200, "cualquier página lleva al instalador mientras no hay usuarios");
    const form = (clave, extra = {}) => ({ _csrf: c.csrf(r.text_), clave, email: "agus@moscode.test", name: "Agustín", role: "moscode", password: "frase larga para instalar", password2: "frase larga para instalar", ...extra });
    // un mail de config.php que quedó en COMPLETAR frena la instalación, aunque la clave sea la correcta
    const cfgOk = readFileSync(cfg, "utf8");
    writeFileSync(cfg, cfgOk.replace("return $c;", "$c['mail_from'] = 'COMPLETAR: casilla de hPanel'; return $c;"));
    r = await ireq(c, "/admin/?p=instalar"); assert.match(r.text_, /class="bad"><strong>✖ Mails de config\.php<\/strong><code>falta completar: mail_from</);
    await ireq(c, "/admin/?p=instalar", { method: "POST", form: form(KEY) });
    r = await ireq(c, "/admin/?p=instalar"); assert.match(r.text_, /Primero corregí/); assert.equal(existsSync(join(PRIV, "app/instalar.php")), true);
    writeFileSync(cfg, cfgOk);
    r = await ireq(c, "/admin/?p=instalar"); assert.doesNotMatch(r.text_, /class="bad"/);
    await ireq(c, "/admin/?p=instalar", { method: "POST", form: form("MAL0-MAL0-MAL0-MAL0") });
    r = await ireq(c, "/admin/?p=instalar"); assert.match(r.text_, /clave de instalación no es correcta/);
    await ireq(c, "/admin/?p=instalar", { method: "POST", form: form(KEY, { password2: "otra cosa distinta" }) });
    r = await ireq(c, "/admin/?p=instalar"); assert.match(r.text_, /no coinciden/);
    assert.equal(existsSync(join(PRIV, "app/instalar.php")), true, "sigue hasta crear el usuario");
    r = await ireq(c, "/admin/?p=instalar", { method: "POST", form: form(KEY) });
    assert.equal(r.status, 303);
    assert.equal(existsSync(join(PRIV, "app/instalar.php")), false, "instalar.php se borró"); assert.equal(existsSync(join(IDATA, "instalar.json")), false, "la clave se borró");
    r = await ireq(c, "/admin/"); assert.equal(r.status, 200); assert.match(r.text_, /Panel instalado/); assert.match(r.text_, /Soporte Moscode/);
    assert.equal((await ireq(new C(), "/admin/?p=instalar")).status, 303, "sin sesión: al login");
    assert.equal((await ireq(c, "/admin/?p=instalar")).status, 404);
    // si una actualización vuelve a subir app/instalar.php: con usuarios ya creados responde 404 y se borra
    cpSync(join(ROOT, "panel-app/instalar.php"), join(PRIV, "app/instalar.php"));
    assert.equal((await ireq(new C(), "/admin/?p=instalar")).status, 404); assert.equal(existsSync(join(PRIV, "app/instalar.php")), false);
  } finally { srv.kill(); }
});

test("instalador: 5 claves equivocadas bloquean la IP 15 minutos, aunque la sexta sea la correcta", { timeout: 60000 }, async () => {
  const { spawn } = await import("node:child_process"); const { cpSync, mkdirSync } = await import("node:fs");
  const I = join(DATA, "inst2"), PRIV = join(I, "priv"), IDATA = join(I, "data"), PORT = 3294, IB = `http://127.0.0.1:${PORT}`;
  rmSync(I, { recursive: true, force: true }); mkdirSync(IDATA, { recursive: true });
  cpSync(join(ROOT, "panel-app"), join(PRIV, "app"), { recursive: true }); cpSync(join(ROOT, "content/data"), join(PRIV, "app/seed"), { recursive: true }); cpSync(join(ROOT, "content/media.generated.json"), join(PRIV, "app/seed/media.generated.json"));
  const cfg = join(I, "config.php");
  writeFileSync(cfg, `<?php $c = require ${JSON.stringify(join(ROOT, "tests/config.panel.php").replace(/\\/g, "/"))}; $c['data_dir'] = ${JSON.stringify(IDATA.replace(/\\/g, "/"))}; return $c;`);
  const ienv = { ...process.env, GASTALDI_CONFIG: cfg, GASTALDI_PRIVATE: PRIV, GASTALDI_WEB: join(ROOT, "out"), PANEL_DATA: IDATA };
  execFileSync("php", [join(PRIV, "app/cli/init-db.php")], { env: { ...ienv, INSTALL_KEY: "WXYZ-WXYZ-WXYZ-WXYZ" } });
  const srv = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", join(ROOT, "out"), join(ROOT, "tests/router.php")], { env: ienv, stdio: "ignore" });
  try {
    await new Promise((s) => setTimeout(s, 1000));
    const c = new C();
    const go = async (path, form) => { const r = await fetch(IB + path, { method: form ? "POST" : "GET", redirect: "manual", body: form ? new URLSearchParams(form) : undefined, headers: { cookie: c.cookies(), "x-forwarded-for": c.ip, ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}) } }); for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(";"); const i = kv.indexOf("="); c.jar[kv.slice(0, i)] = kv.slice(i + 1); } r.text_ = await r.text(); return r; };
    let r = await go("/admin/?p=instalar");
    for (let i = 0; i < 6; i++) { await go("/admin/?p=instalar", { _csrf: c.csrf(r.text_), clave: i < 5 ? `MAL${i}-MAL0-MAL0-MAL0` : "WXYZ-WXYZ-WXYZ-WXYZ", email: "a@moscode.test", role: "moscode", password: "frase larga para instalar", password2: "frase larga para instalar" }); r = await go("/admin/?p=instalar"); }
    assert.match(r.text_, /Demasiados intentos/); assert.equal(existsSync(join(PRIV, "app/instalar.php")), true, "no se instaló");
  } finally { srv.kill(); }
});

test("subdominio creado como carpeta de otro sitio (domains/otro/public_html/gastaldi): la carpeta privada va al lado de ESE public_html y todo la encuentra solo", { timeout: 60000 }, async () => {
  const { spawn } = await import("node:child_process"); const { cpSync, mkdirSync, renameSync } = await import("node:fs");
  const D = join(DATA, "subcarpeta", "domains", "otro"), SITE = join(D, "public_html", "gastaldi"), PRIV = join(D, "gastaldi-private"), PORT = 3295, IB = `http://127.0.0.1:${PORT}`;
  rmSync(join(DATA, "subcarpeta"), { recursive: true, force: true }); mkdirSync(SITE, { recursive: true });
  for (const f of ["admin", "api", "404.html", "index.html"]) cpSync(join(ROOT, "out", f), join(SITE, f), { recursive: true });
  cpSync(join(ROOT, "panel-app"), join(PRIV, "app"), { recursive: true }); cpSync(join(ROOT, "content/data"), join(PRIV, "app/seed"), { recursive: true }); cpSync(join(ROOT, "content/media.generated.json"), join(PRIV, "app/seed/media.generated.json"));
  writeFileSync(join(PRIV, "config.php"), `<?php $c = require ${JSON.stringify(join(ROOT, "tests/config.panel.php").replace(/\\/g, "/"))}; $c['data_dir'] = null; $c['mail_file'] = __DIR__ . '/data/mails.log'; $c['panel_url'] = '${IB}/admin/'; return $c;`);
  // sin GASTALDI_CONFIG / GASTALDI_PRIVATE / GASTALDI_WEB: como en el servidor
  const env = { ...process.env }; for (const k of ["GASTALDI_CONFIG", "GASTALDI_PRIVATE", "GASTALDI_WEB", "PANEL_DATA"]) delete env[k];
  const KEY = "SUBC-ARPE-TA23-4567";
  execFileSync("php", [join(PRIV, "app/cli/init-db.php")], { env: { ...env, GASTALDI_WEB: SITE, INSTALL_KEY: KEY } });
  assert.equal(existsSync(join(PRIV, "data/panel.sqlite")), true, "la base queda en gastaldi-private/data (config.php hallado al lado del public_html de afuera)");
  const srv = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", SITE, join(ROOT, "tests/router.php")], { env, stdio: "ignore" });
  try {
    await new Promise((s) => setTimeout(s, 1000));
    const c = new C();
    const go = async (path, form) => { const r = await fetch(IB + path, { method: form ? "POST" : "GET", redirect: "manual", body: form ? new URLSearchParams(form) : undefined, headers: { cookie: c.cookies(), "x-forwarded-for": c.ip, ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}) } }); for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(";"); const i = kv.indexOf("="); c.jar[kv.slice(0, i)] = kv.slice(i + 1); } r.text_ = await r.text(); return r; };
    // mal puesta: dentro del public_html de afuera (se vería en otro/gastaldi-private) → el instalador no deja seguir
    renameSync(PRIV, join(D, "public_html", "gastaldi-private"));
    let r = await go("/admin/");
    assert.match(r.text_, /class="bad"><strong>✖ Carpeta privada/, "dentro de un public_html, aunque no sea el del sitio");
    renameSync(join(D, "public_html", "gastaldi-private"), PRIV);
    r = await go("/admin/");
    assert.equal(r.status, 200); assert.match(r.text_, /Instalar el panel/); assert.doesNotMatch(r.text_, /class="bad"/);
    assert.match(r.text_, /<code>[^<]*domains[\\/]otro[\\/]gastaldi-private<\/code>/, "muestra la carpeta privada de al lado del public_html de afuera");
    r = await go("/admin/?p=instalar", { _csrf: c.csrf(r.text_), clave: KEY, email: "agus@moscode.test", name: "Agustín", role: "moscode", password: "frase larga para instalar", password2: "frase larga para instalar" });
    assert.equal(r.status, 303); assert.equal(existsSync(join(PRIV, "app/instalar.php")), false);
    // el panel anotó dónde está el sitio, y el backup del Cron (sin variables) lo usa
    assert.equal(readFileSync(join(PRIV, "data/web-path.txt"), "utf8").replace(/\\/g, "/").toLowerCase(), SITE.replace(/\\/g, "/").toLowerCase());
    execFileSync("php", [join(PRIV, "app/cli/backup.php")], { env, stdio: "pipe" });
    assert.ok(readdirSync(join(PRIV, "data/backups")).some((f) => /^panel-\d{8}-\d{6}\.sqlite\.gz$/.test(f)), "backup hecho");
  } finally { srv.kill(); }
});
