'use client';

import {useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Bus, CalendarDays, ChevronDown, Clapperboard, Menu, ShieldCheck, X} from 'lucide-react';

type Item = {href: string; label: string; external?: boolean};
type Group = {id: string; label: string; icon: typeof Bus; items: Item[]; note?: string};

const GROUPS: Group[] = [
  {
    id: 'transporte',
    label: 'Transporte',
    icon: Bus,
    items: [
      {href: '/admin/zonas', label: 'Áreas y modos'},
      {href: '/admin/feeds', label: 'Fuentes de datos'},
      {href: '/admin/tiempo-real', label: 'Tiempo real'},
      {href: '/admin/taxis', label: 'Paradas de taxi'},
      {href: '/admin/ajustes', label: 'Ajustes del mapa'}
    ]
  },
  {id: 'eventos', label: 'Eventos', icon: CalendarDays, items: [{href: '/admin/eventos', label: 'Eventos propios'}]},
  {id: 'cartelera', label: 'Cartelera', icon: Clapperboard, items: [{href: '/cartelera', label: 'Ver cartelera pública', external: true}], note: 'Se alimenta de TMDB; aún no tiene ajustes propios.'},
  {
    id: 'sistema',
    label: 'Sistema',
    icon: ShieldCheck,
    items: [
      {href: '/admin/historial', label: 'Historial'},
      {href: '/admin/seguridad', label: 'Seguridad'}
    ]
  }
];

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export default function AdminNav() {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  return (
    <div className="md:w-56 md:shrink-0">
      <button
        type="button"
        onClick={() => setMenu((v) => !v)}
        aria-expanded={menu}
        aria-controls="admin-menu"
        className="mb-3 inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold md:hidden"
      >
        {menu ? <X size={16} aria-hidden /> : <Menu size={16} aria-hidden />} Menú
      </button>
      <nav id="admin-menu" aria-label="Secciones" className={`${menu ? 'block' : 'hidden'} space-y-3 md:sticky md:top-6 md:block`}>
        {GROUPS.map((g) => {
          const Icon = g.icon;
          const open = !closed[g.id];
          const hasActive = g.items.some((i) => !i.external && isActive(path, i.href));
          return (
            <div key={g.id}>
              <button
                type="button"
                onClick={() => setClosed((c) => ({...c, [g.id]: open}))}
                aria-expanded={open}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-bold uppercase tracking-wider hover:bg-border/40 ${hasActive ? 'text-junta' : 'text-muted'}`}
              >
                <Icon size={15} aria-hidden />
                <span className="flex-1">{g.label}</span>
                <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? '' : '-rotate-90'}`} />
              </button>
              {open && (
                <ul className="mt-0.5 ml-3 space-y-0.5 border-l border-border pl-2">
                  {g.items.map((i) => {
                    const active = !i.external && isActive(path, i.href);
                    return (
                      <li key={i.href}>
                        <Link
                          href={i.href}
                          {...(i.external ? {target: '_blank', rel: 'noopener noreferrer'} : {})}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setMenu(false)}
                          className={`block rounded-lg px-2.5 py-1.5 text-sm font-semibold ${active ? 'bg-junta text-white' : 'hover:bg-border/50'}`}
                        >
                          {i.label}{i.external ? ' ↗' : ''}
                        </Link>
                      </li>
                    );
                  })}
                  {g.note && <li className="px-2.5 py-1 text-xs text-muted">{g.note}</li>}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
