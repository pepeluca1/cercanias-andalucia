import type {EventCity, EventCategory, EventSource} from './events-config';

const BASE = process.env.TM_API_BASE ?? 'https://app.ticketmaster.com/discovery/v2';
const HOURS_1 = 60 * 60;

export type EventItem = {
  id: string;
  source: EventSource;
  name: string;
  url: string | null;
  image: string | null;
  date: string; // YYYY-MM-DD de inicio (hora local del evento)
  endDate: string | null; // YYYY-MM-DD si dura varios días
  time: string | null; // «21:00» o texto libre («De 10 a 14 h»)
  venue: string | null;
  city: string | null;
  category: EventCategory;
  free: boolean;
  price: {min: number; currency: string} | null;
  priceText: string | null;
  description: string | null;
};

type TmEvent = {
  id: string;
  name: string;
  url: string;
  images?: {url: string; width: number; ratio?: string}[];
  dates?: {start?: {localDate?: string; localTime?: string}};
  classifications?: {segment?: {name?: string}}[];
  priceRanges?: {min?: number; currency?: string}[];
  _embedded?: {venues?: {name?: string; city?: {name?: string}}[]};
};

export const ticketmasterConfigured = () => !!process.env.TICKETMASTER_API_KEY;

function categoryOf(segment?: string): EventCategory {
  switch (segment) {
    case 'Music':
      return 'music';
    case 'Arts & Theatre':
      return 'arts';
    case 'Sports':
      return 'sports';
    default:
      return 'other';
  }
}

/** Próximos eventos de la ciudad. null = Ticketmaster no configurado o no responde. */
export async function getEvents(city: EventCity): Promise<EventItem[] | null> {
  const key = process.env.TICKETMASTER_API_KEY;
  if (!key) return null;
  const start = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const qs = new URLSearchParams({
    apikey: key,
    countryCode: 'ES',
    latlong: `${city.lat},${city.lon}`,
    radius: String(city.radiusKm),
    unit: 'km',
    startDateTime: start,
    sort: 'date,asc',
    size: '100'
  });
  try {
    const res = await fetch(`${BASE}/events.json?${qs}`, {next: {revalidate: HOURS_1, tags: ['events']}});
    if (!res.ok) return null;
    const data = (await res.json()) as {_embedded?: {events?: TmEvent[]}};
    const seen = new Set<string>();
    const out: EventItem[] = [];
    for (const e of data._embedded?.events ?? []) {
      const date = e.dates?.start?.localDate;
      if (!date || seen.has(e.id)) continue;
      seen.add(e.id);
      const img = [...(e.images ?? [])].filter((i) => i.ratio === '16_9').sort((a, b) => a.width - b.width).find((i) => i.width >= 300) ?? e.images?.[0];
      const venue = e._embedded?.venues?.[0];
      const price = e.priceRanges?.[0];
      out.push({
        id: `tm-${e.id}`,
        source: 'ticketmaster',
        name: e.name,
        url: e.url,
        image: img?.url ?? null,
        date,
        endDate: null,
        time: e.dates?.start?.localTime?.slice(0, 5) ?? null,
        venue: venue?.name ?? null,
        city: venue?.city?.name ?? null,
        category: categoryOf(e.classifications?.[0]?.segment?.name),
        free: false,
        price: price?.min ? {min: price.min, currency: price.currency ?? 'EUR'} : null,
        priceText: null,
        description: null
      });
    }
    return out;
  } catch {
    return null;
  }
}
