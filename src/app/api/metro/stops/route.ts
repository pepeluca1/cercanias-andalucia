import {NextResponse, type NextRequest} from 'next/server';
import {getMetroStops, hasMetroArea} from '@/lib/metro';

export function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get('area') ?? 'malaga';
  if (!hasMetroArea(area)) return NextResponse.json({error: 'Área sin datos'}, {status: 404});
  return NextResponse.json(getMetroStops(area), {headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}});
}
