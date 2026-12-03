import {NextResponse} from 'next/server';
import {getTripIndex, getVehicles} from '@/lib/realtime';

/** Trenes de Cercanías de Andalucía en circulación (GTFS-RT vehicle_positions filtrado por viajes conocidos). */
export async function GET() {
  const snap = await getVehicles();
  const idx = getTripIndex();
  const vehicles = snap.data.flatMap((v) => {
    const t = idx.get(v.tripId);
    return t ? [{id: v.id, lat: v.lat, lon: v.lon, bearing: v.bearing, line: t.line, dest: t.dest, nucleo: t.nucleo, stopId: v.stopId, timestamp: v.timestamp}] : [];
  });
  return NextResponse.json({ok: snap.ok, vehicles}, {headers: {'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20'}});
}
