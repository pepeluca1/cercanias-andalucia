import {defineRouting} from 'next-intl/routing';

// Idiomas disponibles. Añadir otro es crear messages/<loc>.json y listarlo aquí (y su nombre en Lang).
export const routing = defineRouting({
  locales: ['es', 'en'],
  defaultLocale: 'es',
  localePrefix: 'always'
});
