import './_env';
import {execFile} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {cp, mkdir, mkdtemp, readdir, readFile, rm, stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {promisify} from 'node:util';
import {eq} from 'drizzle-orm';
import {getDb, getPool, schema} from '../src/db';
import {FEED_DEFS, type FeedDef} from '../src/lib/feeds-config';

/**
 * Descarga el GTFS de cada fuente (NAP o URL directa), lo convierte con el script de Python y sustituye los JSON de `data/`.
 * Uso:  npm run import:feeds -- [--feed <clave|all>] [--force] [--trigger action|manual|schedule|local]
 * Variables: DATABASE_URL, NAP_API_KEY (para fuentes del NAP).
 */
const run = promisify(execFile);
const NAP = process.env.NAP_BASE_URL ?? 'https://nap.transportes.gob.es'; // NAP_BASE_URL solo para pruebas locales
const MAX_BYTES = 400 * 1024 * 1024;
const ROOT = resolve(__dirname, '..');

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const force = process.argv.includes('--force');
const trigger = arg('trigger') ?? 'local';
const only = arg('feed') ?? 'all';
const apiKey = process.env.NAP_API_KEY ?? '';

const clean = (m: string) => (apiKey ? m.split(apiKey).join('***') : m).replace(/\s+/g, ' ').slice(0, 480);

type NapFichero = {id: number; nombreTipoFichero?: string; esValido?: boolean; fechaActualizacion: string};
async function napGet<T>(path: string): Promise<T> {
  if (!apiKey) throw new Error('Falta NAP_API_KEY (secreto del repositorio / variable de entorno)');
  const res = await fetch(NAP + path, {headers: {ApiKey: apiKey, Accept: 'application/json'}, signal: AbortSignal.timeout(60_000)});
  const body = (await res.json().catch(() => null)) as {success?: boolean; message?: string; data?: T} | null;
  if (!res.ok || !body?.success) throw new Error(`NAP ${path} → HTTP ${res.status}${body?.message ? `: ${body.message}` : ''}`);
  return body.data as T;
}

async function download(url: string, dest: string, withKey: boolean) {
  const u = new URL(url);
  const local = process.env.IMPORT_ALLOW_LOCALHOST === '1' && u.hostname === 'localhost';
  if (u.protocol !== 'https:' && !local) throw new Error('Solo se admiten descargas por https');
  const res = await fetch(url, {headers: withKey && u.host === new URL(NAP).host ? {ApiKey: apiKey} : {}, signal: AbortSignal.timeout(10 * 60_000), redirect: 'follow'});
  if (!res.ok || !res.body) throw new Error(`Descarga → HTTP ${res.status}`);
  let n = 0;
  const cap = new Transform({
    transform(chunk, _e, cb) {
      n += chunk.length;
      n > MAX_BYTES ? cb(new Error('El fichero supera el límite de 400 MB')) : cb(null, chunk);
    }
  });
  await pipeline(Readable.fromWeb(res.body as never), cap, createWriteStream(dest));
}

/** Decide qué fichero GTFS descargar y su huella de versión. Devuelve null si no hay nada nuevo. */
async function resolveSource(feed: typeof schema.feeds.$inferSelect, zip: string): Promise<{signature: string; remoteUpdatedAt: Date | null} | null> {
  if (feed.napDatasetId) {
    const set = await napGet<{ficheros?: NapFichero[]}>(`/api/v2/conjunto-dato/${feed.napDatasetId}`);
    const gtfs = (set.ficheros ?? []).filter((f) => /gtfs/i.test(f.nombreTipoFichero ?? '') && !/(^|[^a-z])rt([^a-z]|$)|real|tiempo/i.test(f.nombreTipoFichero ?? ''));
    const best = gtfs.filter((f) => f.esValido !== false).sort((a, b) => b.fechaActualizacion.localeCompare(a.fechaActualizacion))[0];
    if (!best) throw new Error(`El conjunto de datos ${feed.napDatasetId} no tiene ningún fichero GTFS válido`);
    const signature = `nap:${best.id}:${best.fechaActualizacion}`;
    if (!force && signature === feed.signature) return null;
    const link = await napGet<{enlaceDescarga?: string}>(`/api/v2/fichero/${best.id}/descarga`);
    if (!link.enlaceDescarga) throw new Error('El NAP no devolvió enlace de descarga');
    await download(link.enlaceDescarga, zip, true);
    return {signature, remoteUpdatedAt: new Date(best.fechaActualizacion)};
  }
  if (feed.sourceUrl) {
    const head = await fetch(feed.sourceUrl, {method: 'HEAD', signal: AbortSignal.timeout(30_000)}).catch(() => null);
    const etag = head?.headers.get('etag') ?? '';
    const lastMod = head?.headers.get('last-modified') ?? '';
    const signature = etag || lastMod ? `url:${etag}|${lastMod}` : null;
    if (!force && signature && signature === feed.signature) return null;
    await download(feed.sourceUrl, zip, false);
    return {signature: signature ?? `url:descargado:${new Date().toISOString()}`, remoteUpdatedAt: lastMod ? new Date(lastMod) : null};
  }
  throw new Error('Sin origen: indica el id del conjunto de datos del NAP o una URL en Feeds');
}

async function findGtfsDir(root: string, depth = 0): Promise<string | null> {
  const names = await readdir(root);
  if (names.some((n) => /^stops\.(txt|csv)$/i.test(n))) return root;
  if (depth >= 2) return null;
  for (const n of names) {
    const p = join(root, n);
    if ((await stat(p)).isDirectory()) {
      const r = await findGtfsDir(p, depth + 1);
      if (r) return r;
    }
  }
  return null;
}

async function install(def: FeedDef, built: string) {
  const target = join(ROOT, 'data', def.out);
  await mkdir(target, {recursive: true});
  for (const name of def.only ?? (await readdir(built))) {
    await rm(join(target, name), {recursive: true, force: true});
    await cp(join(built, name), join(target, name), {recursive: true});
  }
}

/** Genera la red del planificador (data/routing) para este feed y sustituye sus ficheros anteriores. */
async function buildRouting(def: FeedDef, dir: string, tmp: string): Promise<() => Promise<void>> {
  const r = def.routing;
  const out = join(tmp, 'routing');
  await mkdir(out);
  await run('python3', ['-I', join(ROOT, 'scripts', 'build_routing.py'), dir, out, '--feed', r.feed, '--kind', r.kind, '--source', r.source, ...(r.area ? ['--area', r.area] : [])], {timeout: 25 * 60_000, maxBuffer: 20 * 1024 * 1024, cwd: ROOT});
  const files = (await readdir(out)).filter((f) => f.endsWith('.json'));
  if (!files.length) throw new Error('La red del planificador salió vacía');
  const mine = r.kind === 'generic' ? new RegExp(`^${r.feed}\\.json$`) : new RegExp(`^${r.feed}-[a-z]+\\.json$`);
  return async () => {
    const dest = join(ROOT, 'data', 'routing');
    await mkdir(dest, {recursive: true});
    for (const f of await readdir(dest)) if (mine.test(f)) await rm(join(dest, f));
    for (const f of files) await cp(join(out, f), join(dest, f));
  };
}

async function importFeed(feed: typeof schema.feeds.$inferSelect): Promise<'ok' | 'skipped'> {
  const def = FEED_DEFS.find((d) => d.key === feed.key)!;
  const tmp = await mkdtemp(join(tmpdir(), `feed-${feed.key}-`));
  try {
    const zip = join(tmp, 'feed.zip');
    const src = await resolveSource(feed, zip);
    await getDb().update(schema.feeds).set({checkedAt: new Date()}).where(eq(schema.feeds.key, feed.key));
    if (!src) return 'skipped';
    const gtfsRoot = join(tmp, 'gtfs');
    await mkdir(gtfsRoot);
    await run('unzip', ['-q', '-o', zip, '-d', gtfsRoot], {timeout: 5 * 60_000});
    const dir = await findGtfsDir(gtfsRoot);
    if (!dir) throw new Error('El zip no contiene un GTFS (falta stops.txt)');
    const built = join(tmp, 'out');
    await mkdir(built);
    await run('python3', ['-I', join(ROOT, 'scripts', def.converter), dir, built, ...(def.args ?? [])], {timeout: 25 * 60_000, maxBuffer: 20 * 1024 * 1024, cwd: ROOT});
    const meta = JSON.parse(await readFile(join(built, 'meta.json'), 'utf8')) as {from?: string; to?: string; stops?: number; lines?: number};
    if (!meta.stops || !meta.lines) throw new Error('La conversión no generó paradas o líneas');
    if (!force && feed.stops && meta.stops < feed.stops * 0.5) throw new Error(`Caída sospechosa de paradas (${feed.stops} → ${meta.stops}); revisa el feed o usa --force`);
    const installRouting = await buildRouting(def, dir, tmp); // antes de instalar nada: si falla, no se toca data/
    await install(def, built);
    await installRouting();
    await getDb()
      .update(schema.feeds)
      .set({signature: src.signature, remoteUpdatedAt: src.remoteUpdatedAt, importedAt: new Date(), validFrom: meta.from ?? null, validTo: meta.to ?? null, stops: meta.stops, lines: meta.lines, status: 'ok', message: null, updatedAt: new Date()})
      .where(eq(schema.feeds.key, feed.key));
    return 'ok';
  } finally {
    await rm(tmp, {recursive: true, force: true});
  }
}

async function main() {
  const db = getDb();
  // Fuentes nuevas del catálogo que aún no tienen fila en la base de datos
  await db.insert(schema.feeds).values(FEED_DEFS.map((d) => ({key: d.key, name: d.name, sourceUrl: d.defaultSourceUrl}))).onConflictDoNothing();
  const all = await db.select().from(schema.feeds);
  const todo = all.filter((f) => f.enabled && (only === 'all' || f.key === only));
  if (only !== 'all' && !all.some((f) => f.key === only)) throw new Error(`Fuente desconocida: ${only}`);
  let failed = 0;
  for (const feed of todo) {
    const [r] = await db.insert(schema.importRuns).values({feedKey: feed.key, trigger, status: 'running'}).returning({id: schema.importRuns.id});
    try {
      const status = await importFeed(feed);
      await db.update(schema.importRuns).set({status, finishedAt: new Date(), message: status === 'skipped' ? 'Sin cambios en origen' : null}).where(eq(schema.importRuns.id, r.id));
      if (status === 'skipped') await db.update(schema.feeds).set({status: 'ok', message: 'Sin cambios en origen'}).where(eq(schema.feeds.key, feed.key));
      console.log(`${feed.key}: ${status}`);
    } catch (e) {
      failed++;
      const msg = clean(e instanceof Error ? e.message : String(e));
      await db.update(schema.importRuns).set({status: 'error', finishedAt: new Date(), message: msg}).where(eq(schema.importRuns.id, r.id));
      await db.update(schema.feeds).set({status: 'error', message: msg, checkedAt: new Date()}).where(eq(schema.feeds.key, feed.key));
      console.error(`${feed.key}: ERROR ${msg}`);
    }
  }
  if (!todo.length) console.log('Ninguna fuente activa que importar.');
  await getPool().end();
  if (failed) process.exit(1);
}
main().catch(async (e) => {
  console.error(clean(e instanceof Error ? e.message : String(e)));
  await getPool().end().catch(() => {});
  process.exit(1);
});
