import {NextResponse, type NextRequest} from 'next/server';
import {AREA_IDS, getAreaGeometry, getBusLines} from '@/lib/consorcios';

/** Sin parámetros: metadatos de todas las líneas. Con ?area=sevilla: los trazados de esa área. */
export function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get('area');
  const headers = {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'};
  if (area) {
    if (!AREA_IDS.includes(area)) return NextResponse.json({error: 'Área no válida'}, {status: 400});
    return NextResponse.json(getAreaGeometry(area), {headers});
  }
  return NextResponse.json(getBusLines(), {headers});
}
