/** Contrato común de «Cómo llegar». Cualquier motor (demo, MOTIS, planificador propio) devuelve esta forma. */
export type Place = {name: string; lat: number; lon: number; stopId?: string; source?: string};

export type Leg = {
  mode: 'walk' | 'transit' | 'bike';
  from: Place;
  to: Place;
  seconds: number;
  distanceM: number;
  departureAt: number; // ms epoch
  arrivalAt: number;
  geometry: [number, number][] | null; // [lon, lat]
  // Solo transporte
  source?: string; // operador: renfe | metro | emt | consorcio…
  routes?: string[];
  headsign?: string;
  color?: string;
  stopCount?: number;
  waitSeconds?: number;
};

export type Journey = {
  id: string;
  legs: Leg[];
  totalSeconds: number;
  departureAt: number;
  arrivalAt: number;
  walkSeconds: number;
  transfers: number;
};

export type RouteQuery = {
  from: {lat: number; lon: number; name?: string};
  to: {lat: number; lon: number; name?: string};
  departAt: number; // ms epoch
  locale: string;
};

export type RouteResponse = {
  journeys: Journey[];
  walkOnly: boolean;
  recommendedId: string | null;
  departAt: number;
  serverNow: number;
  provider: string; // 'mock' | 'motis' | …
};

export interface RouteProvider {
  readonly id: string;
  plan(q: RouteQuery): Promise<Omit<RouteResponse, 'departAt' | 'serverNow' | 'provider'>>;
}
