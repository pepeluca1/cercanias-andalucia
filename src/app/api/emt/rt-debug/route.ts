import {NextResponse, type NextRequest} from 'next/server';
import {emtRtDebug, hasEmtRealtime} from '@/lib/emt-rt';

/** Diagnóstico del GTFS-RT de un área (`?area=cordoba`): contenido de cada feed y cuántas previsiones se casan con las líneas. */
export async function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get('area') ?? '';
  if (!(await hasEmtRealtime(area))) return NextResponse.json({error: 'Área sin tiempo real'}, {status: 404});
  return NextResponse.json(await emtRtDebug(area), {headers: {'Cache-Control': 'no-store'}});
}
