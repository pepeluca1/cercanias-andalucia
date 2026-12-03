import {NextResponse} from 'next/server';
import {getLines} from '@/lib/data';

export function GET() {
  return NextResponse.json(getLines(), {
    headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}
  });
}
