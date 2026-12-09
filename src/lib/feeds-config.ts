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
  /** Argumentos extra del conversor (el genérico recibe área y prefijo). */
  args?: string[];
  /** URL directa si el feed no se descarga del NAP. */
  defaultSourceUrl: string | null;
  /** Cómo se genera la red de horarios del planificador (data/routing) a partir del mismo GTFS. */
  routing: {feed: string; kind: 'renfe' | 'consorcios' | 'generic'; source: 'renfe' | 'metro' | 'emt' | 'consorcio'; area?: string};
}

const generic = (area: string, prefix: 'metro' | 'emt', color?: string) => ['--area', area, '--prefix', prefix, ...(color ? ['--color', color] : [])];
export const FEED_DEFS: FeedDef[] = [
  {key: 'renfe-cercanias', name: 'Renfe Cercanías', credit: 'Renfe Cercanías', converter: 'build_gtfs.py', out: '.', only: ['stops.json', 'lines.json', 'meta.json', 'departures'], defaultSourceUrl: null, routing: {feed: 'cercanias', kind: 'renfe', source: 'renfe'}},
  {key: 'metro-malaga', name: 'Metro de Málaga', credit: 'Metro de Málaga', converter: 'build_metro_malaga.py', out: 'metro/malaga', only: null, defaultSourceUrl: 'https://metromalaga.es/GTFS/GTFS_METRO_MALAGA.zip', routing: {feed: 'metro-malaga', kind: 'generic', source: 'metro', area: 'malaga'}},
  {key: 'metro-sevilla', name: 'Metro de Sevilla', credit: 'Metro de Sevilla', converter: 'build_gtfs_generic.py', args: generic('sevilla', 'metro', '3d8b37'), out: 'metro/sevilla', only: null, defaultSourceUrl: null, routing: {feed: 'metro-sevilla', kind: 'generic', source: 'metro', area: 'sevilla'}},
  {key: 'metro-granada', name: 'Metro de Granada', credit: 'Metro de Granada', converter: 'build_gtfs_generic.py', args: generic('granada', 'metro', '2e7d32'), out: 'metro/granada', only: null, defaultSourceUrl: null, routing: {feed: 'metro-granada', kind: 'generic', source: 'metro', area: 'granada'}},
  {key: 'emt-malaga', name: 'EMT Málaga (urbano)', credit: 'EMT de Málaga', converter: 'build_emt_malaga.py', out: 'emt/malaga', only: null, defaultSourceUrl: 'https://datosabiertos.malaga.eu/recursos/transporte/EMT/lineasYHorarios/google_transit.zip', routing: {feed: 'emt-malaga', kind: 'generic', source: 'emt', area: 'malaga'}},
  {key: 'tussam-sevilla', name: 'TUSSAM Sevilla (urbano)', credit: 'TUSSAM', converter: 'build_gtfs_generic.py', args: generic('sevilla', 'emt'), out: 'emt/sevilla', only: null, defaultSourceUrl: null, routing: {feed: 'tussam-sevilla', kind: 'generic', source: 'emt', area: 'sevilla'}},
  {key: 'aucorsa-cordoba', name: 'AUCORSA Córdoba (urbano)', credit: 'AUCORSA', converter: 'build_gtfs_generic.py', args: generic('cordoba', 'emt'), out: 'emt/cordoba', only: null, defaultSourceUrl: null, routing: {feed: 'aucorsa-cordoba', kind: 'generic', source: 'emt', area: 'cordoba'}},
  {key: 'consorcios', name: 'Consorcios de Transporte de Andalucía', credit: 'Consorcios de Transporte de Andalucía', converter: 'build_consorcios.py', out: 'consorcios', only: null, defaultSourceUrl: null, routing: {feed: 'consorcios', kind: 'consorcios', source: 'consorcio'}}
];
export const FEED_KEYS = FEED_DEFS.map((f) => f.key);

/** Enlace oficial que exige la licencia de datos del NAP. */
export const MITRAMS_URL = 'https://www.transportes.gob.es/';
