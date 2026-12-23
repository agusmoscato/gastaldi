import type { Metadata, Viewport } from "next";
import { Archivo, Hanken_Grotesk } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import "./brand.generated.css";
import { media } from "@/content/media";
import { OG_DEFAULT, abs } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { siteConfig as s } from "@/content/site.config";
import { Header } from "@/components/Header";
import { AvisoBar } from "@/components/AvisoBar";
import { Footer } from "@/components/Footer";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { ListaFloat } from "@/components/lista/ListaFloat";
import { STAGING } from "@/lib/staging";
import { ScrollFx } from "@/components/ScrollFx";

// display "optional": la usa si llega en los primeros ~100 ms (está precargada) y si no, se queda con la de reemplazo sin cambiarla después.
// Con "swap" el título cortaba en otros renglones al llegar la fuente semi-extendida y movía la portada (CLS).
const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", display: "optional" }); // semi-extendida (wdth 112) a peso 800: acompaña al logo extendido
const sans = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(s.url),
  title: { default: `${s.nombre} | ${s.lema}`, template: `%s | ${s.nombreCorto}` },
  description: s.descripcion,
  openGraph: { type: "website", locale: "es_AR", siteName: s.nombre, title: `${s.nombre} | ${s.lema}`, description: s.descripcion, images: [{ url: OG_DEFAULT, width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: [OG_DEFAULT] },
  icons: { icon: media.favicon ?? "/brand/favicon.svg", apple: media.appleTouch ?? undefined },
  ...(STAGING ? { robots: { index: false, follow: false } } : {}),
  ...(s.searchConsoleVerification && !STAGING ? { verification: { google: s.searchConsoleVerification } } : {}),
};
export const viewport: Viewport = { themeColor: "#16181a", width: "device-width", initialScale: 1 };

const logoUrl = abs(media.logo?.src ?? "/brand/favicon.svg");
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["HardwareStore", "LocalBusiness"],
      "@id": `${s.url}/#negocio`,
      name: s.nombre,
      url: s.url,
      logo: logoUrl,
      image: abs(OG_DEFAULT),
      description: s.descripcion,
      telephone: s.whatsapp.lineas.map((l) => l.visible),
      address: { "@type": "PostalAddress", streetAddress: s.direccion.calle, addressLocality: s.direccion.localidad, addressRegion: s.direccion.provincia, postalCode: s.direccion.cp, addressCountry: s.direccion.pais },
      ...(s.direccion.lat != null && s.direccion.lng != null ? { geo: { "@type": "GeoCoordinates", latitude: s.direccion.lat, longitude: s.direccion.lng } } : {}),
      hasMap: s.direccion.mapsUrl,
      areaServed: s.areaServed.map((name) => ({ "@type": "AdministrativeArea", name })),
      // Solo se publican los horarios que el cliente cargó en el panel (sin días cargados no hay datos de horario).
      ...(s.horarios.schema.length ? { openingHoursSpecification: s.horarios.schema.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: h.dias, opens: h.abre, closes: h.cierra })) } : {}),
      sameAs: [s.redes.instagram, s.redes.facebook, s.googleBusinessUrl].filter(Boolean),
    },
    { "@type": "WebSite", "@id": `${s.url}/#web`, url: s.url, name: s.nombre, inLanguage: "es-AR", publisher: { "@id": `${s.url}/#negocio` } },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const ga = STAGING ? undefined : process.env.NEXT_PUBLIC_GA_ID;
  // suppressHydrationWarning en <html>: el script del aviso le pone data-aviso antes de pintar (ver AvisoBar).
  return (
    <html lang="es-AR" className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <body>
        {STAGING && <div role="note" className="bg-[#fde68a] px-3 py-1 text-center text-xs font-semibold text-[#111]">Versión de prueba · no es la web publicada</div>}
        <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:bg-white focus:p-3 focus:font-bold">Saltar al contenido</a>
        <AvisoBar />
        <Header />
        <main id="contenido">{children}</main>
        <Footer />
        <WhatsAppFloat />
        <ListaFloat />
        <ScrollFx />
        <JsonLd data={jsonLd} />
        {ga && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config','${ga}');`}</Script>
          </>
        )}
      </body>
    </html>
  );
}
