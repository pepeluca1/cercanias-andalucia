import fs from 'node:fs';
import path from 'node:path';
import type {NucleoId, Line, Stop} from './types';

/** [minutos desde medianoche, línea, destino, trip_id] */
export type DepRow = [number, string, string, string];
export type DepIndex = Record<string, Record<string, DepRow[]>>;

const root = path.join(process.cwd(), 'data');
const cache = new Map<string, unknown>();

function load<T>(rel: string): T {
  if (!cache.has(rel)) cache.set(rel, JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')));
  return cache.get(rel) as T;
}

export const getStops = () => load<Stop[]>('stops.json');
export const getLines = () => load<Line[]>('lines.json');
export const getMeta = () => load<{from: string; to: string; stops: number; lines: number}>('meta.json');
export const getDepartures = (n: NucleoId) => load<DepIndex>(`departures/${n}.json`);
