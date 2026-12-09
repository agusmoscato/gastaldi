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
