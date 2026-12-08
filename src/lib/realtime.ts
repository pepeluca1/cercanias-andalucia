import {transit_realtime as rt} from 'gtfs-realtime-bindings';
import {getDepartures, type DepRow} from './data';
import type {NucleoId} from './types';

const BASE = process.env.RENFE_RT_BASE ?? 'https://gtfsrt.renfe.com';
const TTL_MS = 15_000;
const NUCLEO_PREFIX: Record<string, NucleoId> = {'30': 'sevilla', '31': 'cadiz', '32': 'malaga'};

export interface StopUpdate {
  stopId: string;
  delaySec: number | null;
  time: number | null; // epoch segundos
  skipped: boolean;
}
export interface TripRT {
  cancelled: boolean;
  updates: StopUpdate[];
  timestamp: number | null;
}
export interface VehicleRT {
  id: string;
  tripId: string;
  lat: number;
  lon: number;
  bearing: number | null;
  stopId: string | null;
  timestamp: number | null;
}
export interface AlertRT {
  id: string;
  header: string;
  description: string;
  effect: string;
  routes: string[];
  stops: string[];
  start: number | null;
  end: number | null;
  /** Traducciones disponibles del título y la descripción, por código de idioma. */
  i18n?: {header: Record<string, string>; description: Record<string, string>};
}

interface Snapshot<T> {
  at: number;
  ok: boolean;
  headerTs: number | null;
  data: T;
}

const num = (v: unknown): number | null => (v == null ? null : Number(v));

async function fetchFeed(file: string): Promise<rt.FeedMessage> {
  const res = await fetch(`${BASE}/${file}`, {cache: 'no-store', signal: AbortSignal.timeout(8000)});
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return rt.FeedMessage.decode(new Uint8Array(await res.arrayBuffer()));
}

const cache = new Map<string, Snapshot<unknown>>();
const inflight = new Map<string, Promise<Snapshot<unknown>>>();

async function cached<T>(key: string, build: () => Promise<{headerTs: number | null; data: T}>, empty: T): Promise<Snapshot<T>> {
  const hit = cache.get(key) as Snapshot<T> | undefined;
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  let p = inflight.get(key) as Promise<Snapshot<T>> | undefined;
  if (!p) {
    p = build()
      .then((r) => ({at: Date.now(), ok: true, headerTs: r.headerTs, data: r.data}) as Snapshot<T>)
      .catch((): Snapshot<T> => {
        // Si falla, se conservan los últimos datos buenos hasta 5 min; después se marca como no disponible.
        if (hit && Date.now() - hit.at < 300_000) return {...hit, at: Date.now() - TTL_MS + 5000, ok: false};
        return {at: Date.now() - TTL_MS + 5000, ok: false, headerTs: null, data: empty};
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p as Promise<Snapshot<unknown>>);
  }
  return p;
}

export const getTripUpdates = () =>
  cached<Map<string, TripRT>>(
    'tu',
    async () => {
      const feed = await fetchFeed('trip_updates.pb');
      const map = new Map<string, TripRT>();
      for (const e of feed.entity) {
        const tu = e.tripUpdate;
        const tripId = tu?.trip?.tripId;
        if (!tu || !tripId) continue;
        const cancelled = tu.trip?.scheduleRelationship === rt.TripDescriptor.ScheduleRelationship.CANCELED;
        const updates: StopUpdate[] = (tu.stopTimeUpdate ?? []).map((s) => {
          const ev = s.departure ?? s.arrival;
          return {
            stopId: String(s.stopId ?? ''),
            delaySec: ev?.delay != null ? Number(ev.delay) : null,
            time: ev?.time != null ? Number(ev.time) : null,
            skipped: s.scheduleRelationship === rt.TripUpdate.StopTimeUpdate.ScheduleRelationship.SKIPPED
          };
        });
        map.set(tripId, {cancelled, updates, timestamp: num(tu.timestamp)});
      }
      return {headerTs: num(feed.header.timestamp), data: map};
    },
    new Map()
  );

export const getVehicles = () =>
  cached<VehicleRT[]>(
    'vp',
    async () => {
      const feed = await fetchFeed('vehicle_positions.pb');
      const out: VehicleRT[] = [];
      for (const e of feed.entity) {
        const v = e.vehicle;
        if (!v?.position || !v.trip?.tripId) continue;
        out.push({
          id: String(v.vehicle?.id ?? e.id),
          tripId: v.trip.tripId,
          lat: v.position.latitude,
          lon: v.position.longitude,
          bearing: v.position.bearing ?? null,
          stopId: v.stopId ? String(v.stopId) : null,
          timestamp: num(v.timestamp)
        });
      }
      return {headerTs: num(feed.header.timestamp), data: out};
    },
    []
  );

/** Todas las traducciones de un texto de Renfe por idioma (es, en…), para elegir según el idioma de la web. */
const texts = (t?: rt.ITranslatedString | null) =>
  Object.fromEntries((t?.translation ?? []).filter((x) => x.language && x.text).map((x) => [x.language as string, x.text as string]));

const text = (t?: rt.ITranslatedString | null) => {
  const tr = t?.translation ?? [];
  return (tr.find((x) => x.language === 'es') ?? tr[0])?.text ?? '';
};

export const getAlerts = () =>
  cached<AlertRT[]>(
    'al',
    async () => {
      const feed = await fetchFeed('alerts.pb');
      const out: AlertRT[] = [];
      for (const e of feed.entity) {
        const a = e.alert;
        if (!a) continue;
        const ent = a.informedEntity ?? [];
        const period = a.activePeriod?.[0];
        out.push({
          id: e.id,
          header: text(a.headerText),
          description: text(a.descriptionText),
          i18n: {header: texts(a.headerText), description: texts(a.descriptionText)},
          effect: rt.Alert.Effect[a.effect ?? 0] ?? 'UNKNOWN_EFFECT',
          routes: ent.map((x) => x.routeId).filter((x): x is string => !!x),
          stops: ent.map((x) => x.stopId).filter((x): x is string => !!x),
          start: num(period?.start),
          end: num(period?.end)
        });
      }
      return {headerTs: num(feed.header.timestamp), data: out};
    },
    []
  );

/** trip_id → línea y destino, construido a partir del horario estático. */
let tripIndex: Map<string, {line: string; dest: string; nucleo: NucleoId}> | null = null;
export function getTripIndex() {
  if (!tripIndex) {
    tripIndex = new Map();
    for (const nucleo of Object.values(NUCLEO_PREFIX)) {
      const idx = getDepartures(nucleo);
      for (const byStop of Object.values(idx))
        for (const rows of Object.values(byStop))
          for (const [, line, dest, tripId] of rows as DepRow[]) tripIndex.set(tripId, {line, dest, nucleo});
    }
  }
  return tripIndex;
}

export const routePrefixToNucleo = (routeId: string) => NUCLEO_PREFIX[routeId.slice(0, 2)];

/** Epoch (s) de una fecha local de Madrid + minutos desde medianoche. */
export function madridEpoch(date: string, minutes: number): number {
  const [y, m, d] = date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(new Date(guess));
  const g = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  const asUtc = Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute);
  return Math.round((guess - (asUtc - guess)) / 1000);
}

/** Retraso (segundos) de un viaje en una parada: dato propio o el último conocido antes en el viaje. */
export function delayFor(trip: TripRT, stopId: string, scheduledEpoch: number): {delaySec: number; exact: boolean; skipped: boolean} | null {
  const own = trip.updates.find((u) => u.stopId === stopId);
  if (own) {
    if (own.skipped) return {delaySec: 0, exact: true, skipped: true};
    if (own.delaySec != null) return {delaySec: own.delaySec, exact: true, skipped: false};
    if (own.time != null) return {delaySec: own.time - scheduledEpoch, exact: true, skipped: false};
  }
  const last = [...trip.updates].reverse().find((u) => u.delaySec != null);
  return last ? {delaySec: last.delaySec!, exact: false, skipped: false} : null;
}
