import type {Metadata} from 'next';
import Link from 'next/link';
import {Suspense} from 'react';
import {CalendarDays, MapPin, Ticket} from 'lucide-react';
import {getTranslations} from '@/i18n/server';
import {routing} from '@/i18n/routing';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CityPicker from '@/components/CityPicker';
import {SITE} from '@/config/site';
import {EVENT_CATEGORIES, EVENT_CITIES, findEventCity, type EventCategory} from '@/lib/events-config';
import {getEvents, ticketmasterConfigured, type EventItem} from '@/lib/ticketmaster';

type Props = {params: Promise<{locale: string}>; searchParams: Promise<{ciudad?: string; categoria?: string}>};
const OG_LOCALE: Record<string, string> = {es: 'es_ES', en: 'en_GB'};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Events'});
  const url = `${SITE.url}/${locale}/eventos`;
  return {
    title: t('title'),
    description: t('description'),
    alternates: {canonical: url, languages: {...Object.fromEntries(routing.locales.map((l) => [l, `${SITE.url}/${l}/eventos`])), 'x-default': `${SITE.url}/${routing.defaultLocale}/eventos`}},
    openGraph: {title: t('title'), description: t('description'), url, siteName: SITE.name, locale: OG_LOCALE[locale] ?? 'es_ES', type: 'website'}
  };
}

function EventList({events, locale, tCat, tickets}: {events: EventItem[]; locale: string; tCat: (k: EventCategory) => string; tickets: string}) {
  const day = new Intl.DateTimeFormat(locale, {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'});
  const money = (p: NonNullable<EventItem['price']>) => new Intl.NumberFormat(locale, {style: 'currency', currency: p.currency, maximumFractionDigits: 0}).format(p.min);
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((e) => (
        <li key={e.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface">
          {e.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={e.image} alt="" loading="lazy" width={640} height={360} className="aspect-video w-full bg-paper object-cover" />
          ) : (
            <div className="flex aspect-video w-full items-center justify-center bg-paper text-junta"><CalendarDays size={32} aria-hidden /></div>
          )}
          <div className="flex flex-1 flex-col gap-1.5 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-junta">
              <span>{day.format(new Date(e.date))}{e.time ? ` · ${e.time}` : ''}</span>
              <span className="rounded bg-junta/10 px-1.5 py-0.5 normal-case tracking-normal">{tCat(e.category)}</span>
            </p>
            <h3 className="font-display font-bold leading-snug">{e.name}</h3>
            {(e.venue || e.city) && (
              <p className="flex items-start gap-1.5 text-sm text-muted"><MapPin size={14} aria-hidden className="mt-0.5 shrink-0" />{[e.venue, e.city].filter(Boolean).join(', ')}</p>
            )}
            <div className="mt-auto flex items-center justify-between gap-2 pt-3">
              {e.price ? <span className="text-sm text-muted">{money(e.price)}</span> : <span />}
              <a href={e.url} target="_blank" rel="noopener noreferrer sponsored" className="inline-flex items-center gap-1.5 rounded-lg bg-junta px-3 py-1.5 text-sm font-semibold text-white">
                <Ticket size={14} aria-hidden /> {tickets}
              </a>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function Page({params, searchParams}: Props) {
  const {locale} = await params;
  const {ciudad, categoria} = await searchParams;
  const t = await getTranslations({locale, namespace: 'Events'});
  const city = findEventCity(ciudad);
  const cat = EVENT_CATEGORIES.find((c) => c === categoria) ?? null;
  const all = await getEvents(city);
  const events = all && cat ? all.filter((e) => e.category === cat) : all;
  const tCat = (k: EventCategory) => t(`cat.${k}`);
  const pill = (active: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-semibold transition ${active ? 'bg-ink text-white' : 'border border-border bg-surface hover:bg-paper'}`;

  return (
    <div className="min-h-screen">
      <SiteHeader locale={locale} active="eventos" />
      <main id="contenido" className="mx-auto max-w-5xl px-5 py-10">
        <header>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-brand">{t('eyebrow')}</p>
          <h1 className="mt-3 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('h1')}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">{t('lead')}</p>
          <div className="mt-6">
            <Suspense fallback={null}>
              <CityPicker cities={EVENT_CITIES.map((c) => ({id: c.id, name: c.name}))} current={city.id} label={t('cityLabel')} storageKey="muevete:ciudadEventos" keep={cat ? {categoria: cat} : undefined} />
            </Suspense>
          </div>
          <nav aria-label={t('categoryLabel')} className="mt-4 flex flex-wrap gap-2">
            <Link href={`?ciudad=${city.id}`} scroll={false} aria-current={!cat ? 'page' : undefined} className={pill(!cat)}>{t('cat.all')}</Link>
            {EVENT_CATEGORIES.map((c) => (
              <Link key={c} href={`?ciudad=${city.id}&categoria=${c}`} scroll={false} aria-current={cat === c ? 'page' : undefined} className={pill(cat === c)}>{tCat(c)}</Link>
            ))}
          </nav>
        </header>

        <section aria-labelledby="agenda" className="mt-10">
          <h2 id="agenda" className="font-display text-2xl font-bold">{t('listTitle', {city: city.name})}</h2>
          {events && events.length > 0 ? (
            <div className="mt-5"><EventList events={events} locale={locale} tCat={tCat} tickets={t('tickets')} /></div>
          ) : (
            <p className="mt-5 text-muted">{!ticketmasterConfigured() ? t('notConfigured') : events === null ? t('error') : t('none')}</p>
          )}
        </section>

        <p className="mt-12 text-xs text-muted">{t('source')}</p>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
