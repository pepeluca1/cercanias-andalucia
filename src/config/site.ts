export const SITE = {
  name: 'Recorre Andalucía',
  shortName: 'Recorre Andalucía',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  description:
    'Recorre Andalucía: mapa del transporte público con tiempo real de Renfe y autobuses de los consorcios, agenda de eventos y cartelera de cine. Gratis y sin registro.'
} as const;

/** Estilo de OpenFreeMap (teselas vectoriales de OpenStreetMap, sin API key). */
export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/bright';
