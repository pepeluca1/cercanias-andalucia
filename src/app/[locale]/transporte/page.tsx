import type {Metadata} from 'next';
import {getTranslations} from '@/i18n/server';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import TransportApp from '@/components/transport/TransportApp';
import {SITE} from '@/config/site';
import {getMeta} from '@/lib/data';
import {getBusMeta} from '@/lib/consorcios';
import {getRegionsConfig} from '@/lib/regions';
import {getMapSettings} from '@/lib/settings';
import {getRtAreas} from '@/lib/rt-admin';

import {routing} from '@/i18n/routing';
import {localizeRegions} from '@/lib/regions-i18n';

const OG_LOCALE: Record<string, string> = {es: 'es_ES', en: 'en_GB'};
type Props = {params: Promise<{locale: string}>};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Meta'});
  const url = `${SITE.url}/${locale}/transporte`;
  return {
    title: t('title'),
    description: t('description'),
    alternates: {canonical: url, languages: {...Object.fromEntries(routing.locales.map((l) => [l, `${SITE.url}/${l}/transporte`])), 'x-default': `${SITE.url}/${routing.defaultLocale}/transporte`}},
    openGraph: {title: t('title'), description: t('description'), url, siteName: SITE.name, locale: OG_LOCALE[locale] ?? 'es_ES', alternateLocale: routing.locales.filter((l) => l !== locale).map((l) => OG_LOCALE[l]), type: 'website'},
    twitter: {card: 'summary_large_image', title: t('title'), description: t('description')}
  };
}

const fmtDate = (iso: string) => iso.split('-').reverse().join('/');

export default async function TransportePage({params}: Props) {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Page'});
  const nav = await getTranslations({locale, namespace: 'Nav'});
  const meta = await getTranslations({locale, namespace: 'Meta'});
  const names = await getTranslations({locale, namespace: 'Names'});
  const regions = localizeRegions(await getRegionsConfig(), (k) => names.raw(k) as string | undefined, locale);
  const mapSettings = await getMapSettings();
  // Áreas con tiempo real de autobús urbano (Málaga: si no hay URL en el back-office, el CSV de datos abiertos)
  const rtAreas = [...new Set([...(await getRtAreas()), 'malaga'])];
  const feed = getMeta();
  const busFeed = getBusMeta();
  const url = `${SITE.url}/${locale}/transporte`;
  const faq = t.raw('faq') as {q: string; a: string}[];
  const chips = t.raw('chips') as string[];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {'@type': 'WebPage', '@id': `${url}#webpage`, url, name: meta('title'), description: meta('description'), inLanguage: locale},
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {'@type': 'ListItem', position: 1, name: nav('home'), item: `${SITE.url}/${locale}`},
          {'@type': 'ListItem', position: 2, name: nav('transport'), item: url}
        ]
      },
      {
        '@type': 'FAQPage',
        mainEntity: faq.map((f) => ({'@type': 'Question', name: f.q, acceptedAnswer: {'@type': 'Answer', text: f.a}}))
      }
    ]
  };

  return (
    <div className="min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(jsonLd)}} />
      <SiteHeader locale={locale} />
      <main id="contenido">
        <TransportApp regions={regions} mapSettings={mapSettings} rtAreas={rtAreas} />
        <div id="map-info" className="mx-auto max-w-3xl px-5 py-10">
          <header>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-brand">{t('eyebrow')}</p>
            <h1 className="mt-3 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('h1')}</h1>
            <p className="mt-4 text-lg text-muted">{t('lead')}</p>
          </header>
          <ul className="mt-6 flex flex-wrap gap-2">
            {chips.map((c) => (
              <li key={c} className="rounded-full border border-border bg-surface px-3 py-1.5 font-mono text-xs font-medium">
                {c}
              </li>
            ))}
          </ul>

          <div className="mt-10 space-y-10">
            <section>
              <h2 className="font-display text-2xl font-bold tracking-tight">{t('howTitle')}</h2>
              <p className="mt-3 text-muted">{t('how1')}</p>
              <p className="mt-3 text-muted">{t('how2')}</p>
            </section>
            <section>
              <h2 className="font-display text-2xl font-bold tracking-tight">{t('nucleosTitle')}</h2>
              <p className="mt-3 text-muted">{t('sevilla')}</p>
              <p className="mt-3 text-muted">{t('cadiz')}</p>
              <p className="mt-3 text-muted">{t('malaga')}</p>
              <p className="mt-3 text-muted">{t('bus')}</p>
              <p className="mt-3 text-muted">{t('metros')}</p>
            </section>
            <section>
              <h2 className="font-display text-2xl font-bold tracking-tight">{t('dataTitle')}</h2>
              <p className="mt-3 text-muted">{t('data1')}</p>
              <p className="mt-3 text-muted">{t('data2', {from: fmtDate(feed.from), to: fmtDate(feed.to), busFrom: fmtDate(busFeed.from), busTo: fmtDate(busFeed.to)})}</p>
            </section>
          </div>

          <section className="mt-10">
            <h2 className="font-display text-2xl font-bold tracking-tight">{t('faqTitle')}</h2>
            <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
              {faq.map((f) => (
                <details key={f.q} className="group px-5 py-4">
                  <summary className="cursor-pointer list-none font-medium marker:content-none">{f.q}</summary>
                  <p className="mt-2 text-sm text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
