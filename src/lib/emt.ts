import fs from 'node:fs';
import path from 'node:path';
import type {Line, Stop} from './types';

const root = path.join(process.cwd(), 'data', 'emt');
const cache = new Map<string, unknown>();
function load<T>(rel: string): T {
  if (!cache.has(rel)) cache.set(rel, JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')));
  return cache.get(rel) as T;
}

/** Cada salida es minutos*EMT_MUL + índice de combo [línea, destino]. */
export const EMT_MUL = 1024;
export interface EmtDepartures {
  dates: Record<string, number>;
  combos: [string, string][];
  services: Record<string, number[]>[];
}

export const getEmtStops = () => load<Stop[]>('stops.json');
export const getEmtLines = () => load<Line[]>('lines.json');
export const getEmtGeometry = () => load<Record<string, [number, number][][]>>('geometry.json');
export const getEmtMeta = () => load<{from: string; to: string; stops: number; lines: number}>('meta.json');
export const getEmtDepartures = () => load<EmtDepartures>('departures.json');
