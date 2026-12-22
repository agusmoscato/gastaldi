/**
 * La historia de Nosotros llega como HTML desde el panel, que ya la limpia (solo p, strong, em, ul, ol, li, br y a con href seguro).
 * Igual se vuelve a revisar acá antes de publicarla: si aparece cualquier otra etiqueta o atributo, el build falla (no se publica).
 */
const TAG = /<\/?([a-zA-Z0-9]+)([^>]*)>/g;
const OK = new Set(["p", "strong", "em", "ul", "ol", "li", "br", "a"]);
export function safeHtml(html: string): string {
  for (const m of html.matchAll(TAG)) {
    const tag = m[1].toLowerCase(), attrs = m[2].trim();
    if (!OK.has(tag)) throw new Error(`HTML no permitido en el texto del panel: <${tag}>`);
    if (attrs && attrs !== "/") {
      if (tag !== "a" || m[0].startsWith("</")) throw new Error(`Atributo no permitido en <${tag}>`);
      if (!/^href="(https:\/\/|mailto:|tel:|\/(?!\/))[^"<>]*"( rel="noopener noreferrer" target="_blank")?$/.test(attrs)) throw new Error(`Link no permitido: ${attrs}`);
    }
  }
  return html;
}
