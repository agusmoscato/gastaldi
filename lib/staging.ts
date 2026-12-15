/** Modo prueba: solo con STAGING=1 al compilar (npm run build:staging). El build de producción no lo activa. */
export const STAGING = process.env.STAGING === "1";
