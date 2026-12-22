"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { siteConfig } from "@/content/site.config";
import { BrandMark } from "./Logo";
import { media } from "@/content/media";
import { AvisoBar } from "./AvisoBar";
import { WhatsAppButton } from "./WhatsAppButton";
import { ListaButton } from "./lista/ListaButton";

export const NAV = [
  { href: "/", label: "Inicio" },
  { href: "/nosotros", label: "Nosotros" },
  { href: "/productos", label: "Productos" },
  { href: "/mayoristas", label: "Mayoristas" },
  { href: "/contacto", label: "Contacto" },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
    <AvisoBar />
    <header className={`hdr on-dark sticky top-0 z-40 text-white ${scrolled ? "scrolled" : ""}`}>
      <div className="hdr-in mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:h-20 md:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-3" aria-label={`${siteConfig.nombre} - Inicio`}>
          <BrandMark height={40} onDark compact />
          {!media.logo && <span translate="no" className="display text-xl leading-none">Gastaldi<span className="block text-[0.56em] font-semibold tracking-[0.08em] text-arena sm:text-[0.62em] sm:tracking-[0.12em]">Campo y Construcción</span></span>}
        </Link>
        <nav aria-label="Principal" className="hidden items-center gap-8 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined}
              className={`py-2 text-[0.95rem] font-semibold underline-offset-8 hover:underline ${path === n.href ? "underline decoration-brand decoration-4" : ""}`}>{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ListaButton />
          <WhatsAppButton origen="header" className="btn btn-wa max-sm:!hidden !min-h-11">Consultar</WhatsAppButton>
          <button type="button" className="grid size-12 place-items-center lg:hidden" aria-expanded={open} aria-controls="menu-movil" aria-label={open ? "Cerrar menú" : "Abrir menú"} onClick={() => setOpen(!open)}>
            <span aria-hidden="true" className="relative block h-3.5 w-7">
              <span className={`absolute left-0 h-0.5 w-7 bg-white transition-transform duration-200 ${open ? "top-1.5 rotate-45" : "top-0"}`} />
              <span className={`absolute left-0 h-0.5 w-7 bg-white transition-transform duration-200 ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
            </span>
          </button>
        </div>
      </div>
      {open && (
        <div id="menu-movil" className="hatch fixed inset-x-0 top-16 bottom-0 z-40 flex overscroll-contain flex-col justify-between overflow-y-auto bg-carbon px-6 pb-8 pt-6 lg:hidden">
          <nav aria-label="Menú móvil">
            <ul>
              {NAV.map((n, i) => (
                <li key={n.href} className="menu-item border-b border-white/10" style={{ "--i": i } as React.CSSProperties}>
                  <Link href={n.href} className="display flex min-h-16 items-center text-4xl">{n.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <WhatsAppButton origen="menu-movil" className="btn btn-wa mt-8 w-full" />
        </div>
      )}
    </header>
    </>
  );
}
