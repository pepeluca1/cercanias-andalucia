import {NextResponse, type NextRequest} from 'next/server';
import {getMetroDepartures, getMetroMeta, getMetroStops, hasMetroArea} from '@/lib/metro';
import {hhmm, madridNow, previousDay} from '@/lib/time';
import type {Departure, DeparturesResponse} from '@/lib/types';

/** Próximas salidas de una estación de metro (horario programado del GTFS oficial). */
export async function GET(req: NextRequest, ctx: {params: Promise<{id: string}>}) {
  const {id} = await ctx.params;
  const area = req.nextUrl.searchParams.get('area') ?? 'malaga';
  if (!hasMetroArea(area)) return NextResponse.json({error: 'Área sin datos'}, {status: 404});
  if (!getMetroStops(area).some((s) => s.id === id)) return NextResponse.json({error: 'Estación no encontrada'}, {status: 404});

  const q = req.nextUrl.searchParams;
  const limit = Math.min(20, Math.max(1, Number(q.get('limit')) || 8));
  let now = madridNow();
  const m = q.get('at')?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  if (m) now = {date: m[1], minutes: Number(m[2]) * 60 + Number(m[3])};

  const meta = getMetroMeta(area);
  const data = getMetroDepartures(area);
  const out: Departure[] = [];
  // Los servicios de madrugada se codifican como 24:xx, 25:xx… del día anterior.
  for (const [date, offset] of [[previousDay(now.date), 1440], [now.date, 0]] as const) {
    const svc = data.dates[date];
    if (svc === undefined) continue;
    for (const v of data.services[svc][id] ?? []) {
      // Metro de Málaga guarda pares [minutos, combo]; el conversor genérico, minutos*1024+combo.
      const [dep, ci] = Array.isArray(v) ? v : [Math.floor(v / 1024), v % 1024];
      const minutes = dep - offset - now.minutes;
      if (minutes < 0) continue;
      const [line, dest] = data.combos[ci];
      out.push({minutes, time: hhmm(dep), scheduled: hhmm(dep), line, dest, delay: 0, realtime: false, cancelled: false});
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
