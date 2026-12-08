import {getTranslations} from '@/i18n/server';
import {SITE} from '@/config/site';
import LanguageSwitcher from './LanguageSwitcher';
import MobileMenu from './MobileMenu';

export type Section = 'transporte' | 'cartelera' | 'eventos';

export default async function SiteHeader({locale, active = 'transporte'}: {locale: string; active?: Section}) {
  const t = await getTranslations({locale, namespace: 'Nav'});
  const sections = [
    {id: 'eventos', key: 'events'},
    {id: 'cartelera', key: 'cinema'},
    {id: 'transporte', key: 'transport'}
  ] as const;
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-paper pt-[env(safe-area-inset-top)]">
      <a
        href="#contenido"
        className="sr-only rounded-lg bg-junta px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        {t('skip')}
      </a>
      <div className="flex h-14 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 xl:px-5">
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
        <div className="flex items-center gap-1.5 sm:gap-2">
        <nav aria-label={t('primary')} className="hidden items-center rounded-xl md:flex border border-border bg-surface p-1">
          {sections.map((x) => (
            <a
              key={x.id}
              href={`/${locale}/${x.id}`}
              aria-current={active === x.id ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold sm:px-3 sm:text-sm ${active === x.id ? 'bg-junta/10 text-junta' : 'text-muted hover:text-ink'}`}
            >
              {active === x.id && <span className="h-1.5 w-1.5 rounded-full bg-transport" aria-hidden="true" />}
              {t(x.key)}
            </a>
          ))}
        </nav>
        <LanguageSwitcher locale={locale} />
        <MobileMenu items={sections.map((x) => ({id: x.id, href: `/${locale}/${x.id}`, label: t(x.key)}))} active={active} label={t('menu')} closeLabel={t('close')} />
        </div>
      </div>
      <span hidden>{SITE.name}</span>
    </header>
  );
}
