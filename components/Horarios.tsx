import { siteConfig } from "@/content/site.config";

/** Días y horarios cargados en el panel. Sin horarios cargados, se invita a consultar por WhatsApp (no se inventan días). */
export function Horarios({ className = "", strong = false }: { className?: string; strong?: boolean }) {
  const h = siteConfig.horarios.resumen;
  // Sin días cargados: horario general confirmado (sin días). Sin nada: se invita a consultar.
  if (!h.length) return <p className={className}>{siteConfig.horarios.general || "Consultanos por WhatsApp los días y horarios de atención."}</p>;
  return (
    <p className={className}>
      {h.map((l, i) => (
        <span key={i} className="block">{strong ? <strong>{l.dias}</strong> : l.dias}: {l.horas}</span>
      ))}
    </p>
  );
}
