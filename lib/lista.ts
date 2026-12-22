/**
 * Lista de consulta: modelo, armado del mensaje de WhatsApp y guardado en localStorage.
 * Sin React: lo usan los botones, el cajón (que se carga recién al abrirlo) y las pruebas.
 */
export type Item = {
  id: string;            // producto: «p-<id>»; ítem libre: «o-<rubroId>-<n>»
  rubro: string;         // nombre corto del rubro, como se muestra
  producto?: string;     // nombre del producto (no está en los ítems libres)
  otro?: string;         // texto libre de «Agregar otro producto de este rubro»
  cant: number;
  medida?: string;
  thumb?: string;
};
export type Entrega = "" | "retiro" | "envio";
export type Datos = { nombre: string; localidad: string; entrega: Entrega; direccion: string; comentario: string };
export type Textos = { saludo: string; pie: string; retiro: string; envio: string };

export const VACIO: Datos = { nombre: "", localidad: "", entrega: "", direccion: "", comentario: "" };
export const MAX = { items: 40, cant: 9999, texto: 120, medida: 60, comentario: 300 };
/** Largo máximo de un link wa.me que abre bien en todos lados (WhatsApp web, Android, iOS). */
export const SAFE_URL = 2000;
const DIAS7 = 7 * 24 * 3600 * 1000;
const KEY = "gastaldi-lista";

/**
 * Lo que escribe la persona no puede romper el mensaje: sin saltos de línea (no puede inventar renglones
 * ni ítems), sin caracteres de control, invisibles ni de dirección de texto, espacios simples y con tope.
 */
export function limpiar(s: unknown, max: number = MAX.texto): string {
  if (typeof s !== "string") return "";
  return [...s.normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb]/g, " ")
    .replace(/\s+/g, " ").trim()].slice(0, max).join("").trim();
}
export const cantidad = (n: unknown) => { const v = Math.floor(Number(n)); return Number.isFinite(v) ? Math.min(MAX.cant, Math.max(1, v)) : 1; };

function linea(it: Item, i: number): string {
  const rubro = limpiar(it.rubro, 60), medida = limpiar(it.medida, MAX.medida), cant = cantidad(it.cant);
  const extra = (it.otro && cant === 1 ? "" : ` — Cant: ${cant}`) + (medida ? ` — Medida: ${medida}` : "");
  return it.otro ? `${i + 1}. Otro (${rubro}): ${limpiar(it.otro)}${extra}` : `${i + 1}. ${limpiar(it.producto)} — ${rubro}${extra}`;
}

/** El mensaje completo. `desde` numera los ítems cuando se manda en partes. */
export function mensaje(items: Item[], datos: Partial<Datos>, t: Textos, parte?: { n: number; de: number; desde: number }): string {
  const d = limpiarDatos(datos);
  const ls = [parte ? `${t.saludo} (parte ${parte.n} de ${parte.de})` : t.saludo, ""];
  items.forEach((it, i) => ls.push(linea(it, i + (parte?.desde ?? 0))));
  const extra: string[] = [];
  if (!parte || parte.n === 1) {
    if (d.nombre) extra.push(`Nombre: ${d.nombre}`);
    if (d.localidad) extra.push(`Localidad: ${d.localidad}`);
    if (d.entrega === "retiro") extra.push(`Entrega: ${t.retiro}`);
    if (d.entrega === "envio") extra.push(`Entrega: ${t.envio}${d.direccion ? ` — ${d.direccion}` : ""}`);
    if (d.comentario) extra.push(`Comentario: ${d.comentario}`);
  }
  if (extra.length) ls.push("", ...extra);
  if (t.pie) ls.push("", t.pie);
  return ls.join("\n");
}

export const waUrl = (numero: string, texto: string) => `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;

/** Uno o más links: si el mensaje no entra en un link seguro, se reparte la lista en partes que sí entren. */
export function links(items: Item[], d: Partial<Datos>, t: Textos, numero: string): { url: string; texto: string }[] {
  const uno = mensaje(items, d, t);
  if (waUrl(numero, uno).length <= SAFE_URL || items.length < 2) return [{ url: waUrl(numero, uno), texto: uno }];
  for (let de = 2; de <= items.length; de++) {
    const tam = Math.ceil(items.length / de), partes = [];
    for (let k = 0; k < de; k++) {
      const desde = k * tam, sub = items.slice(desde, desde + tam);
      if (!sub.length) break;
      const texto = mensaje(sub, d, t, { n: k + 1, de, desde });
      partes.push({ url: waUrl(numero, texto), texto });
    }
    partes.forEach((p, k) => { p.texto = p.texto.replace(/\(parte \d+ de \d+\)/, `(parte ${k + 1} de ${partes.length})`); p.url = waUrl(numero, p.texto); });
    if (partes.every((p) => p.url.length <= SAFE_URL)) return partes;
  }
  return items.map((it, i) => { const texto = mensaje([it], d, t, { n: i + 1, de: items.length, desde: i }); return { url: waUrl(numero, texto), texto }; });
}

/* ------------------------------ Guardado ------------------------------ */
export type Estado = { items: Item[]; datos: Datos };
const limpiarItem = (x: Partial<Item>): Item | null => {
  const rubro = limpiar(x?.rubro, 60), producto = limpiar(x?.producto), otro = limpiar(x?.otro);
  if (!rubro || (!producto && !otro) || typeof x?.id !== "string") return null;
  return { id: x.id.slice(0, 80), rubro, ...(producto ? { producto } : { otro }), cant: cantidad(x.cant), ...(limpiar(x.medida, MAX.medida) ? { medida: limpiar(x.medida, MAX.medida) } : {}), ...(typeof x.thumb === "string" && x.thumb.startsWith("/") ? { thumb: x.thumb } : {}) };
};
export function limpiarDatos(d: Partial<Datos> | undefined): Datos {
  const entrega: Entrega = d?.entrega === "retiro" || d?.entrega === "envio" ? d.entrega : "";
  return { nombre: limpiar(d?.nombre, 60), localidad: limpiar(d?.localidad, 60), entrega, direccion: entrega === "envio" ? limpiar(d?.direccion, MAX.texto) : "", comentario: limpiar(d?.comentario, MAX.comentario) };
}
/** Los datos tal como se escriben (para no comerle los espacios mientras tipea); se limpian al armar el mensaje. */
function crudos(d: unknown): Datos {
  const o = { ...VACIO }; if (!d || typeof d !== "object") return o;
  for (const k of Object.keys(VACIO) as (keyof Datos)[]) { const v = (d as Record<string, unknown>)[k]; if (typeof v === "string") (o as Record<string, string>)[k] = v.slice(0, MAX.comentario); }
  if (o.entrega !== "retiro" && o.entrega !== "envio") o.entrega = "";
  return o;
}
export function cargar(now = Date.now()): Estado {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || raw.v !== 1 || typeof raw.t !== "number" || now - raw.t > DIAS7 || !Array.isArray(raw.items)) { localStorage.removeItem(KEY); return { items: [], datos: { ...VACIO } }; }
    return { items: raw.items.map(limpiarItem).filter(Boolean).slice(0, MAX.items) as Item[], datos: crudos(raw.datos) };
  } catch { return { items: [], datos: { ...VACIO } }; }
}
export function guardar(e: Estado, now = Date.now()) {
  try {
    if (!e.items.length && !Object.values(e.datos).some(Boolean)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ v: 1, t: now, items: e.items, datos: e.datos }));
  } catch { /* sin espacio o almacenamiento bloqueado: la lista sigue andando mientras la página esté abierta */ }
}
