import fs from 'node:fs';
import path from 'node:path';
import {distanceM} from '../geo';
import type {Journey, Leg, Place, RouteProvider, RouteQuery} from './types';

/**
 * Planificador propio (sin servidor aparte): RAPTOR sobre los horarios de data/routing/*.json.
 * Los ficheros los genera scripts/build_routing.py desde los GTFS. El tramo a pie se calcula en línea recta
 * (con factor de rodeo), no por calles: es una aproximación.
 */
type Doc = {
  feed: string; area: string; source: string;
  stops: [string, string, number, number][];
  routes: [string, string, string][];
  patterns: {r: number; h: string; s: number[]; tm: number[][]; tr: [number, number, number][]; g?: [number, number][]}[];
  services: [number, number, number, number[], number[]][];
};

const DIR = path.join(process.cwd(), 'data', 'routing');
const WALK_MS = 1.25; // m/s
const DETOUR = 1.3;
const MAX_ACCESS_M = 1000;
const MAX_TRANSFER_M = 300;
const MIN_TRANSFER_S = 60;
const MAX_ROUNDS = 5;
const HORIZON_S = 5 * 3600; // no se buscan salidas más allá de 5 h tras la hora pedida
const TZ = 'Europe/Madrid';
const SAME_VEHICLE_WAIT_S = 15 * 60;
const TRANSFER_PENALTY_S = 300; // un viaje con más transbordos solo se ofrece si llega ≥ 5 min antes

type Pattern = {feed: Doc; r: number; head: string; stops: Int32Array; tm: number[][]; maxOff: number; shape?: [number, number][]; trips: [number, number, number][]};
type Net = {
  area: string; stopName: string[]; stopFeed: string[]; stopId: string[]; lat: Float64Array; lon: Float64Array;
  patterns: Pattern[]; byStop: [number, number][][]; near: [number, number][][]; docs: Doc[]; grid: Map<string, number[]>;
};

const nets = new Map<string, Promise<Net | null>>();
const CELL = 0.005;
const key = (la: number, lo: number) => `${Math.floor(la / CELL)}:${Math.floor(lo / CELL)}`;

function listDocs(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let files: string[] = [];
  try { files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')); } catch { /* sin datos */ }
  for (const f of files) {
    const m = /-(sevilla|cadiz|granada|malaga|gibraltar|almeria|jaen|cordoba|huelva)\.json$/.exec(f);
    if (!m) continue;
    out.set(m[1], [...(out.get(m[1]) ?? []), f]);
  }
  return out;
}

function build(area: string, files: string[]): Net {
  const docs = files.map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as Doc);
  const stopName: string[] = [], stopFeed: string[] = [], stopId: string[] = [];
  const la: number[] = [], lo: number[] = [];
  const patterns: Pattern[] = [];
  for (const d of docs) {
    const base = stopName.length;
    for (const [id, name, lat, lon] of d.stops) { stopId.push(id); stopName.push(name); stopFeed.push(d.feed); la.push(lat); lo.push(lon); }
    for (const p of d.patterns) {
      const maxOff = Math.max(...p.tm.map((t) => t[t.length - 1]));
      patterns.push({feed: d, r: p.r, head: p.h, stops: Int32Array.from(p.s, (x) => x + base), tm: p.tm, maxOff, shape: p.g, trips: p.tr});
    }
  }
  const n = stopName.length;
  const byStop: [number, number][][] = Array.from({length: n}, () => []);
  patterns.forEach((p, pi) => p.stops.forEach((s, pos) => byStop[s].push([pi, pos])));
  const grid = new Map<string, number[]>();
  for (let i = 0; i < n; i++) { const k = key(la[i], lo[i]); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); }
  const lat = Float64Array.from(la), lon = Float64Array.from(lo);
  const net: Net = {area, stopName, stopFeed, stopId, lat, lon, patterns, byStop, near: [], docs, grid};
  // transbordos a pie entre paradas cercanas (incluye cambios entre operadores)
  net.near = Array.from({length: n}, (_, i) => within(net, lat[i], lon[i], MAX_TRANSFER_M).filter(([j]) => j !== i));
  return net;
}

function within(net: Net, la: number, lo: number, maxM: number): [number, number][] {
  const r = Math.ceil(maxM / 111000 / CELL) + 1;
  const cy = Math.floor(la / CELL), cx = Math.floor(lo / CELL);
  const out: [number, number][] = [];
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r * 2; x <= cx + r * 2; x++) {
    for (const j of net.grid.get(`${y}:${x}`) ?? []) {
      const d = distanceM(la, lo, net.lat[j], net.lon[j]);
      if (d <= maxM) out.push([j, d]);
    }
  }
  return out;
}

function getNet(area: string): Promise<Net | null> {
  if (!nets.has(area)) {
    nets.set(area, Promise.resolve().then(() => { const f = listDocs().get(area); return f ? build(area, f) : null; }));
  }
  return nets.get(area)!;
}

/** Área cuyo transporte queda más cerca de ambos extremos. */
async function pickNet(q: RouteQuery): Promise<Net | null> {
  let best: {net: Net; score: number} | null = null;
  for (const area of listDocs().keys()) {
    const net = await getNet(area);
    if (!net) continue;
    const a = within(net, q.from.lat, q.from.lon, 2500), b = within(net, q.to.lat, q.to.lon, 2500);
    if (!a.length || !b.length) continue;
    const score = Math.min(...a.map((x) => x[1])) + Math.min(...b.map((x) => x[1]));
    if (!best || score < best.score) best = {net, score};
  }
  return best?.net ?? null;
}

// ---- calendario (Europe/Madrid)
function madridDay(ms: number) {
  const f = new Intl.DateTimeFormat('en-CA', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short'});
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const secOfDay = +p.hour * 3600 + +p.minute * 60 + +p.second;
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  return {date: +`${p.year}${p.month}${p.day}`, dow, midnight: Math.floor(ms / 1000) * 1000 - secOfDay * 1000, secOfDay};
}

const active = (s: Doc['services'][number], date: number, dow: number) =>
  s[3].includes(date) || (((s[0] >> dow) & 1) === 1 && s[1] <= date && date <= s[2] && !s[4].includes(date));

type DayTrips = {start: number; trip: number; tmi: number}[][]; // por patrón, ordenados por inicio (s desde medianoche del día base)
const dayCache = new Map<string, DayTrips>();

function tripsFor(net: Net, midnight: number, date: number, dow: number, prevDate: number, prevDow: number): DayTrips {
  const ck = `${net.area}:${date}`;
  const hit = dayCache.get(ck);
  if (hit) return hit;
  const act = new Map<Doc, boolean[]>(), actPrev = new Map<Doc, boolean[]>();
  for (const d of net.docs) { act.set(d, d.services.map((s) => active(s, date, dow))); actPrev.set(d, d.services.map((s) => active(s, prevDate, prevDow))); }
  const res: DayTrips = net.patterns.map((p) => {
    const out: {start: number; trip: number; tmi: number}[] = [];
    const a = act.get(p.feed)!, b = actPrev.get(p.feed)!;
    p.trips.forEach(([min, svc, tmi], i) => {
      if (a[svc]) out.push({start: min * 60, trip: i, tmi});
      if (b[svc] && min * 60 + p.maxOff * 60 >= 86400) out.push({start: min * 60 - 86400, trip: i, tmi}); // viajes de ayer que pasan de medianoche
    });
    out.sort((x, y) => x.start - y.start);
    return out;
  });
  if (dayCache.size > 6) dayCache.clear();
  dayCache.set(ck, res);
  return res;
}

// ---- RAPTOR
type Pred =
  | {k: 'access'; stop: number; walkS: number; dist: number}
  | {k: 'walk'; from: number; walkS: number; dist: number}
  | {k: 'ride'; pat: number; board: number; alight: number; pos0: number; pos1: number; dep: number; arr: number};

const walkSecs = (m: number) => Math.round((m * DETOUR) / WALK_MS);
const INF = Number.POSITIVE_INFINITY;

function raptor(net: Net, day: DayTrips, from: {lat: number; lon: number}, startS: number) {
  const n = net.stopName.length;
  let acc = within(net, from.lat, from.lon, MAX_ACCESS_M);
  if (!acc.length) acc = within(net, from.lat, from.lon, 2500);
  acc = acc.sort((a, b) => a[1] - b[1]).slice(0, 40);
  const best = new Float64Array(n).fill(INF);
  const tau: Float64Array[] = [];
  const pred: (Pred | undefined)[][] = [];
  const t0 = new Float64Array(n).fill(INF);
  const p0: (Pred | undefined)[] = new Array(n);
  let marked = new Set<number>();
  for (const [s, d] of acc) {
    const w = walkSecs(d);
    t0[s] = startS + w; best[s] = t0[s]; p0[s] = {k: 'access', stop: s, walkS: w, dist: d}; marked.add(s);
  }
  tau.push(t0); pred.push(p0);
  for (let k = 1; k <= MAX_ROUNDS; k++) {
    const prev = tau[k - 1];
    const cur = new Float64Array(n).fill(INF);
    const pr: (Pred | undefined)[] = new Array(n);
    const queue = new Map<number, number>(); // patrón → posición más temprana marcada
    for (const s of marked) for (const [pi, pos] of net.byStop[s]) { const q = queue.get(pi); if (q === undefined || pos < q) queue.set(pi, pos); }
    for (const [pi, from0] of queue) {
      const p = net.patterns[pi];
      const trips = day[pi];
      if (!trips.length) continue;
      let cur_: {start: number; tm: number[]; board: number; pos: number; dep: number} | null = null;
      for (let pos = from0; pos < p.stops.length; pos++) {
        const s = p.stops[pos];
        if (cur_) {
          const arr = cur_.start + cur_.tm[pos] * 60;
          if (arr < Math.min(best[s], startS + HORIZON_S * 2) && arr < cur[s]) {
            cur[s] = arr; best[s] = arr;
            pr[s] = {k: 'ride', pat: pi, board: cur_.board, alight: s, pos0: cur_.pos, pos1: pos, dep: cur_.dep, arr};
          }
        }
        if (prev[s] < INF) {
          const t = prev[s] + (k > 1 ? MIN_TRANSFER_S : 0);
          // primer viaje que sale de esta parada en o después de t
          let lo = 0, hi = trips.length;
          const lim = t - p.maxOff * 60;
          while (lo < hi) { const mid = (lo + hi) >> 1; if (trips[mid].start < lim) lo = mid + 1; else hi = mid; }
          for (let i = lo; i < trips.length; i++) {
            const tr = trips[i];
            const tm = p.tm[tr.tmi];
            const dep = tr.start + tm[pos] * 60;
            if (dep >= t) {
              if (dep > startS + HORIZON_S) break;
              if (!cur_ || dep < cur_.dep) cur_ = {start: tr.start, tm, board: s, pos, dep};
              break;
            }
          }
        }
      }
    }
    // transbordos a pie
    const upd = new Set<number>();
    for (let s = 0; s < n; s++) {
      const a = cur[s];
      if (a === INF || pr[s]?.k !== 'ride') continue;
      for (const [j, d] of net.near[s]) {
        const w = walkSecs(d);
        if (a + w < Math.min(best[j], cur[j])) { cur[j] = a + w; best[j] = cur[j]; pr[j] = {k: 'walk', from: s, walkS: w, dist: d}; upd.add(j); }
      }
    }
    tau.push(cur); pred.push(pr);
    marked = new Set<number>();
    for (let s = 0; s < n; s++) if (cur[s] < INF) marked.add(s);
    if (!marked.size) break;
  }
  return {tau, pred};
}

/** Trazado del tramo: sigue el shape del GTFS entre las paradas; sin shape (o si no encaja) une las paradas en línea recta. */
function rideGeometry(net: Net, pt: Pattern, pos0: number, pos1: number): [number, number][] {
  const stops: [number, number][] = [];
  for (let x = pos0; x <= pos1; x++) stops.push([net.lon[pt.stops[x]], net.lat[pt.stops[x]]]);
  const sh = pt.shape;
  if (!sh || sh.length < 2) return stops;
  const out: [number, number][] = [stops[0]];
  // proyección de cada parada sobre el trazado (segmento + posición dentro); el shape simplificado tiene vértices muy separados
  const proj = (p: [number, number], from: number, minT: number) => {
    const kx = Math.cos((p[1] * Math.PI) / 180);
    let best = {i: -1, t: 0, d: INF};
    for (let i = from; i < sh.length - 1; i++) {
      const ax = sh[i][0] * kx, ay = sh[i][1], bx = sh[i + 1][0] * kx, by = sh[i + 1][1];
      const dx = bx - ax, dy = by - ay, n = dx * dx + dy * dy;
      let t = n === 0 ? 0 : ((p[0] * kx - ax) * dx + (p[1] - ay) * dy) / n;
      t = Math.max(i === from ? minT : 0, Math.min(1, t));
      const d = Math.hypot(p[0] * kx - (ax + t * dx), p[1] - (ay + t * dy)) * 111000;
      if (d < best.d) best = {i, t, d};
    }
    return best;
  };
  let cur = proj(stops[0], 0, 0);
  if (cur.d > 250) return stops;
  for (let k = 1; k < stops.length; k++) {
    const nx = proj(stops[k], cur.i, cur.t);
    if (nx.d > 250) return stops;
    for (let i = cur.i + 1; i <= nx.i; i++) out.push(sh[i]);
    out.push(stops[k]);
    cur = nx;
  }
  return out;
}

const stopPlace = (net: Net, s: number): Place => ({name: net.stopName[s], lat: net.lat[s], lon: net.lon[s], stopId: `${net.stopFeed[s]}:${net.stopId[s]}`, source: net.docs.find((d) => d.feed === net.stopFeed[s])?.source});

export const internalProvider: RouteProvider = {
  id: 'internal',
  async plan(q: RouteQuery) {
    const from: Place = {name: q.from.name ?? '', lat: q.from.lat, lon: q.from.lon};
    const to: Place = {name: q.to.name ?? '', lat: q.to.lat, lon: q.to.lon};
    const direct = distanceM(from.lat, from.lon, to.lat, to.lon);
    const walkLeg = (a: Place, b: Place, at: number, dist?: number, secs?: number): Leg => {
      const d = dist ?? distanceM(a.lat, a.lon, b.lat, b.lon) * DETOUR;
      const seconds = Math.max(15, secs ?? Math.round(d / WALK_MS));
      return {mode: 'walk', from: a, to: b, seconds, distanceM: Math.round(d), departureAt: at, arrivalAt: at + seconds * 1000, geometry: [[a.lon, a.lat], [b.lon, b.lat]]};
    };
    const walkJ = (): Journey => {
      const l = walkLeg(from, to, q.departAt);
      return {id: 'walk', legs: [l], totalSeconds: l.seconds, departureAt: l.departureAt, arrivalAt: l.arrivalAt, walkSeconds: l.seconds, transfers: 0};
    };
    const net = direct > 700 ? await pickNet(q) : null;
    if (!net) { const w = walkJ(); return {journeys: [w], walkOnly: true, recommendedId: w.id}; }

    const dd = madridDay(q.departAt);
    const prev = madridDay(dd.midnight - 3600_000 * 2);
    const day = tripsFor(net, dd.midnight, dd.date, dd.dow, prev.date, prev.dow);
    const {tau, pred} = raptor(net, day, from, dd.secOfDay);

    let eg = within(net, to.lat, to.lon, MAX_ACCESS_M);
    if (!eg.length) eg = within(net, to.lat, to.lon, 2500);
    eg = eg.sort((a, b) => a[1] - b[1]).slice(0, 40);

    // mejor llegada por número de viajes
    const cands: {k: number; stop: number; total: number; walkS: number; dist: number}[] = [];
    let bestSoFar = INF;
    for (let k = 1; k < tau.length; k++) {
      let b: (typeof cands)[number] | null = null;
      for (const [s, d] of eg) {
        const t = tau[k][s];
        if (t === INF) continue;
        const w = walkSecs(d);
        if (!b || t + w < b.total) b = {k, stop: s, total: t + w, walkS: w, dist: d};
      }
      if (b && b.total < bestSoFar - (cands.length ? TRANSFER_PENALTY_S : 60)) { cands.push(b); bestSoFar = b.total; }
    }
    const journeys: Journey[] = [];
    for (const c of cands) {
      const chain: Pred[] = [];
      let s = c.stop, k = c.k, ok = true;
      while (ok) {
        const p = pred[k][s];
        if (!p) { ok = false; break; }
        chain.push(p);
        if (p.k === 'access') break;
        if (p.k === 'walk') { s = p.from; continue; } // el origen del transbordo es un viaje de la misma ronda
        s = p.board; k -= 1;
      }
      if (!ok) continue;
      chain.reverse();
      const rides = chain.filter((x): x is Extract<Pred, {k: 'ride'}> => x.k === 'ride');
      if (!rides.length) continue;
      const base = dd.midnight;
      const legs: Leg[] = [];
      const first = chain[0] as Extract<Pred, {k: 'access'}>;
      const firstRide = rides[0];
      const accStop = stopPlace(net, first.stop);
      const accLeg = walkLeg(from, accStop, base + (firstRide.dep - first.walkS) * 1000, first.dist * DETOUR, first.walkS);
      legs.push(accLeg);
      let at = accLeg.arrivalAt;
      for (let i = 1; i < chain.length; i++) {
        const p = chain[i];
        if (p.k === 'walk') {
          const a = stopPlace(net, p.from), b = stopPlace(net, chain[i + 1] && chain[i + 1].k === 'ride' ? (chain[i + 1] as Extract<Pred, {k: 'ride'}>).board : p.from);
          const l = walkLeg(a, b, at, p.dist * DETOUR, p.walkS);
          legs.push(l); at = l.arrivalAt;
        } else if (p.k === 'ride') {
          const pt = net.patterns[p.pat];
          const doc = pt.feed;
          const geometry = rideGeometry(net, pt, p.pos0, p.pos1);
          const rr = doc.routes[pt.r];
          const dep = base + p.dep * 1000, arr = base + p.arr * 1000;
          const color = /^[0-9A-F]{6}$/.test(rr[2]) ? `#${rr[2]}` : undefined;
          legs.push({
            mode: 'transit', from: stopPlace(net, p.board), to: stopPlace(net, p.alight), seconds: Math.round((arr - dep) / 1000), distanceM: Math.round(geometry.reduce((s2, g, gi) => (gi ? s2 + distanceM(geometry[gi - 1][1], geometry[gi - 1][0], g[1], g[0]) : 0), 0)),
            departureAt: dep, arrivalAt: arr, geometry, source: doc.source, routes: [rr[0] || rr[1]], headsign: pt.head, color, stopCount: p.pos1 - p.pos0, waitSeconds: Math.max(0, Math.round((dep - at) / 1000))
          });
          at = arr;
        }
      }
      // Misma línea que continúa desde la misma parada tras una espera corta (cabecera/regulación): es el mismo bus, no un transbordo
      for (let i = legs.length - 1; i > 0; i--) {
        const a = legs[i - 1], b = legs[i];
        if (a.mode === 'transit' && b.mode === 'transit' && a.source === b.source && a.routes?.[0] === b.routes?.[0] && a.to.stopId === b.from.stopId && (b.waitSeconds ?? 0) <= SAME_VEHICLE_WAIT_S) {
          legs.splice(i - 1, 2, {...a, to: b.to, arrivalAt: b.arrivalAt, seconds: Math.round((b.arrivalAt - a.departureAt) / 1000), distanceM: a.distanceM + b.distanceM, geometry: [...(a.geometry ?? []), ...(b.geometry ?? [])], headsign: b.headsign, stopCount: (a.stopCount ?? 0) + (b.stopCount ?? 0)});
        }
      }
      const last = legs[legs.length - 1];
      const egLeg = walkLeg(last.to, to, at, c.dist * DETOUR, c.walkS);
      legs.push(egLeg);
      const departureAt = legs[0].departureAt;
      journeys.push({
        id: `i-${journeys.length + 1}`, legs, departureAt, arrivalAt: egLeg.arrivalAt, totalSeconds: Math.round((egLeg.arrivalAt - departureAt) / 1000),
        walkSeconds: legs.filter((l) => l.mode === 'walk').reduce((s2, l) => s2 + l.seconds, 0), transfers: legs.filter((l) => l.mode === 'transit').length - 1
      });
    }
    // a pie si es razonable (<= 25 min) o no hay transporte
    const w = walkJ();
    const best = journeys.length ? Math.min(...journeys.map((j) => j.arrivalAt)) : INF;
    if (!journeys.length || (w.totalSeconds <= 1500 && w.arrivalAt <= best + 300_000)) journeys.push(w);
    journeys.sort((a, b) => a.arrivalAt - b.arrivalAt);
    const rec = journeys[0];
    return {journeys, walkOnly: journeys.length === 1 && journeys[0].id === 'walk', recommendedId: rec.id};
  }
};
