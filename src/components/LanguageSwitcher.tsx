'use client';

import {useEffect, useRef, useState} from 'react';
import {usePathname} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {Check, ChevronDown, Globe} from 'lucide-react';
import {routing} from '@/i18n/routing';

/** Selector de idioma: cambia el prefijo /<idioma> de la ruta actual (conserva la búsqueda y el ancla). */
export default function LanguageSwitcher({locale}: {locale: string}) {
  const t = useTranslations('Lang');
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const rest = pathname.replace(new RegExp(`^/(${routing.locales.join('|')})(?=/|$)`), '');
  const hrefFor = (loc: string) => `/${loc}${rest}`;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('label')}
        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-2.5 py-2 text-sm font-semibold shadow-sm hover:bg-paper sm:px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-junta/40"
      >
        <Globe size={16} aria-hidden />
        <span className="max-[399px]:sr-only">{locale.toUpperCase()}</span>
        <ChevronDown size={14} aria-hidden className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label={t('label')} className="absolute right-0 top-full z-50 mt-2 min-w-40 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg">
          {routing.locales.map((loc) => (
            <li key={loc} role="option" aria-selected={loc === locale}>
              <a
                href={hrefFor(loc)}
                hrefLang={loc}
                lang={loc}
                onClick={(e) => {
                  // Se recuerda la elección para la próxima visita y se conservan la búsqueda y el ancla
                  e.preventDefault();
                  document.cookie = `NEXT_LOCALE=${loc}; path=/; max-age=31536000; samesite=lax`;
                  window.location.assign(hrefFor(loc) + window.location.search + window.location.hash);
                }}
                className={`flex items-center gap-2 px-4 py-2 text-sm hover:bg-paper ${loc === locale ? 'font-semibold text-junta' : ''}`}
              >
                <span className="w-4">{loc === locale && <Check size={14} aria-hidden />}</span>
                {t(loc as 'es' | 'en')}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
