// Tiempo real (GTFS-RT) de los autobuses urbanos: tipos y valores por defecto. Sin dependencias de servidor.
export type RtUrls = {vehicles: string; trips: string; alerts: string};
export type RtKind = keyof RtUrls;
export const RT_KINDS: {id: RtKind; label: string; hint: string}[] = [
  {id: 'vehicles', label: 'Posiciones de vehículos', hint: 'VehiclePositions: autobuses en el mapa'},
  {id: 'trips', label: 'Actualizaciones de viaje', hint: 'TripUpdates: retrasos en las salidas de cada parada'},
  {id: 'alerts', label: 'Avisos', hint: 'Alerts: avisos de servicio'}
];

/** Valores de partida (si el área no tiene fila en el back-office). Una URL vacía = ese feed desactivado. */
export const DEFAULT_RT: Record<string, RtUrls> = {
  cordoba: {
    vehicles: 'https://api.aucorsa.es/GTFSRTapi/api/vehicleposition',
    trips: 'https://api.aucorsa.es/GTFSRTapi/api/tripupdate',
    alerts: 'https://api.aucorsa.es/GTFSRTapi/api/alert'
  },
  malaga: {
    vehicles: 'https://gtfs.emtmalaga.es/GTFSRTapi/api/vehicleposition',
    trips: 'https://gtfs.emtmalaga.es/GTFSRTapi/api/tripupdate',
    alerts: 'http://gtfs.emtmalaga.es/GTFSRTapi/api/alert'
  }
};
export const EMPTY_RT: RtUrls = {vehicles: '', trips: '', alerts: ''};
export const hasAnyRt = (u: RtUrls) => !!(u.vehicles || u.trips || u.alerts);

/** Comprueba una URL de feed: http(s) de un dominio público (sin IP, localhost ni redes internas). Devuelve el error o null. */
export function rtUrlError(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.length > 500) return 'La URL admite 500 caracteres como máximo.';
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return 'La URL no es válida.';
  }
  const h = u.hostname.toLowerCase();
  if (!/^https?:$/.test(u.protocol)) return 'Solo se admiten URLs http o https.';
  if (u.username || u.password) return 'La URL no puede llevar usuario ni contraseña.';
  if (h === 'localhost' || !h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h.endsWith('.local') || h.endsWith('.internal')) return 'Usa un dominio público (no direcciones IP ni internas).';
  return null;
}
