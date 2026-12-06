/** Fuentes de datos conocidas. Módulo sin dependencias de servidor (lo usan el script de importación, el back-office y el pie). */
export interface FeedDef {
  key: string;
  name: string;
  /** Nombre corto para el pie de página. */
  credit: string;
  /** Script de conversión (Python) y carpeta de salida dentro de `data/`. */
  converter: string;
  out: string;
  /** Qué se copia de la salida a `data/<out>` (null = todo). El de Cercanías comparte carpeta con el resto. */
  only: string[] | null;
  /** URL directa si el feed no se descarga del NAP. */
  defaultSourceUrl: string | null;
}

export const FEED_DEFS: FeedDef[] = [
  {key: 'renfe-cercanias', name: 'Renfe Cercanías', credit: 'Renfe Cercanías', converter: 'build_gtfs.py', out: '.', only: ['stops.json', 'lines.json', 'meta.json', 'departures'], defaultSourceUrl: null},
  {key: 'metro-malaga', name: 'Metro de Málaga', credit: 'Metro de Málaga', converter: 'build_metro_malaga.py', out: 'metro', only: null, defaultSourceUrl: 'https://metromalaga.es/GTFS/GTFS_METRO_MALAGA.zip'},
  {key: 'emt-malaga', name: 'EMT Málaga (urbano)', credit: 'EMT de Málaga', converter: 'build_emt_malaga.py', out: 'emt', only: null, defaultSourceUrl: 'https://datosabiertos.malaga.eu/recursos/transporte/EMT/lineasYHorarios/google_transit.zip'},
  {key: 'consorcios', name: 'Consorcios de Transporte de Andalucía', credit: 'Consorcios de Transporte de Andalucía', converter: 'build_consorcios.py', out: 'consorcios', only: null, defaultSourceUrl: null}
];
export const FEED_KEYS = FEED_DEFS.map((f) => f.key);

/** Enlace oficial que exige la licencia de datos del NAP. */
export const MITRAMS_URL = 'https://www.transportes.gob.es/';
