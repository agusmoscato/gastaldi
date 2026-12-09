"use client";
import { useEffect, useState } from "react";

/** Indicador de scroll del hero: desaparece al bajar. */
export function ScrollCue() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const on = () => setGone(window.scrollY > 40);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 bottom-3 hidden justify-center transition-opacity duration-300 md:flex ${gone ? "opacity-0" : "opacity-100"}`}>
      <svg viewBox="0 0 24 24" className="cue size-8 text-white" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </div>
  );
}
