import type { NextConfig } from "next";
// Exportación estática: genera /out con HTML puro, listo para hosting compartido (Hostinger). Ver README.
// STAGING también en el navegador (los eventos de analítica se apagan en el build de prueba).
const config: NextConfig = { output: "export", trailingSlash: true, images: { unoptimized: true }, env: { STAGING: process.env.STAGING === "1" ? "1" : "" } };
export default config;
