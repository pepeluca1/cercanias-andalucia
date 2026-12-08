import type {Metadata} from 'next';
import {Suspense} from 'react';
import {Clapperboard, ExternalLink, Map as MapIcon, Star} from 'lucide-react';
import {getTranslations} from '@/i18n/server';
import {routing} from '@/i18n/routing';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CityPicker from '@/components/CityPicker';
import {SITE} from '@/config/site';
import {CINEMA_CITIES, findCinemaCity} from '@/lib/cinema-config';
import {POSTER_BASE, getNowPlaying, getUpcoming, tmdbConfigured, type Film} from '@/lib/tmdb';

type Props = {params: Promise<{locale: string}>; searchParams: Promise<{ciudad?: string}>};
const OG_LOCALE: Record<string, string> = {es: 'es_ES', en: 'en_GB'};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Cinema'});
  const url = `${SITE.url}/${locale}/cartelera`;
  return {
    title: t('title'),
    description: t('description'),
    alternates: {canonical: url, languages: {...Object.fromEntries(routing.locales.map((l) => [l, `${SITE.url}/${l}/cartelera`])), 'x-default': `${SITE.url}/${routing.defaultLocale}/cartelera`}},
    openGraph: {title: t('title'), description: t('description'), url, siteName: SITE.name, locale: OG_LOCALE[locale] ?? 'es_ES', type: 'website'}
  };
}

function FilmGrid({films, locale, label}: {films: Film[]; locale: string; label: string}) {
  const fmt = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label={label}>
      {films.map((f) => (
        <li key={f.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${POSTER_BASE}${f.poster}`} alt="" width={342} height={513} loading="lazy" className="aspect-[2/3] w-full bg-paper object-cover" />
          <div className="flex flex-1 flex-col gap-1 p-3">
            <h3 className="font-display text-sm font-bold leading-snug">{f.title}</h3>
            <p className="flex items-center gap-2 text-xs text-muted">
              {f.release && <span>{fmt.format(new Date(f.release))}</span>}
              {f.rating && (
                <span className="inline-flex items-center gap-0.5">
                  <Star size={12} aria-hidden className="fill-current" /> {f.rating}
                </span>
              )}
            </p>
            {f.overview && <p className="line-clamp-3 text-xs text-muted">{f.overview}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function Page({params, searchParams}: Props) {
  const {locale} = await params;
  const {ciudad} = await searchParams;
  const t = await getTranslations({locale, namespace: 'Cinema'});
  const city = findCinemaCity(ciudad);
  const [now, soon] = await Promise.all([getNowPlaying(locale), getUpcoming(locale)]);
  const nowIds = new Set((now ?? []).map((f) => f.id));
  const upcoming = (soon ?? []).filter((f) => !nowIds.has(f.id));

  return (
    <div className="min-h-screen">
      <SiteHeader locale={locale} active="cartelera" />
      <main id="contenido" className="mx-auto max-w-5xl px-5 py-10">
        <header>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-brand">{t('eyebrow')}</p>
          <h1 className="mt-3 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('h1')}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">{t('lead')}</p>
          <div className="mt-6">
            <Suspense fallback={null}>
              <CityPicker cities={CINEMA_CITIES.map((c) => ({id: c.id, name: c.name}))} current={city.id} label={t('cityLabel')} />
            </Suspense>
          </div>
        </header>

        <section aria-labelledby="peliculas" className="mt-10">
          <h2 id="peliculas" className="font-display text-2xl font-bold">{t('nowTitle')}</h2>
          <p className="mt-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">{t('scheduleNote', {city: city.name})}</p>
          {now && now.length > 0 ? (
            <div className="mt-5"><FilmGrid films={now} locale={locale} label={t('nowTitle')} /></div>
          ) : (
            <p className="mt-5 text-muted">{tmdbConfigured() ? t('filmsError') : t('filmsNotConfigured')}</p>
          )}
        </section>

        <section aria-labelledby="cines" className="mt-12">
          <h2 id="cines" className="font-display text-2xl font-bold">{t('cinemasTitle', {city: city.name})}</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {city.cinemas.map((c) => (
              <li key={c.id} className="rounded-2xl border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display font-bold leading-snug">{c.name}</h3>
                  {c.vose && <span className="shrink-0 rounded-md bg-junta/10 px-2 py-0.5 text-xs font-semibold text-junta">{t('vose')}</span>}
                </div>
                <p className="mt-1 text-sm text-muted">{c.address} · {c.municipality}</p>
                <p className="mt-0.5 text-xs text-muted">{c.chain}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
                  {c.url && (
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 hover:bg-paper">
                      <ExternalLink size={14} aria-hidden /> {t('showtimes')}
                    </a>
                  )}
                  <a
                    href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${c.name}, ${c.municipality}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 hover:bg-paper"
                  >
                    <MapIcon size={14} aria-hidden /> {t('map')}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {upcoming.length > 0 && (
          <section aria-labelledby="proximos" className="mt-12">
            <h2 id="proximos" className="font-display text-2xl font-bold">{t('soonTitle')}</h2>
            <div className="mt-5"><FilmGrid films={upcoming} locale={locale} label={t('soonTitle')} /></div>
          </section>
        )}

        <p className="mt-12 flex items-center gap-2 text-xs text-muted">
          <Clapperboard size={14} aria-hidden /> {t('tmdb')}
        </p>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
