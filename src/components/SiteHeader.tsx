import {getTranslations} from '@/i18n/server';
import {SITE} from '@/config/site';

export default async function SiteHeader({locale}: {locale: string}) {
  const t = await getTranslations({locale, namespace: 'Nav'});
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-paper pt-[env(safe-area-inset-top)]">
      <a
        href="#contenido"
        className="sr-only rounded-lg bg-junta px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        {t('skip')}
      </a>
      <div className="flex h-14 items-center justify-between gap-3 px-4 xl:px-5">
        <a href={`/${locale}/transporte`} className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-junta/40">
          <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="#00843D" />
            <rect x="16" y="14" width="32" height="30" rx="7" fill="#fff" />
            <rect x="21" y="19" width="22" height="11" rx="3" fill="#00843D" />
            <circle cx="24" cy="37" r="2.6" fill="#00843D" />
            <circle cx="40" cy="37" r="2.6" fill="#00843D" />
            <path d="M22 52l4-8M42 52l-4-8" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <span className="font-display text-[17px] font-semibold leading-none tracking-[-0.02em] max-[399px]:sr-only">
            Muévete por <span className="font-bold text-junta">Andalucía</span>
          </span>
        </a>
        <nav aria-label={t('primary')} className="flex items-center rounded-xl border border-border bg-surface p-1">
          <a
            aria-current="page"
            href={`/${locale}/transporte`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-junta/10 px-3 py-1.5 text-sm font-semibold text-junta"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-transport" aria-hidden="true" />
            {t('transport')}
          </a>
        </nav>
      </div>
      <span hidden>{SITE.name}</span>
    </header>
  );
}
