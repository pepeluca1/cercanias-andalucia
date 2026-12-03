import {NextResponse, type NextRequest} from 'next/server';
import {getDepartures, getMeta, getStops} from '@/lib/data';
import {delayFor, getTripUpdates, madridEpoch} from '@/lib/realtime';
import {hhmm, madridNow, previousDay} from '@/lib/time';
import type {Departure, DeparturesResponse, NucleoId} from '@/lib/types';

/**
 * Próximas salidas de una parada: horario teórico (GTFS) combinado con el GTFS-RT de Renfe
 * (retrasos, cancelaciones). Si el tiempo real no está disponible, se devuelve el horario teórico.
 * Parámetros opcionales: ?limit=8 (1-20) y ?at=YYYY-MM-DDTHH:MM (hora de Madrid, para pruebas).
 */
export async function GET(req: NextRequest, ctx: {params: Promise<{id: string}>}) {
  const {id} = await ctx.params;
  const stop = getStops().find((s) => s.id === id);
  if (!stop) return NextResponse.json({error: 'Parada no encontrada'}, {status: 404});

  const q = req.nextUrl.searchParams;
  const limit = Math.min(20, Math.max(1, Number(q.get('limit')) || 8));
  let now = madridNow();
  const at = q.get('at');
  const m = at?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  const simulated = !!m;
  if (m) now = {date: m[1], minutes: Number(m[2]) * 60 + Number(m[3])};

  const meta = getMeta();
  const index = getDepartures(stop.nucleo as NucleoId);
  const yesterday = previousDay(now.date);
  const snap = simulated ? null : await getTripUpdates();
  const trips = snap?.ok ? snap.data : null;
  const out: Departure[] = [];

  // Los viajes de madrugada del día anterior se codifican como 24:xx, 25:xx...
  for (const [date, offset] of [[yesterday, 1440], [now.date, 0]] as const) {
    for (const [dep, line, dest, tripId] of index[date]?.[id] ?? []) {
      const sched = dep - offset - now.minutes;
      const trip = trips?.get(tripId);
      let delay = 0;
      let realtime = false;
      let cancelled = false;
      if (trip) {
        if (trip.cancelled) cancelled = true;
        const d = delayFor(trip, id, madridEpoch(date, dep));
        if (d) {
          if (d.skipped) cancelled = true;
          delay = Math.round(d.delaySec / 60);
          realtime = true;
        }
      }
      const minutes = sched + delay;
      // Los cancelados se muestran mientras su hora teórica no haya pasado; el resto, por hora prevista.
      if (cancelled ? sched < 0 : minutes < 0) continue;
      out.push({minutes, time: hhmm(dep - offset + delay), scheduled: hhmm(dep), line, dest, delay, realtime, cancelled});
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
    inRange: now.date >= meta.from && now.date <= meta.to,
    departures: out.slice(0, limit)
  };
  return NextResponse.json(body, {headers: {'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30'}});
}
