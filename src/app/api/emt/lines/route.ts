import {NextResponse} from 'next/server';
import {getEmtLines} from '@/lib/emt';

export function GET() {
  return NextResponse.json(getEmtLines(), {headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}});
}
