// Constantes y tipos de la carga de taxis, seguros para componentes de cliente (sin base de datos).
export const MAX_TAXI_STOPS = 3000;
export const MAX_TAXI_CHARS = 900_000; // las acciones de servidor de Next admiten 1 MB por defecto

export type TaxiRow = {id: number; name: string | null; lat: number; lon: number};

export type TaxiOptions = {
  /** Propiedad con el nombre (admite rutas con puntos: «tags.name»). Vacío = detección automática. */
  nameField?: string;
  /** Propiedad con el identificador de origen. Vacío = id de la feature. */
  idField?: string;
  /** Propiedades con latitud/longitud (o X/Y si el CRS es UTM). Vacío = geometría o campos habituales. */
  latField?: string;
  lonField?: string;
  /** Código EPSG de las coordenadas (4326, 25829, 25830…). Vacío = el `crs` del fichero o WGS84. */
  crs?: string;
};

export const TAXI_CRS = [
  {code: '', label: 'Automático (según el fichero; WGS84 si no lo indica)'},
  {code: '4326', label: 'WGS84 · EPSG:4326 (grados)'},
  {code: '25829', label: 'ETRS89 UTM 29N · EPSG:25829'},
  {code: '25830', label: 'ETRS89 UTM 30N · EPSG:25830'},
  {code: '25831', label: 'ETRS89 UTM 31N · EPSG:25831'}
];
