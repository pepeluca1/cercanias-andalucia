'use client';

import {useEffect, useRef, useState} from 'react';
import {Menu, X} from 'lucide-react';

export type MenuItem = {id: string; href: string; label: string};

/** Menú de hamburguesa para móvil: despliega las secciones bajo la cabecera. */
export default function MobileMenu({items, active, label, closeLabel}: {items: MenuItem[]; active: string; label: string; closeLabel: string}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="menu-movil"
        aria-label={open ? closeLabel : label}
        className="inline-flex items-center rounded-xl border border-border bg-surface p-2.5 shadow-sm hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-junta/40"
      >
        {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
      </button>
      {open && (
        <nav id="menu-movil" aria-label={label} className="absolute left-0 right-0 top-full z-50 border-b border-border bg-paper px-3 pb-3 pt-2 shadow-lg">
          <ul className="grid gap-1">
            {items.map((x) => (
              <li key={x.id}>
                <a
                  href={x.href}
                  aria-current={active === x.id ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-xl px-4 py-3 text-base font-semibold ${active === x.id ? 'bg-junta/10 text-junta' : 'text-ink hover:bg-surface'}`}
                >
                  {active === x.id && <span className="h-1.5 w-1.5 rounded-full bg-transport" aria-hidden="true" />}
                  {x.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
