import type { NextConfig } from "next";
// Exportación estática: genera /out con HTML puro, listo para hosting compartido (Hostinger). Ver README.
const config: NextConfig = { output: "export", trailingSlash: true, images: { unoptimized: true } };
export default config;
