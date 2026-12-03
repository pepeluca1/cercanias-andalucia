import type {MetadataRoute} from 'next';
import {SITE} from '@/config/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: SITE.shortName,
    description: SITE.description,
    start_url: '/es/transporte',
    display: 'standalone',
    background_color: '#fbfaf8',
    theme_color: '#00843d',
    icons: [{src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any'}]
  };
}
