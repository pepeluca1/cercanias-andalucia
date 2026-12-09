import {unstable_cache} from 'next/cache';
import {eq} from 'drizzle-orm';
import {getDb, schema} from '@/db';
import {BUS_AREAS} from './types';

export type TaxiStop = {id: number; name: string | null; lat: number; lon: number};

export const isTaxiArea = (a: string) => BUS_AREAS.some((x) => x.id === a);

/** Paradas de taxi de un área (cargadas desde el back-office). Se cachea y se invalida con la etiqueta «taxis». */
export const getTaxiStops = (area: string) =>
  unstable_cache(
    async (): Promise<TaxiStop[]> => {
      const t = schema.taxiStops;
      return getDb().select({id: t.id, name: t.name, lat: t.lat, lon: t.lon}).from(t).where(eq(t.area, area));
    },
    ['taxis', area],
    {tags: ['taxis'], revalidate: 86400}
  )();
