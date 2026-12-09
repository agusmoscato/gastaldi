# Redirecciones 301 desde la web vieja

Relevamiento de `egastaldi.com.ar` (WordPress + WooCommerce) hecho el 2026-12-09 desde su `sitemap.xml`,
`robots.txt`, menú y footer. Las reglas están en `public/.htaccess` (sección 3) y se aplican con 301.
Regla de oro: **ninguna URL vieja termina en 404**; si no hay equivalente va a la página más cercana.

| URL vieja | Destino nuevo | Motivo |
|---|---|---|
| `/` | `/` | Igual |
| `/nosotros/`, `/contacto/` | igual | Mismo path (no requieren regla) |
| `/tienda/` y `/tienda/page/N/` (24 páginas) | `/productos/` | El catálogo pasó a Productos |
| `/marcas/` | `/productos/` | No hay página de marcas (sección oculta hasta tener logos) |
| `/blog/`, `/category/*`, `/tag/*`, `/author/*`, `/feed/`, `/comments/feed/`, `/2015/11/` | `/nosotros/` | Sin blog. Contenido institucional más cercano |
| `/ciel-exitoso-lanzamiento-de-durlock/` | `/productos/#construccion-en-seco` | Único post (2015, Durlock) |
| `/testimonios/` | `/nosotros/` | Sin testimonios cargados |
| `/preguntas-frecuentes/` | `/contacto/` | Las preguntas frecuentes ahora viven en Contacto |
| `/politica-de-privacidad/`, `/reembolso_devoluciones/` | `/contacto/` | Sin tienda online: no aplica reembolso |
| `/lista-de-presupuesto/` | `/mayoristas/` | Pedido de cotización |
| `/cuenta/`, `/lista-de-deseos/`, `/carrito/`, `/checkout/`, `/pago/` | `/productos/` | Se eliminó carrito/cuenta |
| `/etiqueta-producto/*` | `/productos/` | Etiquetas de WooCommerce |
| `/wp-sitemap*.xml` | `/sitemap.xml` | Sitemap nuevo |
| `/categoria-producto/{termotanques,tanques,tubos,acqua-system,sigas}/` y `/productos/<igual>/*` | `/productos/#plomeria` | Rubro Plomería |
| `…/{calefactores,tromen,barbieri,caldera}/…` | `/productos/#tromen` | Rubro Tromen |
| `…/{puertas-de-exterior,puertas-de-interior,oblak,aluminio,ventanas}/…` | `/productos/#aberturas` | Rubro Aberturas |
| `…/{placas,enchapadora-san-juan}/…` | `/productos/#melamina` | Rubro Melamina |
| `…/{construccion-en-seco,durlock,eternit,placas-eternit}/…` | `/productos/#construccion-en-seco` | Rubro Construcción en seco |
| `…/{sanitario,ferrum,acero}/…` | `/productos/#sanitarios` | Rubro Sanitarios (acero = bachas Johnson) |
| `…/fv/…` | `/productos/#griferias` | Rubro Griferías |
| `…/cortines/…` | `/productos/#porcelanatos-y-ceramicas` | Rubro Porcelanatos y cerámicas |
| `…/hierros-y-metales/…` | `/productos/#hierros-y-mallas` | Rubro Hierros |
| `…/madera/…` | `/productos/#maderas` | Rubro Maderas |
| `…/{postes,sincategoria}/…` | `/productos/#corralon-de-materiales` | Rubro Corralón |
| Cualquier otra `/categoria-producto/*` o `/productos/<cat>/<producto>/` (~373 productos) | `/productos/` | Fallback |

Notas
- `/categoria-producto/banio-y-griferia/` ya daba 404 en el sitio viejo; igual cae en el fallback.
- Las rutas que no se pudieron leer (preguntas frecuentes, privacidad, reembolsos, cuenta, presupuesto, testimonios, lista de deseos) están mapeadas por su nombre, **sin haber visto su contenido**.
- Las 373 URLs de producto se redirigen por categoría, no una por una: el catálogo nuevo no tiene fichas individuales.
- Después de publicar: probar con `curl -I https://egastaldi.com.ar/tienda/` (debe dar `301`) y subir el sitemap nuevo a Search Console.
- Ojo: el sitio viejo se sirve desde la misma raíz. Antes de subir el nuevo, hacer backup del WordPress si el cliente quiere conservarlo.
