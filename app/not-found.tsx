import type { Metadata } from "next";
import Link from "next/link";
import { RubroFinder } from "@/components/RubroFinder";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export const metadata: Metadata = { title: "Página no encontrada", robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <>
      <section className="on-dark hatch bg-carbon text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-24">
          <p className="display text-7xl text-arena md:text-[8rem]" aria-hidden="true">404</p>
          <h1 className="display text-[2.3rem] min-[400px]:text-5xl md:text-7xl">Esta página no existe</h1>
          <p className="mt-4 max-w-xl text-lg text-white/75">Puede que el link haya cambiado. Buscá el rubro que necesitás o escribinos y te ayudamos.</p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
        <h2 className="display mb-5 text-4xl">Buscá un rubro</h2>
        <RubroFinder />
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <WhatsAppButton origen="404" />
          <Link href="/" className="btn btn-line">Volver al inicio</Link>
        </div>
      </section>
    </>
  );
}
