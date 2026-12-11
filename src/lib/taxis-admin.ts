import {and, asc, count, eq, sql} from 'drizzle-orm';
import {getDb, schema} from '@/db';
import {BUS_AREAS} from './types';
import type {Actor, SaveResult} from './regions-admin';
import {MAX_TAXI_CHARS, MAX_TAXI_STOPS, type TaxiOptions, type TaxiRow} from './taxis-config';

export type {TaxiOptions, TaxiRow};

export type TaxiImport = {ok: true; inserted: number; duplicates: number; invalid: number; removed: number} | {ok: false; error: string};

const LAT = [35.5, 39] as const; // Andalucía
const LON = [-8, -1] as const;

type Parsed = {name: string | null; sourceId: string | null; lat: number; lon: number};

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
const cleanName = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : null);
const ci = (o: Record<string, unknown> | undefined, keys: string[]) => {
  if (!o) return undefined;
  for (const k of keys) {
    const hit = Object.keys(o).find((x) => x.toLowerCase() === k);
    if (hit && o[hit] !== null && o[hit] !== '') return o[hit];
  }
  return undefined;
};

/** Punto representativo de una geometría de GeoJSON (los puntos tal cual; el resto, la media de sus vértices). */
function centroid(g: {type?: string; coordinates?: unknown} | null | undefined): [number, number] | null {
  if (!g?.coordinates) return null;
  if (g.type === 'Point') {
    const c = g.coordinates as number[];
    return c.length >= 2 ? [c[0], c[1]] : null;
  }
  const pts: number[][] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x) && typeof x[0] === 'number') pts.push(x as number[]);
    else if (Array.isArray(x)) x.forEach(walk);
  };
  walk(g.coordinates);
  if (!pts.length) return null;
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

/** UTM (ETRS89/WGS84, elipsoide GRS80) → [lon, lat] en grados. Fórmulas inversas de Snyder; error de décimas de milímetro. */
function utmToLonLat(x: number, y: number, zone: number, south = false): [number, number] {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const M = (south ? y - 1e7 : y) / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256));
  const phi1 = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const s1 = Math.sin(phi1), c1 = Math.cos(phi1), t1 = Math.tan(phi1);
  const N1 = a / Math.sqrt(1 - e2 * s1 ** 2);
  const T1 = t1 ** 2, C1 = ep2 * c1 ** 2;
  const R1 = (a * (1 - e2)) / (1 - e2 * s1 ** 2) ** 1.5;
  const D = (x - 500000) / (N1 * k0);
  const lat = phi1 - ((N1 * t1) / R1) * (D ** 2 / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * ep2) * D ** 4) / 24 + ((61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * ep2 - 3 * C1 ** 2) * D ** 6) / 720);
  const lon0 = ((zone - 1) * 6 - 180 + 3) * (Math.PI / 180);
  const lon = lon0 + (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * ep2 + 24 * T1 ** 2) * D ** 5) / 120) / c1;
  return [(lon * 180) / Math.PI, (lat * 180) / Math.PI];
}

type Conv = (c: [number, number]) => [number, number];

/** Conversor según el CRS indicado (o el `crs` del GeoJSON): WGS84 tal cual; UTM ETRS89/WGS84 se reproyecta. */
function crsConverter(declared: string, override?: string): Conv | null | 'unsupported' {
  const name = (override?.trim() ? `EPSG:${override.trim()}` : declared).toUpperCase();
  if (!name || /CRS84|EPSG:+4326|EPSG:+4258/.test(name)) return null;
  const m = /EPSG:+(\d{4,5})$/.exec(name);
  const code = m ? Number(m[1]) : 0;
  if (code >= 25828 && code <= 25838) return ([x, y]) => utmToLonLat(x, y, code - 25800);
  if (code >= 32601 && code <= 32660) return ([x, y]) => utmToLonLat(x, y, code - 32600);
  if (code >= 32701 && code <= 32760) return ([x, y]) => utmToLonLat(x, y, code - 32700, true);
  return 'unsupported';
}
const CRS_ERR = 'El sistema de coordenadas no está soportado. Indica WGS84 (EPSG:4326) o UTM ETRS89 (EPSG:25829/25830/25831) en las opciones.';

type Row = {name: string | null; sourceId: string | null; lat: number; lon: number};
const asNum = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const pick = (o: Record<string, unknown>, keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null && v !== '');
/** Lee una propiedad por ruta con puntos («tags.name»); sin mayúsculas/minúsculas estrictas en cada tramo. */
function getPath(o: unknown, path: string): unknown {
  let cur: unknown = o;
  for (const part of path.split('.')) {
    if (!isObj(cur)) return undefined;
    const k = Object.keys(cur).find((x) => x === part) ?? Object.keys(cur).find((x) => x.toLowerCase() === part.toLowerCase());
    cur = k === undefined ? undefined : cur[k];
  }
  return cur;
}
const strId = (v: unknown) => (v === undefined || v === null || v === '' ? null : String(v).slice(0, 120));

/** Elemento suelto de una lista: {lat, lon, name}, variantes habituales o un elemento de Overpass (center, tags.name). */
function fromObject(o: Record<string, unknown>, opt: TaxiOptions, conv: Conv | null): Row {
  const tags = (o.tags ?? o.properties ?? {}) as Record<string, unknown>;
  const center = (o.center ?? {}) as Record<string, unknown>;
  const latRaw = opt.latField ? getPath(o, opt.latField) : (pick(o, ['lat', 'latitud', 'latitude', 'y']) ?? pick(center, ['lat']));
  const lonRaw = opt.lonField ? getPath(o, opt.lonField) : (pick(o, ['lon', 'lng', 'long', 'longitud', 'longitude', 'x']) ?? pick(center, ['lon']));
  let lat = asNum(latRaw), lon = asNum(lonRaw);
  if (conv) [lon, lat] = conv([lon, lat]);
  const fallbackId = o.id !== undefined && o.type ? `${String(o.type)}/${String(o.id)}` : o.id;
  return {
    name: cleanName((opt.nameField ? getPath(o, opt.nameField) : undefined) ?? pick(o, ['name', 'nombre']) ?? tags.name ?? tags.nombre),
    sourceId: strId(opt.idField ? getPath(o, opt.idField) : fallbackId),
    lat,
    lon
  };
}

/** JSON: GeoJSON (Overpass Turbo, datos abiertos…), JSON de Overpass (`elements`), lista de paradas, u objeto con la lista en `stops`/`paradas`/`taxis`/`data`/`items`/`elements`. */
function fromJson(text: string, opt: TaxiOptions): {rows: Row[]} | {error: string} {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return {error: 'El JSON no es válido.'};
  }
  if (isObj(doc) && (doc.type === 'FeatureCollection' || doc.type === 'Feature')) {
    const feats = (doc.type === 'FeatureCollection' ? doc.features : [doc]) as {id?: unknown; properties?: Record<string, unknown>; geometry?: {type?: string; coordinates?: unknown}}[] | undefined;
    if (!Array.isArray(feats)) return {error: 'El GeoJSON no tiene «features».'};
    const declared = String((doc.crs as {properties?: {name?: unknown}} | undefined)?.properties?.name ?? '');
    const conv = crsConverter(declared, opt.crs);
    if (conv === 'unsupported') return {error: CRS_ERR};
    // Un export de Overpass puede traer también otros elementos: si hay paradas con amenity=taxi, solo esas.
    const taxi = feats.filter((f) => f.properties?.amenity === 'taxi');
    return {
      rows: (taxi.length ? taxi : feats).map((f) => {
        let c: [number, number] | null;
        if (opt.latField && opt.lonField) c = [asNum(getPath(f.properties, opt.lonField)), asNum(getPath(f.properties, opt.latField))];
        else c = centroid(f.geometry);
        if (c && conv) c = conv(c);
        const name = (opt.nameField ? getPath(f.properties, opt.nameField) : undefined) ?? ci(f.properties, ['name', 'nombre']);
        return {name: cleanName(name), sourceId: strId(opt.idField ? getPath(f.properties, opt.idField) : f.id), lon: c?.[0] ?? NaN, lat: c?.[1] ?? NaN};
      })
    };
  }
  const list = Array.isArray(doc) ? doc : isObj(doc) ? ['stops', 'paradas', 'taxis', 'data', 'items', 'elements'].map((k) => doc[k]).find(Array.isArray) : null;
  if (!Array.isArray(list)) return {error: 'No reconozco el JSON: usa un GeoJSON, una lista de paradas [{"lat":…,"lon":…,"name":…}] o el JSON de Overpass.'};
  const conv = crsConverter('', opt.crs);
  if (conv === 'unsupported') return {error: CRS_ERR};
  const objs = list.filter(isObj);
  const taxi = objs.filter((o) => (o.tags as Record<string, unknown> | undefined)?.amenity === 'taxi');
  return {rows: (taxi.length ? taxi : objs).map((o) => fromObject(o, opt, conv))};
}

/** CSV/TSV con cabecera (lat, lon / latitud, longitud, name / nombre; o los nombres de columna indicados) o sin ella como «lat;lon;nombre». */
function fromCsv(text: string, opt: TaxiOptions): {rows: Row[]} | {error: string} {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return {error: 'No hay datos.'};
  const sep = [';', '\t', ','].find((x) => lines[0].includes(x)) ?? ',';
  const cells = (l: string) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
  const head = cells(lines[0]).map((h) => h.toLowerCase());
  const custom = [opt.latField, opt.lonField, opt.nameField, opt.idField].some(Boolean);
  const hasHeader = custom || head.some((h) => /^(lat|latitud|latitude|lon|lng|long|longitud|longitude|name|nombre|x|y)$/.test(h));
  const col = (custom: string | undefined, names: string[], fallback: number) => {
    if (!hasHeader) return fallback;
    const wanted = custom?.trim() ? [custom.trim().toLowerCase()] : names;
    return head.findIndex((h) => wanted.includes(h));
  };
  const iLat = col(opt.latField, ['lat', 'latitud', 'latitude', 'y'], 0);
  const iLon = col(opt.lonField, ['lon', 'lng', 'long', 'longitud', 'longitude', 'x'], 1);
  const iName = col(opt.nameField, ['name', 'nombre'], 2);
  const iId = opt.idField?.trim() ? head.indexOf(opt.idField.trim().toLowerCase()) : -1;
  if (iLat < 0 || iLon < 0) return {error: 'No encuentro las columnas de latitud y longitud.'};
  const conv = crsConverter('', opt.crs);
  if (conv === 'unsupported') return {error: CRS_ERR};
  const rows = (hasHeader ? lines.slice(1) : lines).map((l) => {
    const c = cells(l);
    let lat = asNum(c[iLat]), lon = asNum(c[iLon]);
    if (conv) [lon, lat] = conv([lon, lat]);
    return {name: iName >= 0 ? cleanName(c[iName]) : null, sourceId: iId >= 0 ? strId(c[iId]) : null, lat, lon};
  });
  return {rows};
}

/** Lee el texto (JSON o CSV) y devuelve las paradas válidas (sin repetidas) y cuántas se descartan. */
export function parseTaxiStops(text: string, opt: TaxiOptions = {}, maxChars = MAX_TAXI_CHARS): {stops: Row[]; invalid: number; duplicates: number} | {error: string} {
  const t = text.trim();
  if (!t) return {error: 'No hay datos que cargar.'};
  if (t.length > maxChars) return {error: `El fichero es demasiado grande (máximo ${Math.round(maxChars / 1000)} KB).`};
  const parsed = t.startsWith('{') || t.startsWith('[') ? fromJson(t, opt) : fromCsv(t, opt);
  if ('error' in parsed) return parsed;
  const seen = new Set<string>();
  const stops: Row[] = [];
  let invalid = 0;
  let duplicates = 0;
  for (const r of parsed.rows) {
    if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon) || r.lat < LAT[0] || r.lat > LAT[1] || r.lon < LON[0] || r.lon > LON[1]) {
      invalid++;
      continue;
    }
    const lat = r6(r.lat), lon = r6(r.lon);
    const k = `${lat},${lon}`;
    if (seen.has(k)) {
      duplicates++;
      continue;
    }
    seen.add(k);
    stops.push({name: r.name, sourceId: r.sourceId, lat, lon});
  }
  if (!stops.length) return {error: `No hay ninguna parada válida (${invalid} fuera de Andalucía o sin coordenadas). Revisa el sistema de coordenadas y los campos de latitud/longitud.`};
  if (stops.length > MAX_TAXI_STOPS) return {error: `Demasiadas paradas (${stops.length}); el máximo por carga es ${MAX_TAXI_STOPS}.`};
  return {stops, invalid, duplicates};
}

const MAX_URL_BYTES = 5_000_000;

/** Descarga un JSON/CSV de una URL https pública (datos abiertos, Overpass…). Solo administradores; sin redirecciones ni direcciones internas. */
export async function fetchTaxiSource(rawUrl: string): Promise<{text: string} | {error: string}> {
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return {error: 'La URL no es válida.'};
  }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || h === 'localhost' || !h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h.endsWith('.local') || h.endsWith('.internal')) {
    return {error: 'Solo se admiten URLs https de un dominio público.'};
  }
  try {
    const res = await fetch(u, {redirect: 'error', signal: AbortSignal.timeout(20_000), headers: {Accept: 'application/json, text/csv, */*', 'User-Agent': 'RecorreAndalucia/1.0 (back-office)'}});
    if (!res.ok) return {error: `La URL respondió ${res.status}.`};
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > MAX_URL_BYTES) return {error: 'El fichero de la URL es demasiado grande (máximo 5 MB).'};
    const text = await res.text();
    if (text.length > MAX_URL_BYTES) return {error: 'El fichero de la URL es demasiado grande (máximo 5 MB).'};
    return {text};
  } catch {
    return {error: 'No se pudo descargar la URL (¿redirige, tarda demasiado o no responde?).'};
  }
}

const validArea = (a: string) => BUS_AREAS.some((x) => x.id === a);

export async function listTaxiCounts(): Promise<Record<string, number>> {
  const rows = await getDb().select({area: schema.taxiStops.area, n: count()}).from(schema.taxiStops).groupBy(schema.taxiStops.area);
  return Object.fromEntries(rows.map((r) => [r.area, r.n]));
}

export async function listTaxiStops(area: string, limit = 300): Promise<TaxiRow[]> {
  const t = schema.taxiStops;
  return getDb().select({id: t.id, name: t.name, lat: t.lat, lon: t.lon}).from(t).where(eq(t.area, area)).orderBy(asc(t.name), asc(t.id)).limit(limit);
}

/** Carga las paradas en un área desde texto o URL. `replace` sustituye las que había; `add` añade las nuevas sin repetir posiciones. */
export async function importTaxiStops(area: string, mode: 'replace' | 'add', source: {text?: string; url?: string}, opt: TaxiOptions, actor: Actor): Promise<TaxiImport> {
  if (!validArea(area)) return {ok: false, error: 'Área no válida.'};
  if (mode !== 'replace' && mode !== 'add') return {ok: false, error: 'Modo no válido.'};
  const clean: TaxiOptions = {};
  for (const k of ['nameField', 'idField', 'latField', 'lonField', 'crs'] as const) {
    const v = opt[k]?.toString().trim().slice(0, 60);
    if (v) clean[k] = v;
  }
  if (clean.crs && !/^\d{4,5}$/.test(clean.crs)) return {ok: false, error: 'El código EPSG debe ser un número (por ejemplo 25830).'};
  if ((clean.latField && !clean.lonField) || (!clean.latField && clean.lonField)) return {ok: false, error: 'Indica a la vez el campo de latitud y el de longitud.'};
  let text = source.text ?? '';
  let maxChars = MAX_TAXI_CHARS;
  if (source.url?.trim()) {
    const f = await fetchTaxiSource(source.url);
    if ('error' in f) return {ok: false, error: f.error};
    text = f.text;
    maxChars = MAX_URL_BYTES;
  }
  const p = parseTaxiStops(text, clean, maxChars);
  if ('error' in p) return {ok: false, error: p.error};
  const t = schema.taxiStops;
  return getDb().transaction(async (tx): Promise<TaxiImport> => {
    let removed = 0;
    if (mode === 'replace') removed = (await tx.delete(t).where(eq(t.area, area)).returning({id: t.id})).length;
    let inserted = 0;
    let existing = 0;
    for (let i = 0; i < p.stops.length; i += 500) {
      const chunk = p.stops.slice(i, i + 500).map((s) => ({area, name: s.name, sourceId: s.sourceId, lat: s.lat, lon: s.lon}));
      const res = await tx.insert(t).values(chunk).onConflictDoNothing().returning({id: t.id});
      inserted += res.length;
      existing += chunk.length - res.length;
    }
    await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'taxi.import', detail: {area, mode, inserted, removed, url: source.url?.trim() || undefined, options: Object.keys(clean).length ? clean : undefined}});
    return {ok: true, inserted, duplicates: p.duplicates + existing, invalid: p.invalid, removed};
  });
}

export async function removeTaxiStop(id: number, actor: Actor): Promise<SaveResult> {
  if (!Number.isInteger(id)) return {ok: false, error: 'Parada no válida'};
  const t = schema.taxiStops;
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const rows = await tx.delete(t).where(eq(t.id, id)).returning({area: t.area, name: t.name});
    if (!rows[0]) return {ok: false, error: 'Esa parada ya no existe.'};
    await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'taxi.delete', detail: {id, area: rows[0].area, name: rows[0].name}});
    return {ok: true, changed: true};
  });
}

export async function clearTaxiArea(area: string, actor: Actor): Promise<SaveResult> {
  if (!validArea(area)) return {ok: false, error: 'Área no válida.'};
  const t = schema.taxiStops;
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const rows = await tx.delete(t).where(and(eq(t.area, area), sql`true`)).returning({id: t.id});
    await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'taxi.clear', detail: {area, removed: rows.length}});
    return {ok: true, changed: rows.length > 0};
  });
}
