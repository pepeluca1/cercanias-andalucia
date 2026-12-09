import {NextResponse, type NextRequest} from 'next/server';
import {getTaxiStops, isTaxiArea} from '@/lib/taxis';

export async function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get('area') ?? '';
  if (!isTaxiArea(area)) return NextResponse.json({error: 'Área no válida'}, {status: 404});
  try {
    return NextResponse.json(await getTaxiStops(area), {headers: {'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'}});
  } catch (e) {
    console.error('[api] taxis', e);
    return NextResponse.json([], {status: 200, headers: {'Cache-Control': 'no-store'}});
  }
}
