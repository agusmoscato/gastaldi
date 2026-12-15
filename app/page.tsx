import { Hero, Franja, RubroGrid, LaserBlock, WhyGastaldi, Marcas, Galeria, Opiniones, Ubicacion, FinalCta } from "@/components/Sections";
import { pageMeta, PAGES } from "@/lib/seo";

export const metadata = pageMeta(PAGES.inicio);

export default function Home() {
  return (<><Hero /><Franja /><RubroGrid /><LaserBlock /><WhyGastaldi /><Marcas /><Galeria /><Opiniones /><Ubicacion /><FinalCta /></>);
}
