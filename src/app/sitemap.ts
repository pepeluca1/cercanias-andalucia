import type {MetadataRoute} from 'next';
import {SITE} from '@/config/site';
import {routing} from '@/i18n/routing';

const PAGES = ['transporte', 'cartelera', 'eventos'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap((page) =>
    routing.locales.map((l) => ({
      url: `${SITE.url}/${l}/${page}`,
      changeFrequency: 'daily' as const,
      priority: page === 'transporte' ? 1 : 0.8,
      alternates: {languages: Object.fromEntries(routing.locales.map((x) => [x, `${SITE.url}/${x}/${page}`]))}
    }))
  );
}
