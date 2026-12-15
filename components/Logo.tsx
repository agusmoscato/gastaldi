import { media } from "@/content/media";

/** Placeholder hasta recibir el logo (npm run media lo reemplaza). */
export function LogoMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="3" fill="var(--color-brand)" />
      <text x="24" y="37" textAnchor="middle" fontFamily="var(--font-display), Arial Narrow, sans-serif" fontWeight="900" fontSize="38" fill="#fff">G</text>
    </svg>
  );
}

/**
 * Logo real si existe en media-raw/logo, si no el placeholder.
 * onDark: versión blanca (header y footer son oscuros). compact: en pantallas angostas muestra solo el isotipo.
 */
export function BrandMark({ height = 44, onDark = false, compact = false }: { height?: number; onDark?: boolean; compact?: boolean }) {
  const l = media.logo;
  if (!l) return <LogoMark size={height} />;
  const full = onDark && media.logoBlanco ? media.logoBlanco : l.src;
  const iso = onDark ? media.isotipoBlanco : media.isotipo?.src;
  const w = Math.round((height * l.w) / l.h);
  /* eslint-disable @next/next/no-img-element */
  if (compact && iso && media.isotipo) {
    const iw = Math.round((height * media.isotipo.w) / media.isotipo.h);
    return (<>
      <img src={iso} alt="" width={iw} height={height} style={{ height, width: "auto" }} className="sm:hidden" />
      <img src={full} alt="" width={w} height={height} style={{ height, width: "auto" }} className="hidden sm:block" />
    </>);
  }
  return <img src={full} alt="" width={w} height={height} style={{ height, width: "auto" }} />;
}
