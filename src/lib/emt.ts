import fs from 'node:fs';
import path from 'node:path';
import type {Line, Stop} from './types';

const base = path.join(process.cwd(), 'data', 'emt');
const cache = new Map<string, unknown>();
/** Datos por área: data/emt/<área>/… Devuelve null si el área no tiene datos. */
function load<T>(area: string, rel: string): T {
  if (!/^[a-z]+$/.test(area)) throw new Error('Área no válida');
  const key = `${area}/${rel}`;
  if (!cache.has(key)) cache.set(key, JSON.parse(fs.readFileSync(path.join(base, area, rel), 'utf8')));
  return cache.get(key) as T;
}
export const hasEmtArea = (area: string) => /^[a-z]+$/.test(area) && fs.existsSync(path.join(base, area, 'meta.json'));

/** Cada salida es minutos*EMT_MUL + índice de combo [línea, destino]. */
export const EMT_MUL = 1024;
export interface EmtDepartures {
  dates: Record<string, number>;
  combos: [string, string][];
  services: Record<string, number[]>[];
}

export const getEmtStops = (area: string) => load<Stop[]>(area, 'stops.json');
export const getEmtLines = (area: string) => load<Line[]>(area, 'lines.json');
export const getEmtGeometry = (area: string) => load<Record<string, [number, number][][]>>(area, 'geometry.json');
export const getEmtMeta = (area: string) => load<{from: string; to: string; stops: number; lines: number; source?: string; noSchedule?: boolean}>(area, 'meta.json');
export const getEmtDepartures = (area: string) => load<EmtDepartures>(area, 'departures.json');
