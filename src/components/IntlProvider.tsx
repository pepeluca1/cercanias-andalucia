'use client';

import {NextIntlClientProvider, type AbstractIntlMessages} from 'next-intl';

// Wrapper cliente: así el proveedor no intenta leer la config de servidor de next-intl.
export default function IntlProvider({locale, messages, children}: {locale: string; messages: AbstractIntlMessages; children: React.ReactNode}) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Europe/Madrid">
      {children}
    </NextIntlClientProvider>
  );
}
