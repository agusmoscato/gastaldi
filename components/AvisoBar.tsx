import { siteConfig } from "@/content/site.config";
import { AvisoCerrar } from "./AvisoCerrar";

/** Fecha de hoy en Argentina, AAAA-MM-DD. */
const hoyAR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
/** Para meter un valor en el script en línea sin que pueda cerrar la etiqueta. */
const js = (v: string) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, (c) => (c === "\u2028" ? "\\u2028" : "\\u2029"));

/**
 * Barra de aviso (ej. vacaciones) entre `desde` y `hasta`. Sin saltos de diseño (CLS 0):
 * - Sale en el HTML estático; si al compilar la fecha está en el rango, ya se ve sin esperar al JS.
 * - El script que va justo debajo corre antes de que se pinte el resto de la página y decide con la fecha real:
 *   la oculta si venció o si la persona la cerró (localStorage), o la muestra si entró en el rango después del build.
 */
export function AvisoBar() {
  const { texto, desde, hasta, activo } = siteConfig.aviso;
  if (!activo || !texto || !desde || !hasta) return null;
  const d = hoyAR(), enRango = d >= desde && d <= hasta;
  const script = `(function(){var on=${enRango};try{var d=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Argentina/Buenos_Aires"}).format(new Date());on=d>=${js(desde)}&&d<=${js(hasta)}&&localStorage.getItem("aviso-cerrado")!==${js(texto)}}catch(e){}document.documentElement.setAttribute("data-aviso",on?"on":"off")})()`;
  return (
    <>
      <div id="aviso" role="region" aria-label="Aviso" data-b={enRango ? "1" : "0"} className="aviso on-dark relative bg-brand-ink text-white">
        <p className="mx-auto max-w-7xl px-14 py-2.5 text-center text-sm font-semibold leading-snug">{texto}</p>
        <AvisoCerrar texto={texto} />
      </div>
      <script dangerouslySetInnerHTML={{ __html: script }} />
    </>
  );
}
