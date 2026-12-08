/** Ciudades de la agenda de eventos (centro y radio de búsqueda en km). */
export type EventCity = {id: string; name: string; lat: number; lon: number; radiusKm: number};

export const EVENT_CITIES: EventCity[] = [
  {id: 'sevilla', name: 'Sevilla', lat: 37.3891, lon: -5.9845, radiusKm: 25},
  {id: 'malaga', name: 'Málaga', lat: 36.7213, lon: -4.4214, radiusKm: 25},
  {id: 'granada', name: 'Granada', lat: 37.1773, lon: -3.5986, radiusKm: 25},
  {id: 'cadiz', name: 'Bahía de Cádiz', lat: 36.5298, lon: -6.2926, radiusKm: 30}
];

export const DEFAULT_EVENT_CITY = 'sevilla';
export const findEventCity = (id?: string) => EVENT_CITIES.find((c) => c.id === id) ?? EVENT_CITIES.find((c) => c.id === DEFAULT_EVENT_CITY)!;

/** Categorías (segmentos de Ticketmaster). */
export const EVENT_CATEGORIES = ['music', 'arts', 'sports', 'other'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];
