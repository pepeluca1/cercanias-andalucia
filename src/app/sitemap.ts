import type {MetadataRoute} from 'next';
import {SITE} from '@/config/site';
import {routing} from '@/i18n/routing';

export default function sitemap(): MetadataRoute.Sitemap {
  return routing.locales.map((l) => ({
    url: `${SITE.url}/${l}/transporte`,
    changeFrequency: 'daily' as const,
    priority: 1,
    alternates: {languages: Object.fromEntries(routing.locales.map((x) => [x, `${SITE.url}/${x}/transporte`]))}
  }));
}
