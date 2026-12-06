import './_env';
import {getDb, getPool, schema} from '../src/db';
import {DEFAULT_AREA_ROWS, DEFAULT_LINKS, DEFAULT_MODE_ROWS} from '../src/lib/regions-config';
import {FEED_DEFS} from '../src/lib/feeds-config';

/** Inserta lo que falte (áreas, modos, combinaciones y fuentes de datos). Nunca modifica nombre, orden ni estado de lo que ya existe. */
async function main() {
  const db = getDb();
  const cols = (r: (typeof DEFAULT_AREA_ROWS)[number]) => ({id: r.id, defaultName: r.defaultName, name: r.name, enabled: true, sortOrder: r.sortOrder});
  const m = await db.insert(schema.modes).values(DEFAULT_MODE_ROWS.map(cols)).onConflictDoNothing().returning({id: schema.modes.id});
  const a = await db.insert(schema.areas).values(DEFAULT_AREA_ROWS.map(cols)).onConflictDoNothing().returning({id: schema.areas.id});
  const l = await db.insert(schema.areaModes).values(DEFAULT_LINKS).onConflictDoNothing().returning({a: schema.areaModes.areaId, m: schema.areaModes.modeId});
  const f = await db.insert(schema.feeds).values(FEED_DEFS.map((d) => ({key: d.key, name: d.name, sourceUrl: d.defaultSourceUrl}))).onConflictDoNothing().returning({key: schema.feeds.key});
  const added = [...f.map((x) => `feed ${x.key}`), ...m.map((x) => `modo ${x.id}`), ...a.map((x) => `área ${x.id}`), ...l.map((x) => `${x.a}/${x.m}`)];
  console.log(added.length ? `Añadido: ${added.join(', ')}` : 'Todo estaba al día.');
  await getPool().end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
