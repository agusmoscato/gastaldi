"use client";
/** Estado compartido de la lista (botones del header, flotante, tarjetas y cajón) sin Provider: un store externo chico. */
import { useSyncExternalStore } from "react";
import { cargar, guardar, cantidad, limpiar, MAX, VACIO, type Datos, type Estado, type Item } from "./lista";

type Ui = { abierto: boolean; aviso: string; n: number };
const VACIA: Estado = { items: [], datos: VACIO };
let st: Estado | null = null;
let ui: Ui = { abierto: false, aviso: "", n: 0 };
let opener: HTMLElement | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const get = () => (st ??= typeof window === "undefined" ? VACIA : cargar());
function subscribe(f: () => void) {
  subs.add(f);
  // otra pestaña cambió la lista
  const on = (e: StorageEvent) => { if (e.key === "gastaldi-lista") { st = cargar(); emit(); } };
  if (subs.size === 1) window.addEventListener("storage", on);
  return () => { subs.delete(f); if (!subs.size) window.removeEventListener("storage", on); };
}
function set(fn: (e: Estado) => Estado) { st = fn(get()); guardar(st); emit(); }

export const useLista = () => useSyncExternalStore(subscribe, get, () => VACIA);
export const useListaUi = () => useSyncExternalStore(subscribe, () => ui, () => ui);
export const contar = (e: Estado) => e.items.length;

/** Mensaje para lectores de pantalla (región aria-live del botón flotante). */
export function avisar(aviso: string) { ui = { ...ui, aviso, n: ui.n + 1 }; emit(); }
export function abrir(desde?: HTMLElement | null) { opener = desde ?? (document.activeElement as HTMLElement | null); ui = { ...ui, abierto: true }; emit(); }
export function cerrar() { ui = { ...ui, abierto: false }; emit(); const o = opener; opener = null; if (o?.isConnected) o.focus(); else document.getElementById("lista-btn")?.focus(); }

export const lista = {
  /** Mismo producto y misma medida: suma la cantidad. Devuelve cuántos productos quedan en la lista, o 0 si no se pudo (lista llena). */
  agregar(x: Omit<Item, "id"> & { base: string }): number {
    const medida = limpiar(x.medida, MAX.medida), otro = limpiar(x.otro), producto = limpiar(x.producto);
    if (!producto && !otro) return 0;
    const e = get(), igual = e.items.find((i) => !otro && i.producto === producto && i.rubro === x.rubro && (i.medida ?? "") === medida);
    if (!igual && e.items.length >= MAX.items) return 0;
    set((e) => ({ ...e, items: igual
      ? e.items.map((i) => (i === igual ? { ...i, cant: cantidad(i.cant + x.cant) } : i))
      : [...e.items, { id: `${x.base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, rubro: x.rubro, ...(producto ? { producto } : { otro }), cant: cantidad(x.cant), ...(medida ? { medida } : {}), ...(x.thumb ? { thumb: x.thumb } : {}) }] }));
    return get().items.length;
  },
  cant: (id: string, n: number) => set((e) => ({ ...e, items: e.items.map((i) => (i.id === id ? { ...i, cant: cantidad(n) } : i)) })),
  medida: (id: string, v: string) => set((e) => ({ ...e, items: e.items.map((i) => (i.id === id ? { ...i, medida: v.slice(0, MAX.medida) } : i)) })),
  quitar: (id: string) => set((e) => ({ ...e, items: e.items.filter((i) => i.id !== id) })),
  datos: (d: Partial<Datos>) => set((e) => ({ ...e, datos: { ...e.datos, ...d } })),
  vaciar: () => set(() => ({ items: [], datos: { ...VACIO } })),
};
