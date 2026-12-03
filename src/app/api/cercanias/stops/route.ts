import {NextResponse} from 'next/server';
import {getStops} from '@/lib/data';

export function GET() {
  return NextResponse.json(getStops(), {
    headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}
  });
}
