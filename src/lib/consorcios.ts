import fs from 'node:fs';
import path from 'node:path';

const root = path.join(process.cwd(), 'data', 'consorcios');
const cache = new Map<string, unknown>();
function load<T>(rel: string): T {
  if (!cache.has(rel)) cache.set(rel, JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')));
  return cache.get(rel) as T;
}

export interface BusStop {
  id: string;
  name: string;
  lat: number;
  lon: number;
  area: string;
  lines: string[];
}
export interface BusLine {
  key: string;
  area: string;
  label: string;
  name: string;
  color: string;
  terminals: [string, string];
}
export interface BusMeta {
  from: string;
  to: string;
  stops: number;
  lines: number;
  areas: {id: string; name: string}[];
}
/** services: [máscara lun=bit0…dom=bit6, inicio AAAAMMDD, fin AAAAMMDD, fechas extra AAAAMMDD[]] */
export interface AreaData {
  lines: string[];
  dests: string[];
  services: [number, number, number, number[]][];
  /** [índice de línea, índice de servicio, índice de destino] */
  trips: [number, number, number][];
  /** stop_id → [[minutos de salida, índice de viaje]] */
  deps: Record<string, [number, number][]>;
}

export const getBusStops = () => load<BusStop[]>('stops.json');
export const getBusLines = () => load<BusLine[]>('lines.json');
export const getBusMeta = () => load<BusMeta>('meta.json');
export const getAreaData = (area: string) => load<AreaData>(`areas/${area}.json`);
export const getAreaGeometry = (area: string) => load<Record<string, [number, number][][]>>(`geometry/${area}.json`);

export const AREA_IDS = ['sevilla', 'cadiz', 'granada', 'malaga', 'gibraltar', 'almeria', 'jaen', 'cordoba', 'huelva'];

/** ¿Circula el servicio ese día? date = 'YYYY-MM-DD'. Las excepciones del GTFS solo añaden servicio. */
export function serviceRuns(s: AreaData['services'][number], date: string): boolean {
  const n = Number(date.replaceAll('-', ''));
  if (s[3].includes(n)) return true;
  if (n < s[1] || n > s[2]) return false;
  const [y, m, d] = date.split('-').map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // lunes = 0
  return ((s[0] >> dow) & 1) === 1;
}
