import {NextResponse} from 'next/server';
import {getRouteProvider} from '@/lib/routing';
import type {RouteResponse} from '@/lib/routing/types';

export const dynamic = 'force-dynamic';

const num = (v: string | null) => (v !== null && v.trim() !== '' && Number.isFinite(+v) ? +v : null);

// Andalucía y alrededores: descarta coordenadas absurdas antes de llamar al motor
const inBounds = (lat: number, lon: number) => lat > 35.5 && lat < 39 && lon > -8 && lon < -1;

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const fromLat = num(p.get('fromLat')), fromLon = num(p.get('fromLon')), toLat = num(p.get('toLat')), toLon = num(p.get('toLon'));
  if (fromLat === null || fromLon === null || toLat === null || toLon === null || !inBounds(fromLat, fromLon) || !inBounds(toLat, toLon)) {
    return NextResponse.json({error: 'coordenadas no válidas'}, {status: 400});
  }
  const now = Date.now();
  const at = num(p.get('departAt'));
  const departAt = at !== null && at > now - 3600_000 && at < now + 30 * 86400_000 ? at : now;
  try {
    const provider = getRouteProvider();
    const r = await provider.plan({
      from: {lat: fromLat, lon: fromLon, name: p.get('fromName')?.slice(0, 120) || undefined},
      to: {lat: toLat, lon: toLon, name: p.get('toName')?.slice(0, 120) || undefined},
      departAt,
      locale: p.get('locale') === 'en' ? 'en' : 'es'
    });
    const body: RouteResponse = {...r, departAt, serverNow: now, provider: provider.id};
    return NextResponse.json(body, {headers: {'Cache-Control': 'no-store'}});
  } catch {
    return NextResponse.json({error: 'no se pudo calcular la ruta'}, {status: 502});
  }
}
