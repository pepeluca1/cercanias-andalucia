import {unstable_cache} from 'next/cache';
import {getDb, schema} from '@/db';
import {FEED_DEFS} from './feeds-config';

export interface PublicFeed {
  credit: string;
  /** Fecha de actualización del fichero en origen (o, si no se conoce, de la última importación). ISO. */
  updatedAt: string | null;
}

const load = unstable_cache(
  async (): Promise<PublicFeed[]> => {
    const rows = await getDb().select().from(schema.feeds);
    return FEED_DEFS.flatMap((d) => {
      const r = rows.find((x) => x.key === d.key);
      if (!r || !r.enabled) return [];
      const when = r.remoteUpdatedAt ?? r.importedAt;
      return [{credit: d.credit, updatedAt: when ? when.toISOString() : null}];
    });
  },
  ['public-feeds-v1'],
  {tags: ['feeds'], revalidate: 3600}
);

/** Fuentes y fecha de actualización para el pie de página. Si la base de datos falla, devuelve [] (el pie usa el texto fijo). */
export async function getPublicFeeds(): Promise<PublicFeed[]> {
  try {
    return await load();
  } catch {
    return [];
  }
}
