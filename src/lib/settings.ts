import {unstable_cache} from 'next/cache';
import {eq} from 'drizzle-orm';
import {getDb, schema} from '@/db';
import {DEFAULT_MAP_SETTINGS, resolveMapSettings, type MapSettings} from './map-settings';

const load = unstable_cache(
  async () => {
    const rows = await getDb().select().from(schema.settings).where(eq(schema.settings.key, 'map'));
    return resolveMapSettings(rows[0]?.value);
  },
  ['map-settings-v1'],
  {tags: ['settings'], revalidate: 300}
);

/** Ajustes del mapa para la web pública. Si la base de datos falla se usan los valores por defecto: nunca tumba el mapa. */
export async function getMapSettings(): Promise<MapSettings> {
  try {
    return await load();
  } catch (e) {
    if (process.env.DATABASE_URL) console.error('[settings] usando valores por defecto:', e instanceof Error ? e.message : e);
    return DEFAULT_MAP_SETTINGS;
  }
}
