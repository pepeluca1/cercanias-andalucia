import fs from 'node:fs';
import path from 'node:path';
import type {Line, Stop} from './types';

const root = path.join(process.cwd(), 'data', 'metro');
const cache = new Map<string, unknown>();
function load<T>(rel: string): T {
  if (!cache.has(rel)) cache.set(rel, JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')));
  return cache.get(rel) as T;
}

/** dates: fecha → índice de servicio · combos: [línea, destino] · services[i][stop] = [[minutos, índice de combo]] */
export interface MetroDepartures {
  dates: Record<string, number>;
  combos: [string, string][];
  services: Record<string, [number, number][]>[];
}

export const getMetroStops = () => load<Stop[]>('stops.json');
export const getMetroLines = () => load<Line[]>('lines.json');
export const getMetroMeta = () => load<{from: string; to: string; stops: number; lines: number}>('meta.json');
export const getMetroDepartures = () => load<MetroDepartures>('departures.json');
