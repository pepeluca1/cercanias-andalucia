import {unstable_cache} from 'next/cache';
import {getDb, schema} from '@/db';
import {resolveRegions, type AreaLink, type RegionMode, type RegionsConfig, type RegionsData} from './regions-config';

/** Maestros tal como están en la base de datos. Si la consulta falla NO se guarda en caché (la excepción se propaga). */
const load = unstable_cache(
  async (): Promise<RegionsData> => {
    const db = getDb();
    const [areas, modes, links] = await Promise.all([
      db.select({id: schema.areas.id, name: schema.areas.name, enabled: schema.areas.enabled, sortOrder: schema.areas.sortOrder}).from(schema.areas),
      db.select({id: schema.modes.id, name: schema.modes.name, enabled: schema.modes.enabled, sortOrder: schema.modes.sortOrder}).from(schema.modes),
      db.select().from(schema.areaModes)
    ]);
    if (!areas.length || !modes.length) throw new Error('maestros vacíos (¿falta npm run db:migrate y db:seed?)');
    return {areas, modes, links: links.map((l) => ({areaId: l.areaId, modeId: l.modeId as RegionMode, enabled: l.enabled} satisfies AreaLink))};
  },
  ['regions-v2'],
  {tags: ['regions'], revalidate: 300}
);

/**
 * Áreas, modos y su asociación para el mapa público. Si la base de datos no está disponible
 * (sin DATABASE_URL, caída, tablas vacías) se usan los valores por defecto: el back-office nunca puede tumbar el mapa.
 */
export async function getRegionsConfig(): Promise<RegionsConfig> {
  try {
    return resolveRegions(await load());
  } catch (e) {
    if (process.env.DATABASE_URL) console.error('[regions] usando valores por defecto:', e instanceof Error ? e.message : e);
    return resolveRegions(null);
  }
}
