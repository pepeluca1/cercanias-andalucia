'use client';

import {useEffect} from 'react';
import Link from 'next/link';
import {useRouter, usePathname, useSearchParams} from 'next/navigation';


/** Botones de ciudad de la cartelera: la ciudad va en la URL (?ciudad=) y se recuerda la última elegida. */
export default function CityPicker({cities, current, label, storageKey = 'muevete:ciudadCartelera', keep}: {cities: {id: string; name: string}[]; current: string; label: string; storageKey?: string; keep?: Record<string, string>}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  // Primera visita sin ?ciudad=: se abre la última ciudad usada
  useEffect(() => {
    if (params.get('ciudad')) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved && saved !== current && cities.some((c) => c.id === saved)) router.replace(`${pathname}?ciudad=${saved}`);
    } catch {
      /* sin almacenamiento: no se recuerda */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <nav aria-label={label} className="flex flex-wrap gap-3">
      {cities.map((c) => {
        const active = c.id === current;
        return (
          <Link
            key={c.id}
            href={`${pathname}?${new URLSearchParams({...keep, ciudad: c.id}).toString()}`}
            scroll={false}
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              try {
                localStorage.setItem(storageKey, c.id);
              } catch {
                /* ignorar */
              }
            }}
            className={`rounded-lg px-5 py-2.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-junta/40 ${
              active ? 'bg-junta text-white shadow-sm' : 'border border-border bg-surface text-ink hover:bg-paper'
            }`}
          >
            {c.name}
          </Link>
        );
      })}
    </nav>
  );
}
