import {NextResponse, type NextRequest} from 'next/server';
import {getEmtAlerts, hasEmtRealtime} from '@/lib/emt-rt';

/** Avisos de servicio de los autobuses urbanos con GTFS-RT (`?area=cordoba&lang=es`). */
export async function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get('area') ?? '';
  const lang = req.nextUrl.searchParams.get('lang') ?? 'es';
  if (!(await hasEmtRealtime(area))) return NextResponse.json({ok: false, alerts: []}, {status: 404});
  const snap = await getEmtAlerts(area, lang);
  return NextResponse.json(snap, {headers: {'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120'}});
}
