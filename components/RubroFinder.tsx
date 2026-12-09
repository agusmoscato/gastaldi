"use client";
import Link from "next/link";
import { useState } from "react";
import { rubros } from "@/content/rubros";

const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Buscador de rubros para la 404. */
export function RubroFinder() {
  const [q, setQ] = useState("");
  const list = rubros.filter((r) => !q.trim() || norm(r.nombre).includes(norm(q.trim())));
  return (
    <div>
      <label htmlFor="buscar-rubro" className="sr-only">Buscar rubro</label>
      <input id="buscar-rubro" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar rubro…" autoComplete="off" className="h-12 w-full max-w-md border-2 border-carbon/25 bg-white px-4 text-base outline-none focus:border-brand" />
      <ul className="mt-5 flex flex-wrap gap-2" aria-live="polite">
        {list.map((r) => (<li key={r.id}><Link href={`/productos/#${r.slug}`} className="inline-flex min-h-11 items-center border border-carbon/25 bg-white px-4 text-sm font-semibold hover:border-brand hover:bg-brand hover:text-white">{r.nombre.split(" / ")[0]}</Link></li>))}
        {list.length === 0 && <li className="text-muted">No hay rubros con ese nombre. Consultanos por WhatsApp.</li>}
      </ul>
    </div>
  );
}
