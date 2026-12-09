import {unstable_cache} from 'next/cache';
import {and, eq, gte, or, isNull} from 'drizzle-orm';
import {getDb, schema} from '@/db';
import {isEventCategory} from './events-config';
import {todayMadrid} from './agenda-utils';
import type {EventItem} from './ticketmaster';

const load = (cityId: string) =>
  unstable_cache(
    async (): Promise<EventItem[]> => {
      const today = todayMadrid();
      const t = schema.events;
      const rows = await getDb()
        .select()
        .from(t)
        .where(and(eq(t.published, true), eq(t.city, cityId), or(gte(t.endDate, today), and(isNull(t.endDate), gte(t.startDate, today)))));
      return rows.map((r) => ({
        id: `manual-${r.id}`,
        source: 'manual' as const,
        name: r.title,
        url: r.url,
        image: r.imageUrl,
        date: r.startDate,
        endDate: r.endDate,
        time: r.timeText,
        venue: r.venue,
        city: null,
        category: isEventCategory(r.category) ? r.category : 'other',
        free: r.free,
        price: r.priceFrom ? {min: r.priceFrom, currency: 'EUR'} : null,
        priceText: null,
        description: r.description
      }));
    },
    ['manual-events-v1', cityId],
    {tags: ['events'], revalidate: 300}
  )();

/** Eventos cargados desde el back-office. Si la base de datos falla devuelve [] para no tumbar la agenda. */
export async function getManualEvents(cityId: string): Promise<EventItem[]> {
  try {
    return await load(cityId);
  } catch (e) {
    if (process.env.DATABASE_URL) console.error('[eventos] eventos manuales:', e instanceof Error ? e.message : e);
    return [];
  }
}
