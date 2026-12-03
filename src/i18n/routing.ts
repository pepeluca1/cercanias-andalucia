import {defineRouting} from 'next-intl/routing';

// Un solo idioma por ahora; añadir más (ca, en...) es crear su messages/<loc>.json y listarlo aquí.
export const routing = defineRouting({
  locales: ['es'],
  defaultLocale: 'es',
  localePrefix: 'always'
});
