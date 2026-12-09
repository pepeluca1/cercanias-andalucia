import type {Metadata} from 'next';
import Link from 'next/link';
import {Suspense} from 'react';
import {CalendarDays, ExternalLink, MapPin, Ticket} from 'lucide-react';
import {getTranslations} from '@/i18n/server';
import {routing} from '@/i18n/routing';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CityPicker from '@/components/CityPicker';
import {SITE} from '@/config/site';
import {EVENT_CATEGORIES, EVENT_CITIES, findEventCity, type EventCategory} from '@/lib/events-config';
import {getAgenda} from '@/lib/agenda';
import {todayMadrid} from '@/lib/agenda-utils';
import type {EventItem} from '@/lib/ticketmaster';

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

type Labels = {tickets: string; moreInfo: string; free: string; until: (date: string) => string; from: (price: string) => string; src: (s: EventItem['source']) => string};

function EventList({events, locale, tCat, labels}: {events: EventItem[]; locale: string; tCat: (k: EventCategory) => string; labels: Labels}) {
  const day = new Intl.DateTimeFormat(locale, {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'});
  const money = (p: NonNullable<EventItem['price']>) => new Intl.NumberFormat(locale, {style: 'currency', currency: p.currency, maximumFractionDigits: 0}).format(p.min);
  const today = todayMadrid();
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((e) => {
        // Un evento de varios días que ya ha empezado se muestra como «Hasta el …»
        const ongoing = !!e.endDate && e.date <= today;
        const when = ongoing ? labels.until(day.format(new Date(e.endDate!))) : day.format(new Date(e.date));
        return (
          <li key={e.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface">
            {e.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={e.image} alt="" loading="lazy" width={640} height={360} className="aspect-video w-full bg-paper object-cover" />
            ) : (
              <div className="flex aspect-[16/5] w-full items-center justify-center bg-paper text-junta"><CalendarDays size={28} aria-hidden /></div>
            )}
            <div className="flex flex-1 flex-col gap-1.5 p-4">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold uppercase tracking-wide text-junta">
                <span>{when}{e.time && <span className="normal-case">{` · ${e.time}`}</span>}</span>
                <span className="rounded bg-junta/10 px-1.5 py-0.5 normal-case tracking-normal">{tCat(e.category)}</span>
                {e.free && <span className="rounded bg-brand/10 px-1.5 py-0.5 normal-case tracking-normal text-brand">{labels.free}</span>}
              </p>
              <h3 className="font-display font-bold leading-snug">{e.name}</h3>
              {(e.venue || e.city) && (
                <p className="flex items-start gap-1.5 text-sm text-muted"><MapPin size={14} aria-hidden className="mt-0.5 shrink-0" />{[e.venue, e.city].filter(Boolean).join(', ')}</p>
              )}
              {e.description && <p className="line-clamp-3 text-xs text-muted">{e.description}</p>}
              <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                <span className="min-w-0 text-sm text-muted">
                  {e.price ? labels.from(money(e.price)) : e.priceText}
                  <span className="mt-0.5 block text-[11px]">{labels.src(e.source)}</span>
                </span>
                {e.url && (
                  <a href={e.url} target="_blank" rel={`noopener noreferrer${e.source === 'ticketmaster' ? ' sponsored' : ''}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-junta px-3 py-1.5 text-sm font-semibold text-white">
                    {e.source === 'ticketmaster' || e.price ? <Ticket size={14} aria-hidden /> : <ExternalLink size={14} aria-hidden />} {e.source === 'ticketmaster' || e.price ? labels.tickets : labels.moreInfo}
                  </a>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default async function Page({params, searchParams}: Props) {
  const {locale} = await params;
  const {ciudad, categoria} = await searchParams;
  const t = await getTranslations({locale, namespace: 'Events'});
  const city = findEventCity(ciudad);
  const cat = EVENT_CATEGORIES.find((c) => c === categoria) ?? null;
  const agenda = await getAgenda(city);
  const events = cat ? agenda.events.filter((e) => e.category === cat) : agenda.events;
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
          {events.length > 0 ? (
            <div className="mt-5"><EventList
              events={events}
              locale={locale}
              tCat={tCat}
              labels={{tickets: t('tickets'), moreInfo: t('moreInfo'), free: t('free'), until: (date) => t('until', {date}), from: (price) => t('from', {price}), src: (k) => t(`src.${k}`)}}
            /></div>
          ) : (
            <p className="mt-5 text-muted">{agenda.events.length === 0 ? t('notConfigured') : t('none')}</p>
          )}
        </section>

        <p className="mt-12 text-xs text-muted">{t('sources')}</p>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
