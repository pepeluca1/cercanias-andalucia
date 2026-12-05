export const SITE = {
  name: 'Muévete por Andalucía',
  shortName: 'Muévete por Andalucía',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  description:
    'Mapa del transporte público de Andalucía: Cercanías de Sevilla, Cádiz y Málaga con tiempo real de Renfe y autobuses de los nueve consorcios metropolitanos. Gratis y sin registro.'
} as const;

/** Estilo de OpenFreeMap (teselas vectoriales de OpenStreetMap, sin API key). */
export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/bright';
