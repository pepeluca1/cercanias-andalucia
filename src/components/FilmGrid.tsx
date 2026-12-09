'use client';

import {useEffect, useId, useRef, useState} from 'react';
import {Star, X} from 'lucide-react';

export interface FilmItem {
  id: number;
  title: string;
  overview: string;
  poster: string | null;
  release: string | null;
  rating: number | null;
}

interface Props {
  films: FilmItem[];
  locale: string;
  label: string;
  posterBase: string;
  closeLabel: string;
  noSynopsis: string;
  synopsisLabel: string;
}

/** Cuadrícula de películas; al pulsar una se abre una ficha emergente con la sinopsis completa. */
export default function FilmGrid({films, locale, label, posterBase, closeLabel, noSynopsis, synopsisLabel}: Props) {
  const fmt = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
  const fmtShort = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
  const [open, setOpen] = useState<FilmItem | null>(null);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const close = () => {
    setOpen(null);
    opener.current?.focus();
  };

  return (
    <>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label={label}>
        {films.map((f) => (
          <li key={f.id} className="overflow-hidden rounded-2xl border border-border bg-surface transition-shadow hover:shadow-md">
            <button
              type="button"
              onClick={(e) => {
                opener.current = e.currentTarget;
                setOpen(f);
              }}
              aria-haspopup="dialog"
              className="flex h-full w-full flex-col text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${posterBase}${f.poster}`} alt="" width={342} height={513} loading="lazy" className="aspect-[2/3] w-full bg-paper object-cover" />
              <span className="flex flex-1 flex-col gap-1 p-3">
                <span className="font-display text-sm font-bold leading-snug">{f.title}</span>
                <span className="flex items-center gap-2 text-xs text-muted">
                  {f.release && <span>{fmtShort.format(new Date(f.release))}</span>}
                  {f.rating && (
                    <span className="inline-flex items-center gap-0.5">
                      <Star size={12} aria-hidden className="fill-current" /> {f.rating}
                    </span>
                  )}
                </span>
                {f.overview && <span className="line-clamp-3 text-xs text-muted">{f.overview}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dialog.current && close()}
        aria-labelledby={titleId}
        className="m-auto w-[min(42rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-border bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/60"
      >
        {open && (
          <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:gap-6 sm:p-6">
            <button type="button" onClick={close} aria-label={closeLabel} className="absolute right-3 top-3 rounded-full bg-surface/90 p-1.5 text-muted shadow hover:bg-paper">
              <X size={18} aria-hidden />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${posterBase}${open.poster}`} alt="" width={342} height={513} className="mx-auto aspect-[2/3] w-40 shrink-0 self-start rounded-xl bg-paper object-cover sm:w-52" />
            <div className="min-w-0 pr-6">
              <h3 id={titleId} className="font-display text-xl font-bold leading-snug sm:text-2xl">{open.title}</h3>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                {open.release && <span>{fmt.format(new Date(open.release))}</span>}
                {open.rating && (
                  <span className="inline-flex items-center gap-1">
                    <Star size={14} aria-hidden className="fill-current" /> {open.rating}/10
                  </span>
                )}
              </p>
              <h4 className="mt-4 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-brand">{synopsisLabel}</h4>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{open.overview || noSynopsis}</p>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
