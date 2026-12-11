import fs from 'node:fs';
import path from 'node:path';
import {transit_realtime as rt} from 'gtfs-realtime-bindings';
import {getRtUrls} from './rt-admin';
import {hasAnyRt, type RtKind, type RtUrls} from './rt-config';
import {getEmtLines} from './emt';

/** Tiempo real (GTFS-RT) de autobuses urbanos por área. Las URLs de cada feed se gestionan en el back-office (lib/rt-admin). */
type Kind = RtKind;
export const hasEmtRealtime = async (area: string) => hasAnyRt(await getRtUrls(area));

export interface EmtVehicle {
  id: string;
  lat: number;
  lon: number;
  bearing: number | null;
  line: string;
  dest: string;
  nucleo: string;
}
export interface EmtRtSnapshot {
  ok: boolean;
  updatedAt: string | null;
  vehicles: EmtVehicle[];
}
/** Una previsión de paso por una parada. `time` en epoch (s); `delaySec` si el feed lo da. */
export interface EmtStopUpdate {
  stopId: string;
  time: number | null;
  delaySec: number | null;
  skipped: boolean;
}
export interface EmtAlert {
  id: string;
  header: string;
  description: string;
  lines: string[];
  stops: string[];
  start: number | null;
  end: number | null;
}

const TTL = 15_000;
const STALE = 5 * 60_000;
/** protobufjs rellena los campos ausentes con su valor por defecto (0): solo cuenta como retraso si viene en el mensaje. */
const hasDelay = (ev?: rt.TripUpdate.IStopTimeEvent | null) => !!ev && Object.prototype.hasOwnProperty.call(ev, 'delay') && ev.delay != null;
const num = (v: unknown): number | null => (v == null ? null : Number(v));

const routeMaps = new Map<string, Record<string, string>>();
/** route_id del GTFS → clave de línea (data/emt/<área>/routes.json, lo genera el conversor). */
function routeMap(area: string): Record<string, string> {
  let m = routeMaps.get(area);
  if (!m) {
    try {
      m = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'emt', area, 'routes.json'), 'utf8')) as Record<string, string>;
    } catch {
      m = {};
    }
    routeMaps.set(area, m);
  }
  return m;
}
const nameMaps = new Map<string, Record<string, string>>();
/** Respaldo si no hay routes.json: número/nombre de línea → clave (p. ej. «01» y «1»). */
function nameMap(area: string): Record<string, string> {
  let m = nameMaps.get(area);
  if (!m) {
    m = {};
    try {
      for (const l of getEmtLines(area)) {
        m[l.name.toLowerCase()] = l.key;
        m[l.name.toLowerCase().replace(/^0+/, '')] = l.key;
      }
    } catch {
      /* sin datos del área */
    }
    nameMaps.set(area, m);
  }
  return m;
}
const lineOf = (area: string, routeId: unknown) => {
  const r = routeId == null ? '' : String(routeId).trim();
  if (!r) return undefined;
  const m = routeMap(area);
  return m[r] ?? m[r.replace(/^0+/, '')] ?? nameMap(area)[r.toLowerCase()] ?? nameMap(area)[r.toLowerCase().replace(/^0+/, '')];
};

async function fetchUrl(url: string): Promise<rt.FeedMessage> {
  const res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(8000), redirect: 'follow'});
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return rt.FeedMessage.decode(new Uint8Array(await res.arrayBuffer()));
}
async function fetchFeed(area: string, kind: Kind): Promise<rt.FeedMessage> {
  const url = (await getRtUrls(area))[kind];
  if (!url) throw new Error('feed sin URL');
  return fetchUrl(url);
}

interface Snap<T> {
  at: number;
  headerTs: number | null;
  data: T;
}
const caches = new Map<string, Snap<unknown>>();
const inflight = new Map<string, Promise<void>>();

/** Lee un feed con caché de 15 s; si falla, conserva los últimos datos buenos hasta 5 min. */
async function cached<T>(area: string, kind: Kind, build: (feed: rt.FeedMessage) => T, empty: T): Promise<{ok: boolean; at: number | null; headerTs: number | null; data: T}> {
  const key = `${area}:${kind}`;
  const hit = caches.get(key) as Snap<T> | undefined;
  if (!hit || Date.now() - hit.at > TTL) {
    let p = inflight.get(key);
    if (!p) {
      p = fetchFeed(area, kind)
        .then((feed) => void caches.set(key, {at: Date.now(), headerTs: num(feed.header.timestamp), data: build(feed)}))
        .catch(() => {})
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    await p;
  }
  const c = caches.get(key) as Snap<T> | undefined;
  const ok = !!c && Date.now() - c.at < STALE;
  return {ok, at: c?.at ?? null, headerTs: c?.headerTs ?? null, data: ok ? c!.data : empty};
}

export async function getEmtVehicles(area: string): Promise<EmtRtSnapshot> {
  const r = await cached(
    area,
    'vehicles',
    (feed) => {
      const vehicles: EmtVehicle[] = [];
      for (const e of feed.entity) {
        const v = e.vehicle;
        if (!v?.position) continue;
        const line = lineOf(area, v.trip?.routeId);
        if (!line) continue;
        vehicles.push({id: String(v.vehicle?.id || v.vehicle?.label || e.id), lat: v.position.latitude, lon: v.position.longitude, bearing: v.position.bearing ?? null, line, dest: '', nucleo: area});
      }
      return vehicles;
    },
    [] as EmtVehicle[]
  );
  return {ok: r.ok, updatedAt: r.at ? new Date(r.at).toISOString() : null, vehicles: r.data};
}

/** Previsiones por «línea|parada». No se usa el trip_id: el GTFS estático no lo conserva por salida. */
export async function getEmtTripUpdates(area: string) {
  const r = await cached(
    area,
    'trips',
    (feed) => {
      const idx = new Map<string, EmtStopUpdate[]>();
      for (const e of feed.entity) {
        const tu = e.tripUpdate;
        const line = lineOf(area, tu?.trip?.routeId);
        if (!tu || !line) continue;
        for (const s of tu.stopTimeUpdate ?? []) {
          const ev = s.departure ?? s.arrival;
          const stopId = String(s.stopId ?? '');
          if (!stopId) continue;
          const u: EmtStopUpdate = {
            stopId,
            time: ev?.time != null && Number(ev.time) > 0 ? Number(ev.time) : null,
            delaySec: hasDelay(ev) ? Number(ev!.delay) : null,
            skipped: s.scheduleRelationship === rt.TripUpdate.StopTimeUpdate.ScheduleRelationship.SKIPPED
          };
          const k = `${line}|${stopId}`;
          (idx.get(k) ?? idx.set(k, []).get(k)!).push(u);
        }
      }
      return idx;
    },
    new Map<string, EmtStopUpdate[]>()
  );
  return {ok: r.ok, headerTs: r.headerTs, index: r.data};
}

/**
 * Busca la previsión que corresponde a una salida programada (epoch en segundos).
 * Con hora y retraso, la hora programada es time − delay y debe coincidir (±2 min);
 * con solo la hora prevista se toma la más cercana dentro de ±20 min.
 */
export function matchUpdate(updates: EmtStopUpdate[] | undefined, schedEpoch: number): {delaySec: number; skipped: boolean} | null {
  if (!updates?.length) return null;
  let best: {delaySec: number; skipped: boolean; d: number} | null = null;
  for (const u of updates) {
    if (u.time == null) continue;
    let d: number, delaySec: number;
    if (u.delaySec != null) {
      d = Math.abs(u.time - u.delaySec - schedEpoch);
      if (d > 120) continue;
      delaySec = u.delaySec;
    } else {
      d = Math.abs(u.time - schedEpoch);
      if (d > 20 * 60) continue;
      delaySec = u.time - schedEpoch;
    }
    if (!best || d < best.d) best = {delaySec, skipped: u.skipped, d};
  }
  return best && {delaySec: best.delaySec, skipped: best.skipped};
}

const texts = (t?: rt.ITranslatedString | null) =>
  Object.fromEntries((t?.translation ?? []).filter((x) => x.language && x.text).map((x) => [x.language as string, x.text as string]));
const pickText = (t: rt.ITranslatedString | null | undefined, lang: string) => {
  const m = texts(t);
  const tr = t?.translation ?? [];
  return m[lang] ?? (tr.find((x) => x.language === 'es') ?? tr[0])?.text ?? '';
};

export async function getEmtAlerts(area: string, lang: string) {
  const r = await cached(
    area,
    'alerts',
    (feed) => {
      const out: {id: string; hdr: rt.ITranslatedString | null | undefined; desc: rt.ITranslatedString | null | undefined; lines: string[]; stops: string[]; start: number | null; end: number | null}[] = [];
      for (const e of feed.entity) {
        const a = e.alert;
        if (!a) continue;
        const ent = a.informedEntity ?? [];
        const p = a.activePeriod?.[0];
        out.push({
          id: e.id,
          hdr: a.headerText,
          desc: a.descriptionText,
          lines: [...new Set(ent.map((x) => lineOf(area, x.routeId)).filter((x): x is string => !!x))],
          stops: ent.map((x) => x.stopId).filter((x): x is string => !!x),
          start: num(p?.start),
          end: num(p?.end)
        });
      }
      return out;
    },
    [] as {id: string; hdr: rt.ITranslatedString | null | undefined; desc: rt.ITranslatedString | null | undefined; lines: string[]; stops: string[]; start: number | null; end: number | null}[]
  );
  const nowS = Date.now() / 1000;
  const alerts: EmtAlert[] = r.data
    .filter((a) => (!a.end || a.end >= nowS) && (!a.start || a.start <= nowS))
    .map((a) => ({id: a.id, header: pickText(a.hdr, lang), description: pickText(a.desc, lang), lines: a.lines, stops: a.stops, start: a.start, end: a.end}))
    .filter((a) => a.header || a.description);
  return {ok: r.ok, alerts};
}

/** Diagnóstico: qué trae cada feed y cuántas previsiones se casan con una línea del GTFS. Con `urls` prueba URLs sin guardar. */
export async function emtRtDebug(area: string, urls?: RtUrls) {
  const use = urls ?? (await getRtUrls(area));
  const out: Record<string, unknown> = {};
  for (const kind of ['vehicles', 'trips', 'alerts'] as Kind[]) {
    if (!use[kind]) {
      out[kind] = {ok: false, disabled: true};
      continue;
    }
    try {
      const feed = await fetchUrl(use[kind]);
      const sample = feed.entity.slice(0, 2).map((e) => (e as rt.FeedEntity).toJSON());
      const stats: Record<string, number> = {entities: feed.entity.length};
      if (kind === 'vehicles') {
        let withPosition = 0, matchedLine = 0;
        for (const e of feed.entity) {
          if (!e.vehicle?.position) continue;
          withPosition++;
          if (lineOf(area, e.vehicle.trip?.routeId)) matchedLine++;
        }
        Object.assign(stats, {withPosition, matchedLine});
      }
      if (kind === 'trips') {
        let withStops = 0, withTime = 0, withDelay = 0, matchedLine = 0, withTripId = 0;
        for (const e of feed.entity) {
          const tu = e.tripUpdate;
          if (!tu) continue;
          if (tu.trip?.tripId) withTripId++;
          if (lineOf(area, tu.trip?.routeId)) matchedLine++;
          if (tu.stopTimeUpdate?.length) withStops++;
          for (const s of tu.stopTimeUpdate ?? []) {
            const ev = s.departure ?? s.arrival;
            if (ev?.time != null && Number(ev.time) > 0) withTime++;
            if (hasDelay(ev)) withDelay++;
          }
        }
        Object.assign(stats, {withTripId, matchedLine, withStops, stopUpdatesWithTime: withTime, stopUpdatesWithDelay: withDelay});
      }
      out[kind] = {ok: true, headerTimestamp: num(feed.header.timestamp), stats, sample};
    } catch (e) {
      out[kind] = {ok: false, error: String(e)};
    }
  }
  return out;
}
