"use client";
import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { trackLead } from "@/lib/analytics";
import { rubros } from "@/content/rubros";
import { WhatsAppButton } from "./WhatsAppButton";

type Kind = "contact" | "quote";
const field = "mt-1 h-12 w-full border-2 border-carbon/25 bg-white px-3 text-base outline-none focus:border-brand";

function F({ kind, name, label, type = "text", required = true, auto, error }: { kind: string; name: string; label: string; type?: string; required?: boolean; auto?: string; error?: string }) {
  return (
    <div>
      <label htmlFor={`${kind}-${name}`} className="text-sm font-semibold">{label}{required && <span aria-hidden="true"> *</span>}</label>
      <input id={`${kind}-${name}`} name={name} type={type} required={required} autoComplete={auto} spellCheck={type === "text" ? undefined : false} inputMode={type === "tel" ? "tel" : type === "email" ? "email" : undefined} aria-invalid={!!error} aria-describedby={error ? `${kind}-${name}-e` : undefined} className={`${field} ${error ? "shake !border-red-700" : ""}`} />
      {error && <p id={`${kind}-${name}-e`} className="mt-1 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}

/** `opciones`: rubros que se pueden elegir (Mayoristas tiene su propia lista, editable en el panel). Por defecto, todos los activos. */
export function ContactForm({ kind, opciones }: { kind: Kind; opciones?: string[] }) {
  const [state, setState] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const quote = kind === "quote";
  const token = useRef<{ t: string; s: string } | null>(null);
  const [, setShake] = useState(0);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITEKEY;

  // Token de tiempo firmado por el servidor (trampa antispam: no se acepta un envío en < 3 s).
  useEffect(() => {
    let alive = true;
    fetch("/api/token.php", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (alive && j.ok) token.current = { t: j.t, s: j.s }; }).catch(() => {});
    return () => { alive = false; };
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setState("sending"); setErr(""); setFieldErr({});
    try {
      if (!token.current) {
        const r = await fetch("/api/token.php", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
        if (r?.ok) token.current = { t: r.t, s: r.s };
      }
      const payload: Record<string, string> = { ...(Object.fromEntries(new FormData(form)) as Record<string, string>), _t: token.current?.t ?? "", _s: token.current?.s ?? "", pagina: location.pathname };
      const res = await fetch(quote ? "/api/mayorista.php" : "/api/contacto.php", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({ ok: false, errors: { _: "Respuesta inválida del servidor." } }));
      if (data.ok) { trackLead({ formulario: quote ? "mayorista" : "contacto", rubro: payload.rubro ?? "" }); setState("ok"); form.reset(); return; }
      const { _: general, ...fields } = (data.errors ?? {}) as Record<string, string>;
      setFieldErr(fields); setErr(general ?? (Object.keys(fields).length ? "Revisá los campos marcados." : "Error al enviar.")); setState("error"); setShake((n) => n + 1);
      if (res.status === 400 && general) token.current = null;
      const first = Object.keys(fields)[0]; if (first) setTimeout(() => form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(), 0);
    } catch { setErr("No pudimos conectar. Escribinos por WhatsApp."); setState("error"); }
  }

  if (state === "ok") {
    return (
      <div role="status" className="success-pop border-l-4 border-brand bg-white p-6">
        <svg viewBox="0 0 52 52" className="mb-3 size-14" aria-hidden="true"><circle cx="26" cy="26" r="24" fill="none" stroke="var(--color-brand)" strokeWidth="3" className="draw" pathLength={1} /><path d="M15 27l8 8 15-17" fill="none" stroke="var(--color-brand)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="draw draw-2" pathLength={1} /></svg>
        <p className="display text-4xl">¡Mensaje enviado!</p>
        <p className="mt-2">Te respondemos a la brevedad. Si es urgente, escribinos por WhatsApp.</p>
        <WhatsAppButton origen={`form-${kind}-ok`} className="btn btn-wa mt-5" />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate={false} className="grid grid-cols-1 gap-4 bg-white p-5 md:p-8">
      <div aria-hidden="true" className="absolute -left-[9999px]"><label>No completar<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {siteKey && (<><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="lazyOnload" /><div className="cf-turnstile" data-sitekey={siteKey} data-response-field-name="cf-turnstile-response" /></>)}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <F kind={kind} error={fieldErr.nombre} name="nombre" label="Nombre" auto="name" />
        {quote ? <F kind={kind} error={fieldErr.empresa} name="empresa" label="Empresa" auto="organization" /> : <F kind={kind} error={fieldErr.telefono} name="telefono" label="Teléfono" type="tel" auto="tel" />}
        {quote && <F kind={kind} error={fieldErr.telefono} name="telefono" label="Teléfono" type="tel" auto="tel" />}
        <F kind={kind} error={fieldErr.email} name="email" label="Email" type="email" auto="email" />
        {quote && <F kind={kind} error={fieldErr.localidad} name="localidad" label="Localidad de entrega" />}
      </div>
      <div>
        <label htmlFor={`${kind}-rubro`} className="text-sm font-semibold">Rubro{quote ? " de interés *" : " (opcional)"}</label>
        <select id={`${kind}-rubro`} name="rubro" required={quote} aria-invalid={!!fieldErr.rubro} className={`${field} ${fieldErr.rubro ? "shake !border-red-700" : ""}`} defaultValue="">
          <option value="">{quote ? "Elegí un rubro" : "Sin especificar"}</option>
          {(opciones ?? rubros.map((r) => r.nombre)).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        {fieldErr.rubro && <p className="mt-1 text-sm font-semibold text-red-700">{fieldErr.rubro}</p>}
      </div>
      <div>
        <label htmlFor={`${kind}-msg`} className="text-sm font-semibold">{quote ? "Listado o descripción del pedido *" : "Mensaje *"}</label>
        <textarea id={`${kind}-msg`} name={quote ? "pedido" : "mensaje"} required rows={5} aria-invalid={!!(fieldErr.pedido || fieldErr.mensaje)} className={`${field} h-auto py-3 ${fieldErr.pedido || fieldErr.mensaje ? "shake !border-red-700" : ""}`} />
        {(fieldErr.pedido || fieldErr.mensaje) && <p className="mt-1 text-sm font-semibold text-red-700">{fieldErr.pedido ?? fieldErr.mensaje}</p>}
      </div>
      {state === "error" && <p role="alert" className="font-semibold text-red-700">{err}</p>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="submit" disabled={state === "sending"} className="btn btn-dark disabled:opacity-70">{state === "sending" ? (<><span className="spinner" aria-hidden="true" />Enviando…</>) : quote ? "Pedir cotización" : "Enviar consulta"}</button>
        <span className="text-sm text-muted">o</span>
        <WhatsAppButton origen={`form-${kind}`} mensaje={quote ? "Hola, quiero pedir una cotización mayorista. Rubro: __ · Pedido: __ · Entrega en: __" : undefined} className="btn btn-line text-brand-dark">Escribinos por WhatsApp</WhatsAppButton>
      </div>
    </form>
  );
}
