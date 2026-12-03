import {NextResponse} from 'next/server';
import {getBusStops} from '@/lib/consorcios';

export function GET() {
  return NextResponse.json(getBusStops(), {headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}});
}
