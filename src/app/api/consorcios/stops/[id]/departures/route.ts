import {NextResponse, type NextRequest} from 'next/server';
import {getAreaData, getBusMeta, getBusStops, serviceRuns} from '@/lib/consorcios';
import {hhmm, madridNow, previousDay} from '@/lib/time';
import type {Departure, DeparturesResponse} from '@/lib/types';

let stopIndex: Map<string, string> | null = null; // stop_id → área

/** Próximas salidas de una parada de la Red de Consorcios (horario programado, sin tiempo real). */
export async function GET(req: NextRequest, ctx: {params: Promise<{id: string}>}) {
  const {id} = await ctx.params;
  stopIndex ??= new Map(getBusStops().map((s) => [s.id, s.area]));
  const area = stopIndex.get(id);
  if (!area) return NextResponse.json({error: 'Parada no encontrada'}, {status: 404});

  const q = req.nextUrl.searchParams;
  const limit = Math.min(20, Math.max(1, Number(q.get('limit')) || 8));
  let now = madridNow();
  const m = q.get('at')?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  if (m) now = {date: m[1], minutes: Number(m[2]) * 60 + Number(m[3])};

  const meta = getBusMeta();
  const data = getAreaData(area);
  const rows = data.deps[id] ?? [];
  const out: Departure[] = [];
  // Viajes que cruzan la medianoche: salidas 24:xx del día anterior.
  for (const [date, offset] of [[previousDay(now.date), 1440], [now.date, 0]] as const) {
    const runs = new Map<number, boolean>();
    for (const [dep, ti] of rows) {
      const minutes = dep - offset - now.minutes;
      if (minutes < 0 || (offset && dep < 1440)) continue;
      const [li, si, di] = data.trips[ti];
      let ok = runs.get(si);
      if (ok === undefined) runs.set(si, (ok = serviceRuns(data.services[si], date)));
      if (!ok) continue;
      out.push({minutes, time: hhmm(dep), scheduled: hhmm(dep), line: data.lines[li], dest: data.dests[di], delay: 0, realtime: false, cancelled: false});
    }
  }
  out.sort((a, b) => a.minutes - b.minutes);

  const body: DeparturesResponse = {
    stopId: id,
    date: now.date,
    now: hhmm(now.minutes),
    source: 'schedule',
    realtimeOk: false,
    realtimeAt: null,
    feedFrom: meta.from,
    feedTo: meta.to,
    inRange: now.date >= meta.from && now.date <= meta.to,
    departures: out.slice(0, limit)
  };
  return NextResponse.json(body, {headers: {'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60'}});
}
