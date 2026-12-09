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

/** Logo real si existe en media-raw/logo, si no el placeholder. */
export function BrandMark({ height = 44 }: { height?: number }) {
  const l = media.logo;
  if (!l) return <LogoMark size={height} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={l.src} alt="" width={Math.round((height * l.w) / l.h)} height={height} style={{ height, width: "auto" }} />;
}
