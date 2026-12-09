"use client";
import { waLink, type WaContext } from "@/lib/whatsapp";
import { trackWhatsApp } from "@/lib/analytics";
import { WaIcon } from "./Icons";

type Props = WaContext & { children?: React.ReactNode; className?: string; origen?: string; numero?: string; icon?: boolean };

export function WhatsAppButton({ children = "Consultar por WhatsApp", className = "btn btn-wa", origen, numero, icon = true, ...ctx }: Props) {
  return (
    <a href={waLink(ctx, numero)} target="_blank" rel="noopener noreferrer" className={className}
      onClick={() => trackWhatsApp({ rubro: ctx.rubro, producto: ctx.producto, origen })}>
      {icon && <WaIcon className="size-5 shrink-0" />}
      {children}
    </a>
  );
}
