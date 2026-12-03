import {NextResponse} from 'next/server';
import {getEmtGeometry} from '@/lib/emt';

/** Trazado de las líneas de la EMT: {línea: [[lon,lat]…][]}. Se pide solo cuando se elige una línea. */
export function GET() {
  return NextResponse.json(getEmtGeometry(), {headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}});
}
