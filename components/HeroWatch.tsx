"use client";
import { useEffect, useRef } from "react";

/** Marca <html data-hero="1"> mientras el hero está en pantalla: el CSS oculta el botón flotante de WhatsApp (el hero ya tiene el suyo). */
export function HeroWatch() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const root = document.documentElement;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) root.dataset.hero = "1"; else delete root.dataset.hero; }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); delete root.dataset.hero; };
  }, []);
  return <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" />;
}
