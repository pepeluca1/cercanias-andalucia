import {createTranslator, type AbstractIntlMessages} from 'next-intl';

// Traducciones en servidor sin el plugin de next-intl (evita el alias "next-intl/config",
// que falla en algunos entornos Windows + Turbopack). Los mensajes se importan directamente.
export async function getMessages(locale: string): Promise<AbstractIntlMessages> {
  return (await import(`../../messages/${locale}.json`)).default;
}

export async function getTranslations({locale, namespace}: {locale: string; namespace: string}) {
  const messages = await getMessages(locale);
  return createTranslator({locale, messages, namespace} as Parameters<typeof createTranslator>[0]) as unknown as {
    (key: string, values?: Record<string, string | number>): string;
    raw: (key: string) => unknown;
  };
}
