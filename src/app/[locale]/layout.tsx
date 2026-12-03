import type {Metadata, Viewport} from 'next';
import {hasLocale} from 'next-intl';
import IntlProvider from '@/components/IntlProvider';
import {getMessages, getTranslations} from '@/i18n/server';
import {notFound} from 'next/navigation';
import {routing} from '@/i18n/routing';
import {SITE} from '@/config/site';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/inconsolata';
import '../globals.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({locale}));
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fbfaf8'
};

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Meta'});
  return {
    metadataBase: new URL(SITE.url),
    applicationName: SITE.name,
    title: t('title'),
    description: t('description'),
    robots: {index: true, follow: true, 'max-image-preview': 'large'}
  };
}

export default async function LocaleLayout({children, params}: {children: React.ReactNode; params: Promise<{locale: string}>}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const messages = await getMessages(locale);
  return (
    <html lang={locale}>
      <body>
        <IntlProvider locale={locale} messages={messages}>{children}</IntlProvider>
      </body>
    </html>
  );
}
