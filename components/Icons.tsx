export function WaIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.45 15.04L2 22l5.1-1.55A9.95 9.95 0 1 0 12.04 2Zm0 18.2a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.03.92.93-2.95-.2-.31A8.2 8.2 0 1 1 12.04 20.2Zm4.5-6.1c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.12-.17.25-.64.8-.78.97-.14.16-.29.18-.53.06a6.7 6.7 0 0 1-3.3-2.88c-.25-.43.25-.4.72-1.33.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.25-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.1 3.65 1.52.66 2.12.72 2.88.6.46-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.14-1.17-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}
export function PinIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
}
export function ArrowIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className={className} aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
}
export function InstagramIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>;
}
export function FacebookIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true"><path d="M13.5 21v-7.5H16l.5-3h-3V8.6c0-.9.3-1.5 1.600-1.500H16.700V4.400C16.400 4.400 15.500 4.300 14.500 4.300c-2.200 0-3.600 1.300-3.600 3.700v2.500H8.500v3h2.400V21h2.600Z" /></svg>;
}

const L = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
export function BoxIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="m3 8 9 5 9-5M12 13v8" /></svg>; }
export function AdviceIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z" /><path d="M8 9.5h8M8 12.5h5" /></svg>; }
export function TruckIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><path d="M2 6h11v10H2zM13 10h4l4 3v3h-8" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg>; }
export function VolumeIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" /><path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5" /></svg>; }
export function GridIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" /><rect x="13.5" y="3.5" width="7" height="7" /><rect x="3.5" y="13.5" width="7" height="7" /><rect x="13.5" y="13.5" width="7" height="7" /></svg>; }
export function WarehouseIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><path d="M3 10 12 4l9 6v10H3V10Z" /><path d="M8 20v-6h8v6M8 17h8" /></svg>; }
export function ChatIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><path d="M20 12a8 8 0 0 1-11.7 7.1L4 20l.9-4.1A8 8 0 1 1 20 12Z" /><path d="M9 11h6M9 14h4" /></svg>; }
export function CalendarIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="1" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>; }

/** Íconos que el panel deja elegir (franja de datos y «Por qué Gastaldi»). Un nombre desconocido muestra la caja. */
const BY_NAME = { grid: GridIcon, warehouse: WarehouseIcon, chat: ChatIcon, pin: PinIcon, calendar: CalendarIcon, box: BoxIcon, advice: AdviceIcon, truck: TruckIcon, volume: VolumeIcon } as const;
export function IconByName({ name, className }: { name: string; className?: string }) {
  const I = BY_NAME[name as keyof typeof BY_NAME] ?? BoxIcon;
  return <I className={className} />;
}
export function ListIcon({ className }: { className?: string }) { return <svg viewBox="0 0 24 24" {...L} className={className} aria-hidden="true"><path d="M9 4h6v3H9zM9 5.5H6v15h12v-15h-3" /><path d="M9 11h6M9 14.5h6M9 18h3" /></svg>; }
