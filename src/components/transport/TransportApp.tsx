'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {Accessibility, BusFront, Route as RouteIcon, ChevronDown, ChevronRight, TramFront, Crosshair, TriangleAlert, MapIcon, MapPin, Search, X, Navigation, Star, TrainFront, Car, Radio} from 'lucide-react';
import type {Map as MLMap, GeoJSONSource} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {MAP_STYLE} from '@/config/site';
import {NUCLEOS, type DeparturesResponse, type Line, type NucleoId, type Stop} from '@/lib/types';
import {distanceM, formatDistance, normalize, textOn} from '@/lib/geo';
import {modeLabel, type RegionsConfig} from '@/lib/regions-config';
import {DEFAULT_MAP_SETTINGS, type MapSettings} from '@/lib/map-settings';
import type {Journey} from '@/lib/routing/types';
import JourneyPlanner from './JourneyPlanner';


/** Icono de estación: círculo verde Junta de Andalucía con tren blanco (64×64 px, se muestra a 32 con pixelRatio 2). */
const JUNTA_GREEN = '#00843D';
function stationIcon(): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(32, 32, 29, 0, Math.PI * 2);
  g.fillStyle = JUNTA_GREEN;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(19, 14, 26, 29, 7);
  g.fill();
  g.fillStyle = JUNTA_GREEN;
  g.beginPath();
  g.roundRect(23, 19, 18, 10, 3);
  g.fill();
  for (const x of [26.5, 37.5]) {
    g.beginPath();
    g.arc(x, 36, 2.4, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(24, 50);
  g.lineTo(28, 43);
  g.moveTo(40, 50);
  g.lineTo(36, 43);
  g.stroke();
  return g.getImageData(0, 0, 64, 64);
}

/** Icono de parada de autobús: círculo azul con autobús blanco. */
const TAXI_YELLOW = '#f5b800';
function taxiIcon(): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.scale(64 / 48, 64 / 48);
  g.beginPath();
  g.arc(24, 24, 21.5, 0, Math.PI * 2);
  g.fillStyle = TAXI_YELLOW;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#16202c';
  g.font = 'bold 28px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('T', 24, 26);
  return g.getImageData(0, 0, 64, 64);
}

function userIcon(): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.scale(64 / 48, 64 / 48);
  g.beginPath();
  g.arc(24, 24, 22, 0, Math.PI * 2);
  g.fillStyle = 'rgba(29,94,179,0.18)';
  g.fill();
  g.beginPath();
  g.arc(24, 24, 11.5, 0, Math.PI * 2);
  g.fillStyle = '#1d5eb3';
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = '#ffffff';
  g.stroke();
  return g.getImageData(0, 0, 64, 64);
}

function busIcon(): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 64; // mismo tamaño base que el icono de tren
  const g = c.getContext('2d')!;
  g.scale(64 / 48, 64 / 48);
  g.beginPath();
  g.arc(24, 24, 21.5, 0, Math.PI * 2);
  g.fillStyle = JUNTA_GREEN;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(14, 11, 20, 22, 4);
  g.fill();
  g.fillStyle = JUNTA_GREEN;
  g.beginPath();
  g.roundRect(17, 14.5, 14, 8, 2);
  g.fill();
  for (const x of [19.5, 28.5]) {
    g.beginPath();
    g.arc(x, 28, 1.9, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ffffff';
  g.fillRect(16.5, 33, 4, 4.5);
  g.fillRect(27.5, 33, 4, 4.5);
  return g.getImageData(0, 0, 64, 64);
}

/** Icono de metro: círculo verde Junta con una «M» blanca. */
function metroIcon(): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(32, 32, 29, 0, Math.PI * 2);
  g.fillStyle = JUNTA_GREEN;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = 'bold 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('M', 32, 34);
  return g.getImageData(0, 0, 64, 64);
}

const DEFAULT_NUCLEO: NucleoId = 'sevilla';
type Mode = 'train' | 'metro' | 'bus' | 'emt';

function LineBadge({line, lines}: {line: string; lines: Line[]}) {
  const l = lines.find((x) => x.key === line);
  const bg = l?.color ?? '#555555';
  return (
    <span className="inline-flex min-w-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md px-1.5 py-0.5 font-mono text-xs font-bold" style={{background: bg, color: textOn(bg)}}>
      {l?.name ?? line.split('-')[1]}
    </span>
  );
}

function useDepartures(stopId: string | null, limit: number, kind?: 'bus' | 'metro' | 'emt', area?: string) {
  const [data, setData] = useState<DeparturesResponse | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  useEffect(() => {
    if (!stopId) return;
    let cancelled = false;
    const load = () => {
      fetch(`/api/${kind === 'bus' ? 'consorcios' : kind === 'metro' ? 'metro' : kind === 'emt' ? 'emt' : 'cercanias'}/stops/${stopId}/departures?limit=${limit}${kind === 'metro' || kind === 'emt' ? `&area=${area ?? 'malaga'}` : ''}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: DeparturesResponse) => !cancelled && (setData(d), setState('idle')))
        .catch(() => !cancelled && setState('error'));
    };
    setState('loading');
    setData(null);
    load();
    const t = setInterval(load, 30000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [stopId, limit, kind]);
  return {data, state};
}

function DepartureRows({data, lines, lineFilter}: {data: DeparturesResponse; lines: Line[]; lineFilter?: string | null}) {
  const t = useTranslations('Stop');
  const rows = lineFilter ? data.departures.filter((d) => d.line === lineFilter) : data.departures;
  if (data.noSchedule) {
    return (
      <p className="text-sm text-muted">
        {t('noSchedule')}{' '}
        {data.noSchedule.url && (
          <a href={data.noSchedule.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline">
            {t('officialSite')}
          </a>
        )}
      </p>
    );
  }
  if (!data.inRange) return <p className="text-sm text-muted">{t('outOfRange', {to: data.feedTo.split('-').reverse().join('/')})}</p>;
  if (!rows.length) return <p className="text-sm text-muted">{t('empty')}</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((d, i) => (
        <li key={i} className={`flex items-center gap-3 py-2 ${d.cancelled ? 'opacity-60' : ''}`}>
          <LineBadge line={d.line} lines={lines} />
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-sm ${d.cancelled ? 'line-through' : ''}`}>{t('towards', {dest: d.dest})}</span>
            {d.cancelled && <span className="block text-xs font-semibold text-transport">{t('cancelled')}</span>}
            {!d.cancelled && d.realtime && d.delay >= 2 && <span className="block text-xs font-semibold text-amber-700">{t('delayed', {count: d.delay})}</span>}
            {!d.cancelled && d.realtime && d.delay < 2 && <span className="block text-xs font-semibold text-emerald-700">{t('onTime')}</span>}
          </span>
          <span className="text-right">
            <span className={`block font-mono text-sm font-semibold ${d.delay >= 2 && !d.cancelled ? 'text-amber-700' : ''}`}>{d.time}</span>
            {d.delay >= 2 && !d.cancelled && <span className="block font-mono text-[11px] text-muted line-through">{d.scheduled}</span>}
            <span className="block font-mono text-[11px] text-muted">{d.cancelled ? '' : d.minutes === 0 ? t('now') : t('inMinutes', {count: d.minutes})}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function StopPanel({stop, lines, onClose, lineFilter}: {stop: Stop; lines: Line[]; onClose: () => void; lineFilter: string | null}) {
  const t = useTranslations('Stop');
  const m = useTranslations('Map');
  const {data, state} = useDepartures(stop.id, 8, stop.kind, stop.nucleo);
  return (
    <section aria-label={stop.name} className="rounded-2xl border border-border bg-surface p-4 shadow-lg md:h-full md:overflow-y-auto md:rounded-none md:border-0 md:border-r md:p-5 md:shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold leading-tight">{stop.name}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {stop.lines.map((k) => (
              <LineBadge key={k} line={k} lines={lines} />
            ))}
            {stop.wc === 1 && (
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <Accessibility size={14} aria-hidden /> {t('accessible')}
              </span>
            )}
            {stop.wc === 2 && <span className="text-xs text-muted">{t('notAccessible')}</span>}
          </div>
        </div>
        <button onClick={onClose} aria-label={m('close')} className="shrink-0 rounded-lg border border-border p-1.5 text-muted hover:bg-border/50">
          <X size={18} />
        </button>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">{t('nextDepartures')}</h3>
        {data?.realtimeOk ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" aria-hidden /> {t('realtimeBadge')}
          </span>
        ) : (
          <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">{t('scheduleBadge')}</span>
        )}
      </div>
      <div className="mt-1 max-h-[38dvh] overflow-y-auto md:max-h-none md:overflow-visible">
        {state === 'loading' && !data && <p className="py-3 text-sm text-muted">{t('loading')}</p>}
        {state === 'error' && !data && <p className="py-3 text-sm text-muted">{t('error')}</p>}
        {data && <DepartureRows data={data} lines={lines} lineFilter={lineFilter} />}
      </div>
      <p className="mt-2 text-[11px] text-muted">{data?.realtimeOk ? t('realtimeNote') : stop.kind === 'bus' ? t('busNote') : stop.kind === 'metro' ? t('metroNote') : stop.kind === 'emt' ? t(stop.nucleo === 'malaga' ? 'emtLiveNote' : stop.nucleo === 'cadiz' ? 'emtOsmNote' : 'emtNote') : t('scheduleNote')}</p>
    </section>
  );
}

function NearbyItem({stop, dist, lines, onPick}: {stop: Stop; dist: number; lines: Line[]; onPick: (s: Stop) => void}) {
  const t = useTranslations('Nearby');
  const st = useTranslations('Stop');
  const {data} = useDepartures(stop.id, 3, stop.kind, stop.nucleo);
  return (
    <li>
      {/* Toda la tarjeta es el botón: nombre, distancia y salidas abren la parada en el mapa */}
      <button onClick={() => onPick(stop)} className="block w-full rounded-xl border border-border bg-surface p-3 text-left transition hover:border-brand/40 hover:bg-paper active:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold">{stop.name}</span>
        <span className="flex shrink-0 items-center gap-1 font-mono text-xs text-muted">
          {formatDistance(dist)}
          <ChevronRight size={16} aria-hidden className="text-brand" />
        </span>
      </span>
      <span className="mt-2 block space-y-1">
        {data && !data.noSchedule && data.departures.length === 0 && <span className="block text-xs text-muted">{t('noDepartures')}</span>}
        {data?.departures.map((d, i) => (
          <span key={i} className="flex items-center gap-2 text-sm">
            <LineBadge line={d.line} lines={lines} />
            <span className="min-w-0 flex-1 truncate text-muted">{st('towards', {dest: d.dest})}</span>
            <span className={`font-mono text-xs ${d.cancelled ? 'line-through' : d.delay >= 2 ? 'text-amber-700' : ''}`}>{d.time}</span>
          </span>
        ))}
      </span>
      </button>
    </li>
  );
}

/** `regions`: zonas activas por modo, ya ordenadas y con su nombre (se gestionan desde el back-office). */
export default function TransportApp({regions: cfg, mapSettings = DEFAULT_MAP_SETTINGS, rtAreas = []}: {regions: RegionsConfig; mapSettings?: MapSettings; rtAreas?: string[]}) {
  const t = useTranslations('Map');
  const locale = useLocale();
  const nt = useTranslations('Nearby');
  const rt = useTranslations('Route');
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [taxiStops, setTaxiStops] = useState<{id: number; name: string | null; lat: number; lon: number}[]>([]);
  const [showTaxis, setShowTaxis] = useState(false);
  // «En vivo»: posiciones de trenes y autobuses en tiempo real; siempre arranca desactivado
  const [live, setLive] = useState(false);
  const toggleLive = () => setLive((v) => !v);
  const [taxiSel, setTaxiSel] = useState<{id: number; name: string | null; lat: number; lon: number} | null>(null);
  const initialArea = cfg.areaList[0]?.id ?? DEFAULT_NUCLEO;
  const initialMode: Mode = cfg.modeList.find((m) => cfg[m.id].some((a) => a.id === initialArea))?.id ?? 'train';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [stops, setStops] = useState<Stop[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [metroData, setMetroData] = useState<Record<string, {stops: Stop[]; lines: Line[]}>>({});
  const [busStops, setBusStops] = useState<Stop[]>([]);
  const [busLines, setBusLines] = useState<Line[]>([]);
  const [emtData, setEmtData] = useState<Record<string, {stops: Stop[]; lines: Line[]}>>({});
  const [emtGeoByArea, setEmtGeoByArea] = useState<Record<string, Record<string, [number, number][][]>>>({});
  const [emtVehicles, setEmtVehicles] = useState<{id: string; lat: number; lon: number; line: string}[]>([]);
  const [busGeo, setBusGeo] = useState<Record<string, Record<string, [number, number][][]>>>({});
  const [nucleo, setNucleo] = useState<string>(initialArea);
  const [lineFilter, setLineFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<Stop | null>(null);
  const [tab, setTab] = useState<'map' | 'nearby'>('map');
  const [query, setQuery] = useState('');
  const [user, setUser] = useState<{lat: number; lon: number} | null>(null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<{id: string; header: string; description: string}[]>([]);
  const [alertOpen, setAlertOpen] = useState(false);
  const [planner, setPlanner] = useState(false);
  const [nearbyDesk, setNearbyDesk] = useState(false); // panel «Cerca de ti» en escritorio
  const [journey, setJourney] = useState<Journey | null>(null);
  const [vehicles, setVehicles] = useState<{id: string; lat: number; lon: number; bearing: number | null; line: string; dest: string; nucleo: NucleoId}[]>([]);

  useEffect(() => {
    Promise.all([fetch('/api/cercanias/stops').then((r) => r.json()), fetch('/api/cercanias/lines').then((r) => r.json())]).then(([s, l]) => {
      setStops(s);
      setLines(l);
    });
  }, []);

  // Paradas de taxi del área (cargadas desde el back-office); la respuesta va en caché
  useEffect(() => {
    let off = false;
    setTaxiSel(null);
    fetch(`/api/taxis?area=${encodeURIComponent(nucleo)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => !off && setTaxiStops(Array.isArray(d) ? d : []))
      .catch(() => !off && setTaxiStops([]));
    return () => {
      off = true;
    };
  }, [nucleo]);

  // Metro y urbano: se cargan los datos del área elegida la primera vez que se activa el modo
  useEffect(() => {
    if ((mode !== 'metro' && !planner) || metroData[nucleo] || !avail('metro', nucleo)) return;
    Promise.all([fetch(`/api/metro/stops?area=${nucleo}`).then((r) => r.json()), fetch(`/api/metro/lines?area=${nucleo}`).then((r) => r.json())])
      .then(([s, l]) => setMetroData((p) => ({...p, [nucleo]: {stops: s.map((x: Stop) => ({...x, kind: 'metro' as const})), lines: l.map((x: Line) => ({...x, kind: 'metro' as const}))}})))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, nucleo, metroData, planner]);

  useEffect(() => {
    if ((mode !== 'emt' && !planner) || emtData[nucleo] || !avail('emt', nucleo)) return;
    Promise.all([fetch(`/api/emt/stops?area=${nucleo}`).then((r) => r.json()), fetch(`/api/emt/lines?area=${nucleo}`).then((r) => r.json())])
      .then(([s, l]) => setEmtData((p) => ({...p, [nucleo]: {stops: s.map((x: Stop) => ({...x, kind: 'emt' as const})), lines: l.map((x: Line) => ({...x, kind: 'emt' as const}))}})))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, nucleo, emtData, planner]);

  useEffect(() => {
    if (mode !== 'emt' || !lineFilter || emtGeoByArea[nucleo]) return;
    fetch(`/api/emt/geometry?area=${nucleo}`)
      .then((r) => r.json())
      .then((g) => setEmtGeoByArea((p) => ({...p, [nucleo]: g})))
      .catch(() => {});
  }, [mode, nucleo, lineFilter, emtGeoByArea]);

  // Autobuses en tiempo real de la EMT (cada 20 s)
  useEffect(() => {
    if (!live || mode !== 'emt' || !rtAreas.includes(nucleo)) {
      setEmtVehicles([]);
      return;
    }
    let off = false;
    const load = () =>
      fetch(`/api/emt/vehicles?area=${nucleo}`)
        .then((r) => r.json())
        .then((d) => !off && setEmtVehicles(d.vehicles ?? []))
        .catch(() => {});
    load();
    const t = setInterval(() => !document.hidden && load(), 20000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [mode, nucleo, live]);

  // Autobuses de la Red de Consorcios: se cargan la primera vez que se activa el modo
  useEffect(() => {
    if ((mode !== 'bus' && !planner) || busStops.length) return;
    Promise.all([fetch('/api/consorcios/stops').then((r) => r.json()), fetch('/api/consorcios/lines').then((r) => r.json())]).then(([s, l]) => {
      setBusStops(s.map((x: {id: string; name: string; lat: number; lon: number; area: string; lines: string[]}) => ({id: x.id, name: x.name, lat: x.lat, lon: x.lon, wc: 0, nucleo: x.area, lines: x.lines, kind: 'bus' as const})));
      setBusLines(
        l.map((x: {key: string; area: string; label: string; name: string; color: string; terminals: [string, string]}) => ({key: x.key, nucleo: x.area, name: x.label, longName: x.name, color: x.color, geometry: [], stops: [], terminals: x.terminals, kind: 'bus' as const}))
      );
    });
  }, [mode, busStops.length, planner]);

  useEffect(() => {
    if (mode !== 'bus' || !lineFilter || busGeo[nucleo]) return;
    fetch(`/api/consorcios/lines?area=${nucleo}`)
      .then((r) => r.json())
      .then((g) => setBusGeo((prev) => ({...prev, [nucleo]: g})));
  }, [mode, lineFilter, nucleo, busGeo]);

  // Tiempo real: trenes en circulación (cada 20 s) y avisos (cada 2 min)
  useEffect(() => {
    if (mode !== 'train') return;
    if (!live) {
      setVehicles([]);
      return;
    }
    let off = false;
    const loadV = () =>
      fetch('/api/cercanias/vehicles')
        .then((r) => r.json())
        .then((d) => !off && setVehicles(d.vehicles ?? []))
        .catch(() => {});
    loadV();
    const t = setInterval(() => !document.hidden && loadV(), 20000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [mode, live]);

  useEffect(() => {
    // Avisos: Renfe en Cercanías; en urbano, los del GTFS-RT del operador cuando lo publica (Córdoba)
    const url = mode === 'train' ? `/api/cercanias/alerts?nucleo=${nucleo}&lang=${locale}` : mode === 'emt' && rtAreas.includes(nucleo) ? `/api/emt/alerts?area=${nucleo}&lang=${locale}` : null;
    if (!url) {
      setAlerts([]);
      return;
    }
    let off = false;
    const loadA = () =>
      fetch(url)
        .then((r) => r.json())
        .then((d) => !off && setAlerts(d.alerts ?? []))
        .catch(() => {});
    loadA();
    const t = setInterval(loadA, 120000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [nucleo, mode, locale]);

  const metroStops = useMemo(() => Object.values(metroData).flatMap((d) => d.stops), [metroData]);
  const metroLines = useMemo(() => Object.values(metroData).flatMap((d) => d.lines), [metroData]);
  const emtStops = useMemo(() => Object.values(emtData).flatMap((d) => d.stops), [emtData]);
  const emtLines = useMemo(() => Object.values(emtData).flatMap((d) => d.lines), [emtData]);
  const emtGeo = emtGeoByArea[nucleo] ?? null;
  const regions = cfg[mode];
  const avail = (m: Mode, id: string) => cfg[m].some((r) => r.id === id);
  const areas = cfg.areaList;
  const modeStopsAll = mode === 'train' ? stops : mode === 'metro' ? metroStops : mode === 'emt' ? emtStops : busStops;
  const modeStops = useMemo(() => modeStopsAll.filter((s) => regions.some((r) => r.id === s.nucleo)), [modeStopsAll, regions]);
  const modeLines = mode === 'train' ? lines : mode === 'metro' ? metroLines : mode === 'emt' ? emtLines : busLines;
  const allLines = useMemo(() => [...lines, ...metroLines, ...emtLines, ...busLines], [lines, metroLines, emtLines, busLines]);
  const nucleoStops = useMemo(() => modeStops.filter((s) => s.nucleo === nucleo), [modeStops, nucleo]);
  // Buscador de «Cómo llegar»: paradas de todos los modos que tiene el área elegida
  const plannerStops = useMemo(
    () => [
      ...(avail('train', nucleo) ? stops.filter((x) => x.nucleo === nucleo) : []),
      ...(avail('metro', nucleo) ? metroData[nucleo]?.stops ?? [] : []),
      ...(avail('emt', nucleo) ? emtData[nucleo]?.stops ?? [] : []),
      ...(avail('bus', nucleo) ? busStops.filter((x) => x.nucleo === nucleo) : [])
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stops, metroData, emtData, busStops, nucleo, cfg]
  );
  const modeNames = useMemo(() => Object.fromEntries(cfg.modeList.map((m) => [m.id, m.name])) as Record<Mode, string>, [cfg]);
  const nucleoLines = useMemo(() => modeLines.filter((l) => l.nucleo === nucleo), [modeLines, nucleo]);

  // Inicializar mapa
  useEffect(() => {
    let map: MLMap | undefined;
    let disposed = false;
    (async () => {
      const maplibre = await import('maplibre-gl');
      if (disposed || !mapEl.current) return;
      maplibre.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      const m = new maplibre.Map({container: mapEl.current, style: MAP_STYLE, center: [-5.98, 37.39], zoom: 9, attributionControl: {compact: true}});
      map = m;
      m.on('error', (e) => console.error('[mapa]', e.error?.message ?? e));
      m.addControl(new maplibre.NavigationControl({showCompass: false}), 'bottom-right');
      m.on('load', () => {
        const map = m;
        map.addSource('lines', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
        map.addSource('stops', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
        map.addSource('journey', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
        map.addLayer({id: 'journey-casing', type: 'line', source: 'journey', filter: ['==', ['geometry-type'], 'LineString'], layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#ffffff', 'line-width': 8}});
        map.addLayer({id: 'journey-transit', type: 'line', source: 'journey', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'mode'], 'transit']], layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': ['get', 'color'], 'line-width': 5}});
        map.addLayer({id: 'journey-walk', type: 'line', source: 'journey', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!=', ['get', 'mode'], 'transit']], layout: {'line-join': 'round'}, paint: {'line-color': '#16202c', 'line-width': 3.5, 'line-dasharray': [1, 1.6]}});
        map.addLayer({id: 'journey-pts', type: 'circle', source: 'journey', filter: ['==', ['geometry-type'], 'Point'], paint: {'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3}});
        map.addLayer({id: 'lines-casing', type: 'line', source: 'lines', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#ffffff', 'line-width': 7, 'line-opacity': ['get', 'op']}});
        map.addLayer({id: 'lines', type: 'line', source: 'lines', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': ['get', 'op']}});
        map.addImage('cv-station', stationIcon(), {pixelRatio: 2});
        map.addImage('cv-metro', metroIcon(), {pixelRatio: 2});
        map.addLayer({id: 'stops', type: 'symbol', source: 'stops', layout: {'icon-image': ['get', 'icon'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.722, 12, 0.977, 15, 1.232], 'icon-allow-overlap': true, 'icon-ignore-placement': true}});
        map.addLayer({id: 'stops-sel', type: 'circle', source: 'stops', filter: ['==', ['get', 'id'], ''], paint: {'circle-radius': 21, 'circle-color': 'rgba(29,94,179,0.14)', 'circle-stroke-color': '#1d5eb3', 'circle-stroke-width': 4}});
        map.addLayer({id: 'stops-sel-label', type: 'symbol', source: 'stops', filter: ['==', ['get', 'id'], ''], layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-offset': [0, 2.5], 'text-anchor': 'top', 'text-allow-overlap': true}, paint: {'text-color': '#1d5eb3', 'text-halo-color': '#ffffff', 'text-halo-width': 2}});
        map.addLayer({id: 'stops-label', type: 'symbol', source: 'stops', minzoom: 11, layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 2.1], 'text-anchor': 'top', 'text-optional': true}, paint: {'text-color': '#16202c', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5}});
        map.addImage('cv-bus', busIcon(), {pixelRatio: 2});
        map.addImage('cv-taxi', taxiIcon(), {pixelRatio: 2});
        map.addImage('cv-user', userIcon(), {pixelRatio: 2});
        map.addSource('user', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
        map.addLayer({id: 'user', type: 'symbol', source: 'user', layout: {'icon-image': 'cv-user', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': 0.85}});
        map.addSource('taxis', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
        map.addLayer({id: 'taxis', type: 'symbol', source: 'taxis', minzoom: 10, layout: {'icon-image': 'cv-taxi', 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.51, 13, 0.765, 16, 1.02], 'icon-allow-overlap': true}});
        map.addLayer({id: 'taxis-label', type: 'symbol', source: 'taxis', minzoom: 15, layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.9], 'text-anchor': 'top', 'text-optional': true}, paint: {'text-color': '#16202c', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5}});
        map.on('click', 'taxis', (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const [lon, lat] = (f.geometry as GeoJSON.Point).coordinates;
          window.dispatchEvent(new CustomEvent('cv-taxi', {detail: {id: f.properties.id, name: f.properties.name || null, lat, lon}}));
        });
        map.on('mouseenter', 'taxis', () => (map.getCanvas().style.cursor = 'pointer'));
        map.on('mouseleave', 'taxis', () => (map.getCanvas().style.cursor = ''));
        // Vehículos en circulación (trenes de Renfe y autobuses de la EMT)
        map.addSource('trains', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
        map.addLayer({id: 'trains', type: 'circle', source: 'trains', paint: {'circle-radius': 9.35, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2}});
        map.addLayer({id: 'trains-label', type: 'symbol', source: 'trains', layout: {'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 9, 'text-allow-overlap': true, 'text-ignore-placement': true}, paint: {'text-color': ['get', 'text']}});
        map.addSource('bus-stops', {type: 'geojson', data: {type: 'FeatureCollection', features: []}, cluster: true, clusterRadius: 45, clusterMaxZoom: 12});
        // Todas las paradas como puntos pequeños (sin agrupar) y, encima, un icono de bus por cada grupo cercano.
        map.addSource('bus-dots', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
        map.addLayer({id: 'bus-dots', type: 'circle', source: 'bus-dots', paint: {'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 1.36, 12, 2.38], 'circle-color': JUNTA_GREEN, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 0.8, 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0.9, 13.5, 0]}, maxzoom: 13.5});
        map.addLayer({id: 'bus-clusters', type: 'symbol', source: 'bus-stops', filter: ['has', 'point_count'], layout: {'icon-image': 'cv-bus', 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.722, 12, 0.977], 'icon-allow-overlap': true}});
        map.addLayer({id: 'bus-stops', type: 'symbol', source: 'bus-stops', filter: ['!', ['has', 'point_count']], layout: {'icon-image': 'cv-bus', 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.722, 13, 0.977, 16, 1.232], 'icon-allow-overlap': true}});
        map.addLayer({id: 'bus-sel', type: 'circle', source: 'bus-stops', filter: ['==', ['get', 'id'], ''], paint: {'circle-radius': 21, 'circle-color': 'rgba(29,94,179,0.14)', 'circle-stroke-color': '#1d5eb3', 'circle-stroke-width': 4}});
        map.addLayer({id: 'bus-sel-label', type: 'symbol', source: 'bus-stops', filter: ['==', ['get', 'id'], ''], layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-offset': [0, 2.5], 'text-anchor': 'top', 'text-allow-overlap': true}, paint: {'text-color': '#1d5eb3', 'text-halo-color': '#ffffff', 'text-halo-width': 2}});
        map.addLayer({id: 'bus-label', type: 'symbol', source: 'bus-stops', minzoom: 14, filter: ['!', ['has', 'point_count']], layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 2.1], 'text-anchor': 'top', 'text-optional': true}, paint: {'text-color': '#16202c', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5}});
        map.on('click', 'bus-clusters', async (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const zoom = await (map.getSource('bus-stops') as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id);
          map.easeTo({center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: zoom + 0.5});
        });
        map.on('click', 'bus-stops', (e) => {
          const id = e.features?.[0]?.properties?.id as string | undefined;
          if (id) window.dispatchEvent(new CustomEvent('cv-stop', {detail: id}));
        });
        map.on('click', 'bus-dots', (e) => {
          const id = e.features?.[0]?.properties?.id as string | undefined;
          if (id) window.dispatchEvent(new CustomEvent('cv-stop', {detail: id}));
        });
        for (const l of ['bus-clusters', 'bus-stops', 'bus-dots']) {
          map.on('mouseenter', l, () => (map.getCanvas().style.cursor = 'pointer'));
          map.on('mouseleave', l, () => (map.getCanvas().style.cursor = ''));
        }
        map.on('click', 'stops', (e) => {
          const id = e.features?.[0]?.properties?.id as string | undefined;
          if (id) window.dispatchEvent(new CustomEvent('cv-stop', {detail: id}));
        });
        map.on('mouseenter', 'stops', () => (map.getCanvas().style.cursor = 'pointer'));
        map.on('mouseleave', 'stops', () => (map.getCanvas().style.cursor = ''));
        map.moveLayer('user'); // mi ubicación siempre por encima del resto
        setMapReady(true);
      });
      mapRef.current = m;
    })();
    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // Clic en parada del mapa
  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const s = modeStops.find((x) => x.id === id);
      if (s) setSelected(s);
    };
    window.addEventListener('cv-stop', h);
    return () => window.removeEventListener('cv-stop', h);
  }, [modeStops]);

  useEffect(() => {
    const h = (e: Event) => setTaxiSel((e as CustomEvent<{id: number; name: string | null; lat: number; lon: number}>).detail);
    window.addEventListener('cv-taxi', h);
    return () => window.removeEventListener('cv-taxi', h);
  }, []);

  // Mi ubicación en el mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('user') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: user ? [{type: 'Feature' as const, properties: {}, geometry: {type: 'Point' as const, coordinates: [user.lon, user.lat]}}] : []
    });
  }, [mapReady, user]);

  // Capa de paradas de taxi
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('taxis') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: showTaxis ? taxiStops.map((x) => ({type: 'Feature' as const, properties: {id: x.id, name: x.name ?? ''}, geometry: {type: 'Point' as const, coordinates: [x.lon, x.lat]}})) : []
    });
    if (!showTaxis) {
      setTaxiSel(null);
      return;
    }
    // Al activar la capa (o cambiar de área con ella activa) se encuadran las paradas
    if (!taxiStops.length) return;
    const lons = taxiStops.map((x) => x.lon);
    const lats = taxiStops.map((x) => x.lat);
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], {padding: {top: 190, bottom: 120, left: 40, right: 40}, duration: 800, maxZoom: 15});
  }, [mapReady, showTaxis, taxiStops]);

  // Pintar datos según modo, región y línea
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const empty = {type: 'FeatureCollection' as const, features: []};
    const setData = (id: string, d: GeoJSON.FeatureCollection) => (map.getSource(id) as GeoJSONSource | undefined)?.setData(d);
    if (mode !== 'bus' && mode !== 'emt') {
      const L = mode === 'train' ? lines : metroLines;
      const S = mode === 'train' ? stops : metroStops;
      if (!L.length) return;
      const icon = mode === 'train' ? 'cv-station' : 'cv-metro';
      const colorOf = (k: string) => L.find((l) => l.key === k)?.color ?? '#555555';
      const lineFeatures = L
        .filter((l) => l.nucleo === nucleo)
        .map((l) => ({
          type: 'Feature' as const,
          properties: {color: l.color, op: lineFilter && lineFilter !== l.key ? 0.15 : 1},
          geometry: {type: 'MultiLineString' as const, coordinates: l.geometry}
        }));
      const stopFeatures = S
        .filter((s) => s.nucleo === nucleo && (!lineFilter || s.lines.includes(lineFilter)))
        .map((s) => ({
          type: 'Feature' as const,
          properties: {id: s.id, name: s.name, icon, color: colorOf(lineFilter && s.lines.includes(lineFilter) ? lineFilter : s.lines[0])},
          geometry: {type: 'Point' as const, coordinates: [s.lon, s.lat]}
        }));
      setData('lines', {type: 'FeatureCollection', features: lineFeatures});
      setData('stops', {type: 'FeatureCollection', features: stopFeatures});
      setData('bus-stops', empty);
      setData('bus-dots', empty);
      if (mode === 'metro') setData('trains', empty);
    } else {
      // Autobús: el trazado solo se dibuja para la línea elegida; las paradas se agrupan en clústeres.
      const urban = mode === 'emt';
      const geo = lineFilter ? (urban ? emtGeo?.[lineFilter] : busGeo[nucleo]?.[lineFilter]) : undefined;
      const color = (urban ? emtLines : busLines).find((l) => l.key === lineFilter)?.color ?? '#1c5bae';
      setData('lines', {type: 'FeatureCollection', features: geo ? [{type: 'Feature', properties: {color, op: 1}, geometry: {type: 'MultiLineString', coordinates: geo}}] : []});
      setData('stops', empty);
      if (!urban) setData('trains', empty);
      const busFc: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: (urban ? emtStops : busStops)
          .filter((s) => s.nucleo === nucleo && (!lineFilter || s.lines.includes(lineFilter)))
          .map((s) => ({type: 'Feature' as const, properties: {id: s.id, name: s.name}, geometry: {type: 'Point' as const, coordinates: [s.lon, s.lat]}}))
      };
      setData('bus-stops', busFc);
      setData('bus-dots', busFc);
    }
  }, [mapReady, mode, lines, stops, metroLines, metroStops, busStops, busLines, busGeo, emtStops, emtLines, emtGeo, nucleo, lineFilter]);

  // Trenes en el mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (mode !== 'train') {
      if (mode !== 'emt') (map.getSource('trains') as GeoJSONSource | undefined)?.setData({type: 'FeatureCollection', features: []});
      return;
    }
    const feats = vehicles
      .filter((v) => v.nucleo === nucleo && (!lineFilter || v.line === lineFilter))
      .map((v) => {
        const l = lines.find((x) => x.key === v.line);
        const color = l?.color ?? '#555555';
        return {type: 'Feature' as const, properties: {color, text: textOn(color), label: l?.name ?? v.line, dest: v.dest}, geometry: {type: 'Point' as const, coordinates: [v.lon, v.lat]}};
      });
    (map.getSource('trains') as GeoJSONSource | undefined)?.setData({type: 'FeatureCollection', features: feats});
  }, [mapReady, mode, vehicles, nucleo, lineFilter, lines]);

  // Autobuses de la EMT en el mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || mode !== 'emt') return;
    const feats = emtVehicles
      .filter((v) => !lineFilter || v.line === lineFilter)
      .map((v) => {
        const l = emtLines.find((x) => x.key === v.line);
        const color = l?.color ?? '#555555';
        return {type: 'Feature' as const, properties: {color, text: textOn(color), label: l?.name ?? ''}, geometry: {type: 'Point' as const, coordinates: [v.lon, v.lat]}};
      });
    (map.getSource('trains') as GeoJSONSource | undefined)?.setData({type: 'FeatureCollection', features: feats});
  }, [mapReady, mode, emtVehicles, lineFilter, emtLines]);

  // Encuadrar al cambiar de modo/región (y, en autobús, al elegir una línea con trazado)
  const lineGeo = lineFilter ? (mode === 'bus' ? busGeo[nucleo]?.[lineFilter] : mode === 'emt' ? emtGeo?.[lineFilter] : undefined) : undefined;
  const fitKey = `${mode}:${nucleo}:${nucleoStops.length}:${lineGeo ? lineFilter : ''}`;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !nucleoStops.length) return;
    const pts: [number, number][] = lineGeo ? lineGeo.flat() : nucleoStops.map((s) => [s.lon, s.lat]);
    const lons = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    const areaZoom = lineGeo ? undefined : mapSettings.areaZoom[nucleo];
    if (areaZoom !== undefined) {
      // Zoom fijado desde el back-office: se centra en el área y se acerca a ese nivel
      map.easeTo({center: [(Math.min(...lons) + Math.max(...lons)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2], zoom: areaZoom, duration: 800});
    } else {
      map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], {padding: {top: 190, bottom: 120, left: 40, right: 40}, duration: 800, maxZoom: lineGeo ? 14 : 13});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, fitKey]);

  // La última parada elegida sigue resaltada (con su nombre) aunque se cierre el panel, mientras se esté en el mismo modo y área
  const [marked, setMarked] = useState<{id: string; mode: Mode; nucleo: string} | null>(null);
  const markedId = selected?.id ?? (marked && marked.mode === mode && marked.nucleo === nucleo ? marked.id : '');
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    for (const l of ['stops-sel', 'stops-sel-label', 'bus-sel', 'bus-sel-label']) map.setFilter(l, ['==', ['get', 'id'], markedId]);
  }, [markedId, mapReady]);

  // Resaltar parada seleccionada
  const hadSelection = useRef(false);
  const exactStopZoom = useRef<string | null>(null); // la parada viene de «Cerca de ti» o del buscador: se aplica el zoom del back-office
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (selected) setMarked({id: selected.id, mode: selected.kind ?? 'train', nucleo: selected.nucleo});
    const left = selected && window.innerWidth >= 768 ? 368 : 0; // ancho del panel lateral
    if (selected) map.easeTo({center: [selected.lon, selected.lat], zoom: selected.id === exactStopZoom.current ? mapSettings.stopZoom : Math.max(map.getZoom(), 12.5), padding: {left, top: 0, right: 0, bottom: 0}, duration: 600});
    // Al cerrar el panel se quita el relleno; sin selección previa NO se llama a easeTo, porque cancelaría el encuadre inicial (fitBounds).
    else if (hadSelection.current) map.easeTo({padding: {left: 0, top: 0, right: 0, bottom: 0}, duration: 300});
    hadSelection.current = !!selected;
    exactStopZoom.current = null;
  }, [selected, mapReady]);

  // Ruta de «Cómo llegar» dibujada sobre el mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const feats: GeoJSON.Feature[] = [];
    if (journey) {
      for (const l of journey.legs) {
        if (l.geometry && l.geometry.length > 1) feats.push({type: 'Feature', properties: {mode: l.mode, color: l.color ?? '#16202c'}, geometry: {type: 'LineString', coordinates: l.geometry}});
      }
      const first = journey.legs[0]?.from;
      const last = journey.legs[journey.legs.length - 1]?.to;
      if (first) feats.push({type: 'Feature', properties: {color: '#00843d'}, geometry: {type: 'Point', coordinates: [first.lon, first.lat]}});
      if (last) feats.push({type: 'Feature', properties: {color: '#d4232f'}, geometry: {type: 'Point', coordinates: [last.lon, last.lat]}});
    }
    (map.getSource('journey') as GeoJSONSource | undefined)?.setData({type: 'FeatureCollection', features: feats});
    if (journey && feats.length) {
      const pts = feats.flatMap((f) => (f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.type === 'Point' ? [f.geometry.coordinates] : []));
      const lons = pts.map((q) => q[0]);
      const lats = pts.map((q) => q[1]);
      const left = window.innerWidth >= 768 ? 380 : 40;
      map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], {padding: {top: 120, bottom: window.innerWidth >= 768 ? 60 : 300, left, right: 40}, duration: 700, maxZoom: 16});
    }
  }, [journey, mapReady]);

  const pickMode = (m: Mode) => {
    if (m === mode || !avail(m, nucleo)) return;
    setMode(m);
    setLineFilter(null);
    setSelected(null);
    setQuery('');
  };

  const pickNucleo = (n: string) => {
    // Si el modo actual no existe en la zona elegida, se pasa al primero que sí.
    if (!avail(mode, n)) {
      const m = cfg.modeList.find((x) => avail(x.id, n))?.id;
      if (m) setMode(m);
    }
    setNucleo(n);
    setLineFilter(null);
    setSelected(null);
    setQuery('');
  };

  // Área favorita: se guarda en este navegador (sin cuenta ni cookies de seguimiento) y se abre al entrar.
  const FAV_KEY = 'muevete:areaFavorita';
  const [fav, setFav] = useState<string | null>(null);
  useEffect(() => {
    try {
      const f = localStorage.getItem(FAV_KEY);
      if (!f || !areas.some((a) => a.id === f)) return;
      setFav(f);
      if (f !== nucleo) pickNucleo(f);
    } catch {}
    // solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggleFav = () => {
    const next = fav === nucleo ? null : nucleo;
    setFav(next);
    try {
      if (next) localStorage.setItem(FAV_KEY, next);
      else localStorage.removeItem(FAV_KEY);
    } catch {}
  };

  const pickStop = useCallback(
    (s: Stop) => {
      if (s.nucleo !== nucleo) setNucleo(s.nucleo);
      if ((s.kind ?? 'train') !== mode) setMode(s.kind ?? 'train');
      setLineFilter(null);
      exactStopZoom.current = s.id;
      setSelected(s);
      setQuery('');
      setTab('map');
    },
    [nucleo, mode]
  );

  const located = useRef(false); // ya se pidió la ubicación al entrar en «Cerca de ti»
  const locate = (move: unknown = true) => {
    if (!navigator.geolocation) {
      setLocMsg(t('locateUnsupported'));
      return;
    }
    setLocMsg(nt('locating'));
    const ok = (p: GeolocationPosition) => {
      setUser({lat: p.coords.latitude, lon: p.coords.longitude});
      setLocMsg(null);
      const map = mapRef.current;
      if (move !== false && map && tab === 'map') map.easeTo({center: [p.coords.longitude, p.coords.latitude], zoom: mapSettings.locateZoom});
    };
    const fail = (e: GeolocationPositionError) => setLocMsg(t(e.code === 1 ? 'locateDenied' : e.code === 2 ? 'locateUnavailable' : 'locateTimeout'));
    navigator.geolocation.getCurrentPosition(
      ok,
      (e) => {
        // Sin permiso no se insiste; si falla por señal o tiempo (habitual en iPhone) se reintenta con GPS
        if (e.code === 1) fail(e);
        else navigator.geolocation.getCurrentPosition(ok, fail, {enableHighAccuracy: true, timeout: 20000, maximumAge: 0});
      },
      {enableHighAccuracy: false, timeout: 12000, maximumAge: 60000}
    );
  };

  const results = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return {stops: [] as Stop[], lines: [] as Line[]};
    return {
      stops: nucleoStops.filter((s) => normalize(s.name).includes(q)).slice(0, 6),
      lines: modeLines.filter((l) => l.nucleo === nucleo && (normalize(l.name).includes(q) || normalize(l.longName ?? '').includes(q) || normalize(l.terminals.join(' ')).includes(q))).slice(0, 5)
    };
  }, [query, nucleoStops, modeLines, nucleo]);

  const nearby = useMemo(() => {
    let origin: {lat: number; lon: number} | null = user;
    let ref = '';
    if (mode === 'train') {
      const r = NUCLEOS.find((n) => n.id === nucleo) ?? NUCLEOS[0];
      const refStop = nucleoStops.find((s) => s.name === r.ref) ?? nucleoStops[0];
      ref = r.ref;
      origin ??= refStop ? {lat: refStop.lat, lon: refStop.lon} : null;
    } else {
      ref = regions.find((a) => a.id === nucleo)?.name ?? '';
      if (!origin && nucleoStops.length) origin = {lat: nucleoStops.reduce((a, s) => a + s.lat, 0) / nucleoStops.length, lon: nucleoStops.reduce((a, s) => a + s.lon, 0) / nucleoStops.length};
    }
    if (!origin) return {list: [] as {stop: Stop; dist: number}[], fromYou: false, ref};
    const o = origin;
    const list = nucleoStops
      .map((stop) => ({stop, dist: distanceM(o.lat, o.lon, stop.lat, stop.lon)}))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5);
    return {list, fromYou: !!user, ref};
  }, [mode, nucleo, nucleoStops, user, regions]);

  const showSearch = query.trim().length > 0;
  const showSearchPre = showSearch;

  const liveAvailable = mode === 'train' || (mode === 'emt' && rtAreas.includes(nucleo));

  return (
    <section aria-label={t('modes')} className="relative h-[calc(100dvh-3.5rem)] min-h-[520px] w-full overflow-hidden bg-border/40">
      <div className={`absolute inset-0 ${tab === 'nearby' ? 'max-md:invisible' : ''}`}>
        {/* El CSS de MapLibre (sin capa) fuerza position:relative en .maplibregl-map y pisa a Tailwind: por eso el contenedor es un div interior con tamaño explícito. */}
        <div ref={mapEl} style={{width: '100%', height: '100%'}} aria-label={t('mapLabel')} />
      </div>
      {!mapReady && <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">{t('loading')}</p>}

      {/* Controles superiores */}
      <div className={`absolute left-0 right-0 top-0 z-10 space-y-2 p-3 transition-[left] duration-200 md:right-auto md:w-[29rem] ${(selected || planner || nearbyDesk) && tab === 'map' ? 'md:left-[23rem]' : ''} ${tab === 'nearby' ? 'max-md:bg-paper' : ''}`}>
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-junta" aria-hidden />
            <select
              value={nucleo}
              onChange={(e) => pickNucleo(e.target.value)}
              aria-label={t('areaLabel')}
              className="w-full appearance-none rounded-xl border border-border bg-surface py-2.5 pl-9 pr-9 text-sm font-semibold shadow-sm outline-none focus:ring-2 focus:ring-junta/40"
            >
              {areas.map((n) => (
                <option key={n.id} value={n.id}>
                  {fav === n.id ? '★ ' : ''}{n.name}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          </div>
          <button
            onClick={toggleFav}
            aria-pressed={fav === nucleo}
            aria-label={fav === nucleo ? t('favRemoveLabel') : t('favAddLabel')}
            title={fav === nucleo ? t('favRemoveTitle') : t('favAddTitle')}
            className={`inline-flex shrink-0 items-center rounded-xl border p-2.5 shadow-sm ${fav === nucleo ? 'border-amber-400 bg-amber-50 text-amber-600' : 'border-border bg-surface text-muted hover:bg-paper'}`}
          >
            <Star size={16} aria-hidden fill={fav === nucleo ? 'currentColor' : 'none'} />
          </button>
        </div>
        <div role="group" aria-label={t('modeSwitch')} className="flex w-full flex-nowrap rounded-2xl border border-border bg-surface p-0.5 shadow-sm">
          {cfg.modeList
            .filter(({id}) => avail(id, nucleo)) // solo los modos que tiene el área elegida
            .map(({id: m, name: modeName}) => (
            <button
              key={m}
              onClick={() => pickMode(m)}
              aria-pressed={mode === m}
              disabled={!avail(m, nucleo)}
              title={!avail(m, nucleo) ? t('noService') : undefined}
              className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[13px] font-semibold sm:gap-1.5 sm:text-sm disabled:cursor-not-allowed disabled:opacity-40 ${mode === m ? 'bg-junta text-white' : 'text-muted hover:text-ink disabled:hover:text-muted'}`}
            >
              {m === 'train' ? <TrainFront size={14} aria-hidden className="hidden sm:block" /> : m === 'metro' ? <TramFront size={14} aria-hidden className="hidden sm:block" /> : <BusFront size={14} aria-hidden className="hidden sm:block" />} {modeLabel(m, nucleo, modeName)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('search')}
            aria-label={t('searchTitle')}
            className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-10 text-sm shadow-sm outline-none focus:ring-2 focus:ring-brand/40"
          />
          <button onClick={locate} aria-label={t('locate')} title={t('locate')} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-border/50">
            <Crosshair size={16} />
          </button>
        </div>
          <button
            onClick={() => {
              setPlanner(true);
              setSelected(null);
              setQuery('');
              setTab('map');
            }}
            aria-pressed={planner}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-90"
          >
            <RouteIcon size={15} aria-hidden /> <span className="max-[400px]:sr-only">{rt('button')}</span>
          </button>
          <button
            onClick={() => {
              const open = !(nearbyDesk && !planner && !selected);
              setNearbyDesk(open);
              if (open) {
                setPlanner(false);
                setSelected(null);
                setQuery('');
                if (!user && !located.current) {
                  located.current = true;
                  locate(false);
                }
              }
            }}
            aria-pressed={nearbyDesk && !planner && !selected}
            className={`hidden shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-bold shadow-sm md:inline-flex ${nearbyDesk && !planner && !selected ? 'border-brand bg-brand/10 text-brand' : 'border-border bg-surface hover:bg-paper'}`}
          >
            <MapPin size={15} aria-hidden /> {nt('title')}
          </button>
        </div>
        {alerts.length > 0 && !showSearchPre && (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 shadow-sm">
            <button onClick={() => setAlertOpen(!alertOpen)} aria-expanded={alertOpen} className="flex w-full items-center gap-2 text-left font-semibold">
              <TriangleAlert size={14} aria-hidden /> {t(mode === 'train' ? 'alertsCount' : 'alertsCountOperator', {count: alerts.length})}
            </button>
            {alertOpen && (
              <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                {alerts.map((a) => (
                  <li key={a.id}>
                    <p className="font-semibold">{a.header}</p>
                    {a.description && <p className="mt-0.5">{a.description}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {locMsg && !planner && <p className="rounded-lg bg-surface px-3 py-1.5 text-xs text-muted shadow-sm">{locMsg}</p>}
        {showSearch ? (
          <div className="max-h-[50dvh] overflow-y-auto rounded-xl border border-border bg-surface p-2 shadow-lg">
            {!results.stops.length && !results.lines.length && <p className="p-2 text-sm text-muted">{t('searchNoResults', {q: query})}</p>}
            {results.lines.length > 0 && (
              <div>
                <p className="px-2 py-1 font-mono text-[11px] uppercase tracking-wider text-muted">{t('searchLines')}</p>
                {results.lines.map((l) => (
                  <button
                    key={l.key}
                    onClick={() => {
                      setNucleo(l.nucleo);
                      setLineFilter(l.key);
                      setSelected(null);
                      setQuery('');
                      setTab('map');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-paper"
                  >
                    <LineBadge line={l.key} lines={allLines} /> <span className="truncate">{l.longName ?? l.terminals.join(' – ')}</span>
                  </button>
                ))}
              </div>
            )}
            {results.stops.length > 0 && (
              <div>
                <p className="px-2 py-1 font-mono text-[11px] uppercase tracking-wider text-muted">{t('searchStops')}</p>
                {results.stops.map((s) => (
                  <button key={s.id} onClick={() => pickStop(s)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-paper">
                    <MapPin size={14} className="shrink-0 text-muted" aria-hidden /> <span className="truncate">{s.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">{regions.find((n) => n.id === s.nucleo)?.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          tab === 'map' &&
          (mode !== 'bus' ? (
            <div role="group" aria-label={t('lines')} className="flex gap-1.5 overflow-x-auto cv-scroll-hide">
              <button onClick={() => setLineFilter(null)} aria-pressed={!lineFilter} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold shadow-sm ${!lineFilter ? 'border-junta bg-junta text-white' : 'border-border bg-surface hover:bg-paper'}`}>
                {t('allLines')}
              </button>
              {nucleoLines.map((l) => (
                <button
                  key={l.key}
                  onClick={() => setLineFilter(lineFilter === l.key ? null : l.key)}
                  aria-pressed={lineFilter === l.key}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold shadow-sm ${lineFilter === l.key ? '' : 'border-border bg-surface text-ink hover:bg-paper'}`}
                  style={lineFilter === l.key ? {background: l.color, color: textOn(l.color), borderColor: l.color} : undefined}
                >
                  {lineFilter !== l.key && <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{background: l.color}} />}
                  {l.name}
                </button>
              ))}
            </div>
          ) : lineFilter ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2 text-sm shadow-sm">
              <LineBadge line={lineFilter} lines={allLines} />
              <span className="min-w-0 flex-1 truncate">{busLines.find((l) => l.key === lineFilter)?.longName}</span>
              <button onClick={() => setLineFilter(null)} aria-label={t('clearLine')} className="rounded-lg p-1 text-muted hover:bg-border/50">
                <X size={16} />
              </button>
            </div>
          ) : (
            <p className="rounded-lg bg-surface/90 px-3 py-1.5 text-xs text-muted shadow-sm">{busStops.length ? t('busHint', {count: nucleoLines.length}) : t('loading')}</p>
          ))
        )}
      </div>

      {/* Cómo llegar */}
      {planner && tab === 'map' && (
        <div className="absolute inset-x-0 bottom-16 z-20 p-3 md:inset-y-0 md:bottom-0 md:left-0 md:right-auto md:w-[23rem] md:p-0">
          <JourneyPlanner stops={plannerStops} modeNames={modeNames} message={locMsg} user={user} onLocate={locate} onJourney={setJourney} onClose={() => setPlanner(false)} />
        </div>
      )}

      {/* Panel de parada */}
      {selected && !planner && tab === 'map' && !showSearch && (
        <div className="absolute inset-x-0 bottom-16 z-20 p-3 md:inset-y-0 md:left-0 md:right-auto md:w-[23rem] md:p-0">
          <StopPanel stop={selected} lines={allLines} lineFilter={lineFilter} onClose={() => setSelected(null)} />
        </div>
      )}

      {/* Cerca de ti: móvil (pestaña) */}
      <div className={`absolute inset-x-0 bottom-14 top-[11.75rem] z-10 overflow-y-auto px-3 pb-4 md:hidden ${tab === 'nearby' ? '' : 'hidden'} bg-paper`}>
        <div className="flex items-center justify-between py-2">
          <div>
            <h2 className="font-display text-lg font-bold">{nt('title')}</h2>
            <p className="text-xs text-muted">{nearby.fromYou ? nt('fromYou') : nt('fromRef', {ref: nearby.ref})}</p>
          </div>
          {nearby.fromYou ? (
            <button onClick={() => locate(false)} aria-label={nt('refresh')} title={nt('refresh')} className="rounded-full border border-border bg-surface p-2 text-muted hover:bg-paper">
              <Navigation size={15} aria-hidden />
            </button>
          ) : (
            <button onClick={() => locate(false)} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white">
              <Navigation size={13} aria-hidden /> {nt('useLocation')}
            </button>
          )}
        </div>
        <ul className="space-y-2">
          {nearby.list.map(({stop, dist}) => (
            <NearbyItem key={stop.id} stop={stop} dist={dist} lines={allLines} onPick={pickStop} />
          ))}
        </ul>
      </div>

      {/* Cerca de ti: escritorio (panel lateral) */}
      {nearbyDesk && !planner && !selected && !showSearch && tab === 'map' && (
        <div className="absolute inset-y-0 left-0 z-20 hidden w-[23rem] overflow-y-auto border-r border-border bg-paper px-3 pb-4 pt-10 shadow-lg md:block">
          <button onClick={() => setNearbyDesk(false)} aria-label={t('close')} className="absolute right-2 top-2 rounded-full p-1.5 text-muted hover:bg-border/50">
            <X size={16} aria-hidden />
          </button>
        <div className="flex items-center justify-between py-2">
          <div>
            <h2 className="font-display text-lg font-bold">{nt('title')}</h2>
            <p className="text-xs text-muted">{nearby.fromYou ? nt('fromYou') : nt('fromRef', {ref: nearby.ref})}</p>
          </div>
          {nearby.fromYou ? (
            <button onClick={() => locate(false)} aria-label={nt('refresh')} title={nt('refresh')} className="rounded-full border border-border bg-surface p-2 text-muted hover:bg-paper">
              <Navigation size={15} aria-hidden />
            </button>
          ) : (
            <button onClick={() => locate(false)} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white">
              <Navigation size={13} aria-hidden /> {nt('useLocation')}
            </button>
          )}
        </div>
        <ul className="space-y-2">
          {nearby.list.map(({stop, dist}) => (
            <NearbyItem key={stop.id} stop={stop} dist={dist} lines={allLines} onPick={pickStop} />
          ))}
        </ul>
        </div>
      )}

      {/* Capas del mapa: «En vivo» (trenes y autobuses en tiempo real) y paradas de taxi */}
      {tab === 'map' && (liveAvailable || taxiStops.length > 0) && (
        <div className={`absolute bottom-[5rem] left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 md:bottom-5 ${selected || planner || nearbyDesk ? 'md:left-[calc(50%+11.5rem)]' : ''}`}>
          {liveAvailable && (
            <button
              onClick={toggleLive}
              aria-pressed={live}
              title={t('liveToggle')}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold shadow-md ${live ? 'border-junta bg-junta text-white' : 'border-border bg-surface text-ink hover:bg-paper'}`}
            >
              <Radio size={16} aria-hidden className={live ? 'animate-pulse' : ''} /> {t('live')}
            </button>
          )}
          {taxiStops.length > 0 && (
            <button
              onClick={() => setShowTaxis((v) => !v)}
              aria-pressed={showTaxis}
              title={t('taxiToggle')}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold shadow-md ${showTaxis ? 'border-[#f5b800] bg-[#f5b800] text-[#16202c]' : 'border-border bg-surface text-ink hover:bg-paper'}`}
            >
              <Car size={16} aria-hidden /> {t('taxis')}
            </button>
          )}
        </div>
      )}
      {taxiSel && showTaxis && tab === 'map' && (
        <div role="dialog" aria-label={t('taxiStop')} className={`absolute bottom-[8.5rem] left-3 right-3 z-20 rounded-2xl border border-border bg-surface p-3 shadow-lg md:bottom-20 md:right-auto md:w-80 ${selected || planner || nearbyDesk ? 'md:left-[23.75rem]' : ''}`}>
          <div className="flex items-start gap-2">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#f5b800] text-sm font-extrabold text-[#16202c]" aria-hidden>T</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('taxiStop')}</p>
              <p className="break-words text-sm font-bold">{taxiSel.name ?? t('taxiStop')}</p>
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${taxiSel.lat},${taxiSel.lon}&travelmode=walking`} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-brand underline">
                <Navigation size={14} aria-hidden /> {t('taxiHow')}
              </a>
            </div>
            <button onClick={() => setTaxiSel(null)} aria-label={t('close')} className="rounded-lg p-1.5 text-muted hover:bg-border/50"><X size={16} aria-hidden /></button>
          </div>
        </div>
      )}

      {/* Pestañas móviles */}
      <div role="tablist" className="absolute inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {(['map', 'nearby'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => {
              setTab(k);
              // Al entrar en «Cerca de ti» se pide la ubicación solo una vez; si no hay permiso queda el botón manual
              if (k === 'nearby' && !user && !located.current) {
                located.current = true;
                locate(false);
              }
            }} className={`flex items-center justify-center gap-2 py-3.5 text-sm font-semibold ${tab === k ? 'text-brand' : 'text-muted'}`}>
            {k === 'map' ? <MapIcon size={16} aria-hidden /> : <MapPin size={16} aria-hidden />}
            {k === 'map' ? t('tabMap') : t('tabNearby')}
          </button>
        ))}
      </div>
    </section>
  );
}
