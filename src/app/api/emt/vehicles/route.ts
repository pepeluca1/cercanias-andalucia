import {NextResponse, type NextRequest} from 'next/server';
import {getEmtLines} from '@/lib/emt';
import {getEmtVehicles} from '@/lib/emt-rt';
import {getRtUrls} from '@/lib/rt-admin';

/**
 * Posición en tiempo real de los autobuses urbanos (`?area=`): GTFS-RT con las URLs del back-office; en Málaga, si no hay, el CSV del Ayuntamiento.
 * EMT de Málaga:
 * Fuente: CSV de datos abiertos del Ayuntamiento de Málaga (se actualiza cada minuto, CC BY 4.0).
 * Columnas: codBus, codLinea, sentido, lon, lat, codParIni, last_update.
 */
const URL = 'https://datosabiertos.malaga.eu/recursos/transporte/EMT/EMTlineasUbicaciones/lineasyubicaciones.csv';
const TTL = 20_000;
const STALE = 5 * 60_000;

interface Vehicle {
  id: string;
  lat: number;
  lon: number;
  bearing: number | null;
  line: string;
  dest: string;
  nucleo: string;
}
let cached: {at: number; vehicles: Vehicle[]} | null = null;
let inflight: Promise<void> | null = null;

function splitCsv(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === sep && !q) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const num = (s: string | undefined) => {
  const n = Number((s ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

export function parseVehicles(text: string): Vehicle[] {
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (rows.length < 2) return [];
  const sep = [';', ',', '\t'].map((s) => [s, rows[0].split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const head = splitCsv(rows[0], sep).map((h) => h.toLowerCase());
  const col = (n: string) => head.indexOf(n.toLowerCase());
  const [iBus, iLine, iLon, iLat] = [col('codBus'), col('codLinea'), col('lon'), col('lat')];
  if (iLine < 0 || iLon < 0 || iLat < 0) return [];
  const byName = new Map(getEmtLines('malaga').map((l) => [l.name.toLowerCase(), l]));
  const out: Vehicle[] = [];
  for (const r of rows.slice(1)) {
    const c = splitCsv(r, sep);
    const raw = (c[iLine] ?? '').trim();
    const key = /^\d+$/.test(raw) ? String(Number(raw)) : raw.toLowerCase();
    const line = byName.get(key);
    const lat = num(c[iLat]);
    const lon = num(c[iLon]);
    if (!line || Number.isNaN(lat) || Number.isNaN(lon)) continue;
    // El sentido del CSV no está verificado contra el GTFS: no se muestra destino.
    out.push({id: c[iBus] || `${raw}-${out.length}`, lat, lon, bearing: null, line: line.key, dest: '', nucleo: 'malaga'});
  }
  return out;
}

async function refresh() {
  try {
    const res = await fetch(URL, {signal: AbortSignal.timeout(8000), cache: 'no-store'});
    if (!res.ok) throw new Error(String(res.status));
    cached = {at: Date.now(), vehicles: parseVehicles(await res.text())};
  } catch {
    /* se conservan los últimos datos buenos */
  }
}

export async function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get('area') ?? 'malaga';
  // Con URL de posiciones GTFS-RT configurada en el back-office se usa esa; Málaga, si no, el CSV de datos abiertos.
  if ((await getRtUrls(area)).vehicles) return NextResponse.json(await getEmtVehicles(area), {headers: {'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30'}});
  if (area !== 'malaga') return NextResponse.json({ok: false, updatedAt: null, vehicles: []}, {status: 404});
  if (!cached || Date.now() - cached.at > TTL) {
    inflight ??= refresh().finally(() => (inflight = null));
    await inflight;
  }
  const ok = !!cached && Date.now() - cached.at < STALE;
  return NextResponse.json({ok, updatedAt: cached ? new Date(cached.at).toISOString() : null, vehicles: ok ? cached!.vehicles : []}, {headers: {'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30'}});
}
