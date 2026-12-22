"use client";
import { waLink, type WaContext } from "@/lib/whatsapp";
import { trackWhatsApp, trackLista } from "@/lib/analytics";
import { WaIcon } from "./Icons";

type Props = WaContext & { children?: React.ReactNode; className?: string; origen?: string; numero?: string; icon?: boolean; /** rubro corto: manda también consult_now (Consultar ahora en Productos) */ consulta?: string };

export function WhatsAppButton({ children = "Consultar por WhatsApp", className = "btn btn-wa", origen, numero, icon = true, consulta, ...ctx }: Props) {
  return (
    <a href={waLink(ctx, numero)} target="_blank" rel="noopener noreferrer" className={className}
      onClick={() => { trackWhatsApp({ rubro: ctx.rubro, producto: ctx.producto, origen }); if (consulta) trackLista("consult_now", { rubro: consulta, producto: ctx.producto ?? "" }); }}>
      {icon && <WaIcon className="size-5 shrink-0" />}
      {children}
    </a>
  );
}
