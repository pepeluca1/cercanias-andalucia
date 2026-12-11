import {NextResponse, type NextRequest} from 'next/server';
import {EMT_MUL, getEmtDepartures, getEmtMeta, getEmtStops, hasEmtArea} from '@/lib/emt';
import {getEmtTripUpdates, hasEmtRealtime, matchUpdate} from '@/lib/emt-rt';
import {madridEpoch} from '@/lib/realtime';
import {hhmm, madridNow, previousDay} from '@/lib/time';
import type {Departure, DeparturesResponse} from '@/lib/types';

/** Web oficial de las áreas sin horario propio (solo la página principal: su aviso legal no permite enlazar más). */
const EMT_OFFICIAL: Record<string, string> = {cadiz: 'https://tranviadecadizasanfernandoycarraca.es/'};

/** Próximas salidas de una parada de autobús urbano (horario programado del GTFS oficial). */
export async function GET(req: NextRequest, ctx: {params: Promise<{id: string}>}) {
  const {id} = await ctx.params;
  const area = req.nextUrl.searchParams.get('area') ?? 'malaga';
  if (!hasEmtArea(area)) return NextResponse.json({error: 'Área sin datos'}, {status: 404});
  if (!getEmtStops(area).some((s) => s.id === id)) return NextResponse.json({error: 'Parada no encontrada'}, {status: 404});

  const q = req.nextUrl.searchParams;
  const limit = Math.min(20, Math.max(1, Number(q.get('limit')) || 8));
  let now = madridNow();
  const m = q.get('at')?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  const simulated = !!m;
  if (m) now = {date: m[1], minutes: Number(m[2]) * 60 + Number(m[3])};

  const meta = getEmtMeta(area);
  const data = getEmtDepartures(area);
  const snap = !simulated && (await hasEmtRealtime(area)) ? await getEmtTripUpdates(area) : null;
  const trips = snap?.ok ? snap.index : null;
  const out: Departure[] = [];
  // Los servicios de madrugada se codifican como 24:xx, 25:xx… del día anterior.
  for (const [date, offset] of [[previousDay(now.date), 1440], [now.date, 0]] as const) {
    const svc = data.dates[date];
    if (svc === undefined) continue;
    for (const v of data.services[svc][id] ?? []) {
      const dep = Math.floor(v / EMT_MUL);
      const sched = dep - offset - now.minutes;
      const [line, dest] = data.combos[v % EMT_MUL];
      let delay = 0;
      let realtime = false;
      let cancelled = false;
      const u = trips ? matchUpdate(trips.get(`${line}|${id}`), madridEpoch(date, dep)) : null;
      if (u) {
        if (u.skipped) cancelled = true;
        delay = Math.round(u.delaySec / 60);
        realtime = true;
      }
      const minutes = sched + delay;
      if (cancelled ? sched < 0 : minutes < 0) continue;
      out.push({minutes, time: hhmm(dep - offset + delay), scheduled: hhmm(dep - offset), line, dest, delay, realtime, cancelled});
    }
  }
  out.sort((a, b) => a.minutes - b.minutes);

  const body: DeparturesResponse = {
    stopId: id,
    date: now.date,
    now: hhmm(now.minutes),
    source: trips ? 'realtime' : 'schedule',
    realtimeOk: !!trips,
    realtimeAt: snap?.ok && snap.headerTs ? new Date(snap.headerTs * 1000).toISOString() : null,
    feedFrom: meta.from,
    feedTo: meta.to,
    inRange: meta.noSchedule ? true : now.date >= meta.from && now.date <= meta.to,
    ...(meta.noSchedule ? {noSchedule: {url: EMT_OFFICIAL[area] ?? ''}} : {}),
    departures: out.slice(0, limit)
  };
  return NextResponse.json(body, {headers: {'Cache-Control': snap ? 'public, s-maxage=15, stale-while-revalidate=30' : 'public, s-maxage=30, stale-while-revalidate=60'}});
}
