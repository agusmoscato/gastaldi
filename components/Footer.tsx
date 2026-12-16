import Link from "next/link";
import { siteConfig as s } from "@/content/site.config";
import { rubros } from "@/content/rubros";
import { BrandMark } from "./Logo";
import { media } from "@/content/media";
import { FacebookIcon, InstagramIcon } from "./Icons";
import { waLink } from "@/lib/whatsapp";

export function Footer() {
  return (
    <footer className="on-dark hatch bg-carbon text-white/85">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-4 md:px-8">
        <div>
          <div className="flex items-center gap-3 text-white"><BrandMark height={56} onDark />{!(media.logo && s.logoIncluyeNombre) && <span translate="no" className="display text-2xl">Gastaldi</span>}</div>
          <p className="mt-4 max-w-xs text-sm">{s.lema}.</p>
          <div className="mt-5 flex gap-2">
            <a href={s.redes.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="grid size-11 place-items-center border border-white/25 hover:bg-white hover:text-carbon"><InstagramIcon className="size-5" /></a>
            {s.redes.facebook && <a href={s.redes.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="grid size-11 place-items-center border border-white/25 hover:bg-white hover:text-carbon"><FacebookIcon className="size-5" /></a>}
          </div>
        </div>
        <div>
          <h2 className="display mb-4 text-xl text-white">Visitanos</h2>
          <address className="text-sm not-italic leading-relaxed">
            {s.direccion.calle}<br />{s.direccion.localidad}, {s.direccion.provincia}<br />
            <a className="underline underline-offset-4" href={s.direccion.mapsUrl} target="_blank" rel="noopener noreferrer">Cómo llegar</a>
          </address>
          <p className="mt-4 text-sm">{s.horarios.confirmados && <>{s.horarios.dias}<br /></>}{s.horarios.tramos.join(" y ")} hs</p>
        </div>
        <div>
          <h2 className="display mb-4 text-xl text-white">WhatsApp</h2>
          <ul className="space-y-1 text-sm">
            {s.whatsapp.lineas.map((l) => (
              <li key={l.id}><a className="inline-flex min-h-11 items-center underline underline-offset-4" href={waLink({}, l.numero)} target="_blank" rel="noopener noreferrer">{l.etiqueta}: {l.visible}</a></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="display mb-4 text-xl text-white">Rubros</h2>
          <ul className="grid grid-cols-1 text-sm">
            {rubros.slice(0, 6).map((r) => (
              <li key={r.id}><Link className="inline-flex min-h-9 items-center hover:underline" href={`/productos#${r.slug}`}>{r.nombre}</Link></li>
            ))}
            <li><Link className="inline-flex min-h-9 items-center font-semibold text-white underline underline-offset-4" href="/productos">Ver todos</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/55">
        © {new Date().getFullYear()} {s.nombre} · Sitio desarrollado por <a href="https://moscode.com.ar" target="_blank" rel="noopener" className="underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:text-white focus-visible:underline">Moscode</a>
      </div>
    </footer>
  );
}
