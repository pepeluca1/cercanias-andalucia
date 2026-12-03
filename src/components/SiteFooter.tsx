import {getTranslations} from '@/i18n/server';

export default async function SiteFooter({locale}: {locale: string}) {
  const t = await getTranslations({locale, namespace: 'Footer'});
  return (
    <footer className="mt-12 border-t border-border bg-surface">
      <div className="mx-auto max-w-3xl px-5 py-8 text-sm text-muted">
        <p>{t('note')}</p>
        <p className="mt-3">{t('copyright', {year: new Date().getFullYear()})}</p>
      </div>
    </footer>
  );
}
