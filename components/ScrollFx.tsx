"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Efectos de scroll sutiles (solo transform y opacity):
 *  - [data-fx="title"]: el título entra por líneas, una sola vez (IntersectionObserver).
 *  - [data-fx="zoom"]: zoom-out 1.1 → 1 de la foto dentro de su marco. Con animation-timeline: view() lo hace el CSS; sin soporte, este fallback con IntersectionObserver.
 * Con prefers-reduced-motion no se hace nada: los textos y fotos quedan visibles y estáticos.
 */
export function ScrollFx() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("fx-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -10% 0px" });
    document.querySelectorAll<HTMLElement>('[data-fx="title"]').forEach((h) => {
      if (h.dataset.split || h.getBoundingClientRect().top < innerHeight * 0.9) return; // ya visible al cargar: sin animación (evita el parpadeo)
      const text = (h.textContent ?? "").trim();
      if (!text) return;
      h.dataset.split = "1"; h.textContent = "";
      const sr = document.createElement("span"); sr.className = "sr-only"; sr.textContent = text; h.append(sr);
      const words = text.split(/\s+/).map((w) => { const s = document.createElement("span"); s.className = "tl-w"; s.setAttribute("aria-hidden", "true"); s.textContent = w; h.append(s, " "); return s; });
      let line = -1, top = -1;
      words.forEach((s) => { if (s.offsetTop !== top) { top = s.offsetTop; line++; } s.style.setProperty("--l", String(line)); });
      io.observe(h);
    });
    if (!CSS.supports("animation-timeline", "view()")) {
      document.querySelectorAll<HTMLElement>('[data-fx="zoom"]').forEach((el) => { el.classList.add("fx-pre"); io.observe(el); });
    }
    return () => io.disconnect();
  }, [path]);
  return null;
}
