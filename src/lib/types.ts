export type NucleoId = 'sevilla' | 'cadiz' | 'malaga';

export interface Stop {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** wheelchair_boarding del GTFS: 1 accesible, 2 no accesible, 0 sin dato */
  wc: number;
  nucleo: string;
  lines: string[];
  /** 'bus' = parada de la Red de Consorcios; sin valor = estación de Cercanías */
  kind?: 'bus' | 'metro' | 'emt';
}

export interface Line {
  key: string;
  nucleo: string;
  name: string;
  longName?: string;
  kind?: 'bus' | 'metro' | 'emt';
  color: string;
  geometry: [number, number][][];
  stops: string[];
  terminals: [string, string];
}

export interface Departure {
  minutes: number;
  /** Hora prevista (con retraso si hay tiempo real). */
  time: string;
  /** Hora del horario teórico. */
  scheduled: string;
  line: string;
  dest: string;
  /** Retraso en minutos (solo con tiempo real). */
  delay: number;
  realtime: boolean;
  cancelled: boolean;
}

export interface DeparturesResponse {
  stopId: string;
  date: string;
  now: string;
  source: 'realtime' | 'schedule';
  realtimeOk: boolean;
  realtimeAt: string | null;
  feedFrom: string;
  feedTo: string;
  inRange: boolean;
  /** Sin horario propio (la empresa no publica datos abiertos): se remite a su web oficial. */
  noSchedule?: {url: string};
  departures: Departure[];
}

export const NUCLEOS: {id: NucleoId; name: string; ref: string}[] = [
  {id: 'sevilla', name: 'Sevilla', ref: 'Sevilla-Santa Justa'},
  {id: 'cadiz', name: 'Cádiz', ref: 'Cádiz'},
  {id: 'malaga', name: 'Málaga', ref: 'Málaga-Centro Alameda'}
];

export const BUS_AREAS: {id: string; name: string}[] = [
  {id: 'sevilla', name: 'Sevilla'},
  {id: 'cadiz', name: 'Bahía de Cádiz'},
  {id: 'granada', name: 'Granada'},
  {id: 'malaga', name: 'Málaga'},
  {id: 'gibraltar', name: 'Campo de Gibraltar'},
  {id: 'almeria', name: 'Almería'},
  {id: 'jaen', name: 'Jaén'},
  {id: 'cordoba', name: 'Córdoba'},
  {id: 'huelva', name: 'Costa de Huelva'}
];

/** Áreas con datos de metro y de urbano (hay una carpeta data/<modo>/<área>). */
export const METRO_AREAS: {id: string; name: string}[] = [
  {id: 'sevilla', name: 'Sevilla'},
  {id: 'granada', name: 'Granada'},
  {id: 'malaga', name: 'Málaga'}
];
export const EMT_AREAS: {id: string; name: string}[] = [
  {id: 'sevilla', name: 'Sevilla'},
  {id: 'malaga', name: 'Málaga'},
  {id: 'cadiz', name: 'Cádiz'},
  {id: 'cordoba', name: 'Córdoba'}
];
