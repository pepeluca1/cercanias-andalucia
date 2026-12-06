import {getTranslations} from '@/i18n/server';
import {getPublicFeeds} from '@/lib/feeds';
import {MITRAMS_URL} from '@/lib/feeds-config';

export default async function SiteFooter({locale}: {locale: string}) {
  const t = await getTranslations({locale, namespace: 'Footer'});
  const feeds = await getPublicFeeds();
  const date = new Intl.DateTimeFormat(locale, {timeZone: 'Europe/Madrid', dateStyle: 'medium'});
  return (
    <footer className="mt-12 border-t border-border bg-surface">
      <div className="mx-auto max-w-3xl px-5 py-8 text-sm text-muted">
        <p>{t('note')}</p>
        {feeds.length > 0 && (
          <ul className="mt-3 grid gap-0.5" aria-label={t('updates')}>
            {feeds.map((f) => (
              <li key={f.credit}>
                {f.credit}
                {f.updatedAt && <span> · {t('updated', {date: date.format(new Date(f.updatedAt))})}</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3">
          {t('processed')}{' '}
          <a href={MITRAMS_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline">
            Powered by MITRAMS
          </a>
        </p>
        <p className="mt-3">{t('copyright', {year: new Date().getFullYear()})}</p>
      </div>
    </footer>
  );
}
