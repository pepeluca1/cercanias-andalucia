import {NextResponse} from 'next/server';
import {getMetroLines} from '@/lib/metro';

export function GET() {
  return NextResponse.json(getMetroLines(), {headers: {'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'}});
}
