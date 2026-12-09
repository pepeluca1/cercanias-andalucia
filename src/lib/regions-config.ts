import {BUS_AREAS, EMT_AREAS, METRO_AREAS, NUCLEOS} from './types';

/** Módulo sin dependencias de servidor: lo usan el mapa (cliente), el seed y el back-office. */
export type RegionMode = 'train' | 'metro' | 'emt' | 'bus';
export const REGION_MODES: RegionMode[] = ['train', 'metro', 'emt', 'bus'];

export interface MasterRow {
  id: string;
  name: string;
  defaultName: string;
  enabled: boolean;
  sortOrder: number;
}
export interface AreaLink {
  areaId: string;
  modeId: RegionMode;
  enabled: boolean;
}
type Item = {id: string; name: string};

/** Catálogo por defecto: es la única fuente de áreas, modos y combinaciones válidas (las que tienen datos). */
export const DEFAULT_MODES: Item[] = [
  {id: 'train', name: 'Cercanías'},
  {id: 'metro', name: 'Metro'},
  {id: 'emt', name: 'Urbano'},
  {id: 'bus', name: 'Metropolitano'}
];
export const DEFAULT_AREAS: Item[] = BUS_AREAS;
const SERVICE: Record<RegionMode, string[]> = {
  train: NUCLEOS.map((n) => n.id),
  metro: METRO_AREAS.map((a) => a.id),
  emt: EMT_AREAS.map((a) => a.id),
  bus: BUS_AREAS.map((a) => a.id)
};
/** ¿Hay datos de ese modo en esa área? Las combinaciones sin datos se pueden activar, pero el mapa saldrá vacío. */
export const hasData = (areaId: string, modeId: RegionMode) => SERVICE[modeId].includes(areaId);
/** Todas las combinaciones área × modo; solo las que tienen datos arrancan activas. */
export const DEFAULT_LINKS: AreaLink[] = DEFAULT_AREAS.flatMap((a) => REGION_MODES.map((modeId) => ({areaId: a.id, modeId, enabled: hasData(a.id, modeId)})));

/** Excepciones de nombre por área: en Cádiz el modo Cercanías incluye el Trambahía (tranvía) (el tranvía-tren comparte vías y horarios con Renfe). */
export const modeLabel = (modeId: string, areaId: string, name: string) => (modeId === 'train' && areaId === 'cadiz' ? 'Cercanías/Tranvía' : name);

const asRows = (list: Item[]): MasterRow[] => list.map((r, i) => ({id: r.id, name: r.name, defaultName: r.name, enabled: true, sortOrder: i}));
export const DEFAULT_AREA_ROWS = asRows(DEFAULT_AREAS);
export const DEFAULT_MODE_ROWS = asRows(DEFAULT_MODES);

/**
 * Lo que consume el mapa. `train|metro|emt|bus`: áreas activas (ordenadas) donde ese modo está activo y asociado;
 * vacío si el modo está desactivado. `modeList`: modos activos en su orden. `areaList`: áreas activas con algún modo.
 */
export interface RegionsConfig extends Record<RegionMode, Item[]> {
  modeList: {id: RegionMode; name: string}[];
  areaList: Item[];
}
export interface RegionsData {
  areas: Pick<MasterRow, 'id' | 'name' | 'enabled' | 'sortOrder'>[];
  modes: Pick<MasterRow, 'id' | 'name' | 'enabled' | 'sortOrder'>[];
  links: AreaLink[];
}

export function resolveRegions(data: RegionsData | null): RegionsConfig {
  const d = data && data.areas.length && data.modes.length ? data : {areas: DEFAULT_AREA_ROWS, modes: DEFAULT_MODE_ROWS, links: DEFAULT_LINKS};
  const validPair = new Set(DEFAULT_LINKS.map((l) => `${l.areaId}:${l.modeId}`)); // todas las combinaciones existen; qué está activo lo decide `enabled`
  const modeRows = d.modes.filter((m) => m.enabled && (REGION_MODES as string[]).includes(m.id)).sort((a, b) => a.sortOrder - b.sortOrder);
  const areaRows = d.areas.filter((a) => a.enabled && DEFAULT_AREAS.some((x) => x.id === a.id)).sort((a, b) => a.sortOrder - b.sortOrder);
  const on = new Set(d.links.filter((l) => l.enabled && validPair.has(`${l.areaId}:${l.modeId}`)).map((l) => `${l.areaId}:${l.modeId}`));
  const out: RegionsConfig = {train: [], metro: [], emt: [], bus: [], modeList: [], areaList: []};
  for (const m of modeRows) {
    out[m.id as RegionMode] = areaRows.filter((a) => on.has(`${a.id}:${m.id}`)).map((a) => ({id: a.id, name: a.name}));
    out.modeList.push({id: m.id as RegionMode, name: m.name});
  }
  out.areaList = areaRows.filter((a) => out.modeList.some((m) => out[m.id].some((x) => x.id === a.id))).map((a) => ({id: a.id, name: a.name}));
  return out;
}
