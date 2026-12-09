/** Ajustes del mapa editables desde el back-office. Sin dependencias de servidor: lo usan el mapa, el admin y la carga. */
export const ZOOM_MIN = 3;
export const ZOOM_MAX = 18;
export const DEFAULT_LOCATE_ZOOM = 12;
export const DEFAULT_STOP_ZOOM = 15;

export interface MapSettings {
  /** Zoom al pulsar el icono de posicionamiento. */
  locateZoom: number;
  /** Zoom al elegir una parada desde «Cerca de ti» o el buscador. */
  stopZoom: number;
  /** Zoom al elegir un área. Sin entrada = automático (se encuadran todas sus paradas). */
  areaZoom: Record<string, number>;
}
export const DEFAULT_MAP_SETTINGS: MapSettings = {locateZoom: DEFAULT_LOCATE_ZOOM, stopZoom: DEFAULT_STOP_ZOOM, areaZoom: {}};

export const clampZoom = (n: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(n * 2) / 2));
const isZoom = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Convierte lo guardado en la base de datos en ajustes válidos: lo que falte o sea absurdo vuelve al valor por defecto. */
export function resolveMapSettings(raw: unknown): MapSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as {locateZoom?: unknown; stopZoom?: unknown; areaZoom?: unknown};
  const areaZoom: Record<string, number> = {};
  if (r.areaZoom && typeof r.areaZoom === 'object') {
    for (const [k, v] of Object.entries(r.areaZoom as Record<string, unknown>)) if (isZoom(v)) areaZoom[k] = clampZoom(v);
  }
  return {locateZoom: isZoom(r.locateZoom) ? clampZoom(r.locateZoom) : DEFAULT_LOCATE_ZOOM, stopZoom: isZoom(r.stopZoom) ? clampZoom(r.stopZoom) : DEFAULT_STOP_ZOOM, areaZoom};
}
