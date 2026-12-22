declare global { interface Window { gtag?: (...args: unknown[]) => void } }
export function trackWhatsApp(params: { rubro?: string; producto?: string; origen?: string }) {
  if (typeof window !== "undefined" && window.gtag) {
    window.gtag("event", "whatsapp_click", { rubro: params.rubro ?? "", producto: params.producto ?? "", origen: params.origen ?? "" });
  }
}

export function trackLead(params: { formulario: "contacto" | "mayorista"; rubro?: string }) {
  if (typeof window !== "undefined" && window.gtag) {
    window.gtag("event", "generate_lead", { formulario: params.formulario, rubro: params.rubro ?? "" });
  }
}

/** Eventos de la lista de consulta. En el build de prueba (STAGING) no se manda nada. */
type ListaEvento =
  | ["add_to_list", { rubro: string; producto: string }]
  | ["view_list", { items: number }]
  | ["send_list_whatsapp", { items: number }]
  | ["consult_now", { rubro: string; producto: string }];
export function trackLista(...[name, params]: ListaEvento) {
  if (process.env.STAGING === "1") return;
  if (typeof window !== "undefined" && window.gtag) window.gtag("event", name, params);
}
