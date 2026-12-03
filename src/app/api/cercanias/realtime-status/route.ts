import {NextResponse} from 'next/server';
import {getAlerts, getTripIndex, getTripUpdates, getVehicles} from '@/lib/realtime';

/** Diagnóstico: comprueba que los feeds GTFS-RT se descargan y que sus trip_id casan con el horario estático. */
export async function GET() {
  const [tu, vp, al] = await Promise.all([getTripUpdates(), getVehicles(), getAlerts()]);
  const idx = getTripIndex();
  const tuMatched = [...tu.data.keys()].filter((k) => idx.has(k)).length;
  const vpMatched = vp.data.filter((v) => idx.has(v.tripId)).length;
  return NextResponse.json(
    {
      tripUpdates: {ok: tu.ok, total: tu.data.size, matchedAndalucia: tuMatched, sampleIds: [...tu.data.keys()].slice(0, 5), headerTs: tu.headerTs},
      vehiclePositions: {ok: vp.ok, total: vp.data.length, matchedAndalucia: vpMatched, sampleIds: vp.data.slice(0, 5).map((v) => v.tripId), headerTs: vp.headerTs},
      alerts: {ok: al.ok, total: al.data.length},
      staticTrips: idx.size,
      staticSampleIds: [...idx.keys()].slice(0, 5)
    },
    {headers: {'Cache-Control': 'no-store'}}
  );
}
