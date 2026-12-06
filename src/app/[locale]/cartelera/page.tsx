import type {Metadata} from 'next';
import {Clapperboard} from 'lucide-react';
import {getTranslations} from '@/i18n/server';
import {routing} from '@/i18n/routing';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import {SITE} from '@/config/site';

type Props = {params: Promise<{locale: string}>};
const OG_LOCALE: Record<string, string> = {es: 'es_ES', en: 'en_GB'};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Cinema'});
  const url = `${SITE.url}/${locale}/cartelera`;
  return {
    title: t('title'),
    description: t('description'),
    alternates: {canonical: url, languages: {...Object.fromEntries(routing.locales.map((l) => [l, `${SITE.url}/${l}/cartelera`])), 'x-default': `${SITE.url}/${routing.defaultLocale}/cartelera`}},
    openGraph: {title: t('title'), description: t('description'), url, siteName: SITE.name, locale: OG_LOCALE[locale] ?? 'es_ES', type: 'website'},
    // Sin contenido todavía: no se indexa hasta que haya datos
    robots: {index: false, follow: true}
  };
}

export default async function Page({params}: Props) {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Cinema'});
  return (
    <div className="min-h-screen">
      <SiteHeader locale={locale} active="cartelera" />
      <main id="contenido" className="mx-auto max-w-3xl px-5 py-10">
        <header>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-brand">{t('eyebrow')}</p>
          <h1 className="mt-3 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('h1')}</h1>
          <p className="mt-4 text-lg text-muted">{t('lead')}</p>
        </header>
        <section className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface px-6 py-14 text-center">
          <Clapperboard size={36} className="text-junta" aria-hidden />
          <h2 className="mt-4 font-display text-xl font-bold">{t('emptyTitle')}</h2>
          <p className="mt-2 max-w-md text-muted">{t('empty')}</p>
          <a href={`/${locale}/transporte`} className="mt-6 rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white">{t('back')}</a>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
