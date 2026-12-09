"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Parallax muy leve (transform). Se desactiva en celular y con reduced motion. */
export function Parallax({ children, className = "", amount = 40 }: { children: ReactNode; className?: string; amount?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    const el = outer.current, tr = inner.current;
    if (!el || !tr || !mq.matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; // -1..1 aprox.
      tr.style.transform = `translate3d(0, ${Math.max(-1, Math.min(1, p)) * -amount}px, 0)`;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    addEventListener("scroll", on, { passive: true });
    return () => { removeEventListener("scroll", on); if (raf) cancelAnimationFrame(raf); };
  }, [amount]);
  return (
    <div ref={outer} className={`overflow-hidden ${className}`}>
      <div ref={inner} className="absolute -inset-y-[40px] inset-x-0 will-change-transform lg:-inset-y-[40px]">{children}</div>
    </div>
  );
}
