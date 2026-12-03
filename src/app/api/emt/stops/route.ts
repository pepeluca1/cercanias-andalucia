import {NextResponse} from 'next/server';
import {getEmtStops} from '@/lib/emt';

export function GET() {
  return NextResponse.json(getEmtStops(), {headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}});
}
