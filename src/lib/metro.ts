import fs from 'node:fs';
import path from 'node:path';
import type {Line, Stop} from './types';

const base = path.join(process.cwd(), 'data', 'metro');
const cache = new Map<string, unknown>();
/** Datos por área: data/metro/<área>/… Devuelve null si el área no tiene datos. */
function load<T>(area: string, rel: string): T {
  if (!/^[a-z]+$/.test(area)) throw new Error('Área no válida');
  const key = `${area}/${rel}`;
  if (!cache.has(key)) cache.set(key, JSON.parse(fs.readFileSync(path.join(base, area, rel), 'utf8')));
  return cache.get(key) as T;
}
export const hasMetroArea = (area: string) => /^[a-z]+$/.test(area) && fs.existsSync(path.join(base, area, 'meta.json'));

/** dates: fecha → índice de servicio · combos: [línea, destino] · services[i][stop] = [[minutos, índice de combo]] */
export interface MetroDepartures {
  dates: Record<string, number>;
  combos: [string, string][];
  services: Record<string, ([number, number] | number)[]>[];
}

export const getMetroStops = (area: string) => load<Stop[]>(area, 'stops.json');
export const getMetroLines = (area: string) => load<Line[]>(area, 'lines.json');
export const getMetroMeta = (area: string) => load<{from: string; to: string; stops: number; lines: number}>(area, 'meta.json');
export const getMetroDepartures = (area: string) => load<MetroDepartures>(area, 'departures.json');
