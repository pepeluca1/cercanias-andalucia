import {distanceM} from '../geo';
import type {Journey, Leg, Place, RouteProvider, RouteQuery} from './types';

const WALK_MS = 1.3; // m/s
const TRANSIT_MS = 6.5; // m/s (~23 km/h)

const lerp = (a: Place, b: Place, t: number, bend = 0): {lat: number; lon: number} => ({
  lat: a.lat + (b.lat - a.lat) * t + bend * (b.lon - a.lon),
  lon: a.lon + (b.lon - a.lon) * t - bend * (b.lat - a.lat)
});

function line(a: Place, b: Place, bend = 0): [number, number][] {
  return Array.from({length: 9}, (_, i) => {
    const t = i / 8;
    const p = lerp(a, b, t, bend * Math.sin(Math.PI * t));
    return [p.lon, p.lat] as [number, number];
  });
}

/** Proveedor de DEMOSTRACIÓN: inventa paradas y horarios. Sirve para desarrollar la interfaz sin motor real. */
export const mockProvider: RouteProvider = {
  id: 'mock',
  async plan(q: RouteQuery) {
    const from: Place = {name: q.from.name ?? '', lat: q.from.lat, lon: q.from.lon};
    const to: Place = {name: q.to.name ?? '', lat: q.to.lat, lon: q.to.lon};
    const total = distanceM(from.lat, from.lon, to.lat, to.lon);

    const walkLeg = (a: Place, b: Place, at: number, bend = 0): Leg => {
      const d = distanceM(a.lat, a.lon, b.lat, b.lon);
      const seconds = Math.max(30, Math.round((d * 1.25) / WALK_MS));
      return {mode: 'walk', from: a, to: b, seconds, distanceM: Math.round(d * 1.25), departureAt: at, arrivalAt: at + seconds * 1000, geometry: line(a, b, bend)};
    };

    const walkOnly: Journey = (() => {
      const l = walkLeg(from, to, q.departAt);
      return {id: 'walk', legs: [l], totalSeconds: l.seconds, departureAt: l.departureAt, arrivalAt: l.arrivalAt, walkSeconds: l.seconds, transfers: 0};
    })();
    if (total < 900) return {journeys: [walkOnly], walkOnly: true, recommendedId: walkOnly.id};

    const build = (id: string, startAt: number, a: number, b: number, route: string, source: string, color: string, wait: number): Journey => {
      const wf = Math.min(a, 350 / total); // el demo camina ~350 m a cada extremo
      const pA = {...lerp(from, to, wf, 0.02), name: `Parada demo ${route}-A`, stopId: `demo-${route}-a`, source};
      const pB = {...lerp(from, to, Math.max(b, 1 - 350 / total), 0.02), name: `Parada demo ${route}-B`, stopId: `demo-${route}-b`, source};
      const w1 = walkLeg(from, pA, startAt);
      const rideStart = w1.arrivalAt + wait * 1000;
      const dist = distanceM(pA.lat, pA.lon, pB.lat, pB.lon) * 1.15;
      const rideSec = Math.max(120, Math.round(dist / TRANSIT_MS));
      const ride: Leg = {
        mode: 'transit', from: pA, to: pB, seconds: rideSec, distanceM: Math.round(dist), departureAt: rideStart, arrivalAt: rideStart + rideSec * 1000,
        geometry: line(pA, pB, 0.03), source, routes: [route], headsign: 'Demo', color, stopCount: Math.max(1, Math.round(dist / 600)), waitSeconds: wait
      };
      const w2 = walkLeg(pB, to, ride.arrivalAt);
      const legs = [w1, ride, w2];
      return {id, legs, totalSeconds: Math.round((w2.arrivalAt - startAt) / 1000), departureAt: startAt, arrivalAt: w2.arrivalAt, walkSeconds: w1.seconds + w2.seconds, transfers: 0};
    };

    const journeys = [
      build('demo-1', q.departAt, 0.1, 0.9, 'D1', 'emt', '#d4232f', 4 * 60),
      build('demo-2', q.departAt, 0.25, 0.8, 'M1', 'metro', '#0072bc', 7 * 60)
    ];
    return {journeys, walkOnly: false, recommendedId: journeys[0].id};
  }
};
