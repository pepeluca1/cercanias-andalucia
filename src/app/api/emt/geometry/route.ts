import {NextResponse, type NextRequest} from 'next/server';
import {getEmtGeometry, hasEmtArea} from '@/lib/emt';

/** Trazado de las líneas de la EMT: {línea: [[lon,lat]…][]}. Se pide solo cuando se elige una línea. */
export function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get('area') ?? 'malaga';
  if (!hasEmtArea(area)) return NextResponse.json({error: 'Área sin datos'}, {status: 404});
  return NextResponse.json(getEmtGeometry(area), {headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}});
}
