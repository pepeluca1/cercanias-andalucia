'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {ArrowDownUp, BusFront, Footprints, LocateFixed, MapPin, TramFront, TrainFront, X} from 'lucide-react';
import type {Stop} from '@/lib/types';
import {modeLabel} from '@/lib/regions-config';
import {formatDistance, normalize} from '@/lib/geo';
import type {Journey, RouteResponse} from '@/lib/routing/types';

type Point = {lat: number; lon: number; name: string};
type State = {status: 'idle'} | {status: 'loading'} | {status: 'error'} | {status: 'ready'; data: RouteResponse};

const MYLOC = '__me__';

const KIND_ICON = {train: TrainFront, metro: TramFront, emt: BusFront, bus: BusFront};
const kindOf = (s: Stop): 'train' | 'metro' | 'emt' | 'bus' => s.kind ?? 'train';

function StopField({label, value, onChange, stops, modeNames, myLocation, onMyLocation, placeholder, myLabel}: {label: string; value: Point | null; onChange: (p: Point | null) => void; stops: Stop[]; modeNames: Record<string, string>; myLocation?: boolean; onMyLocation?: () => void; placeholder: string; myLabel: string}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const shown = value ? value.name : text;
  const matches = useMemo(() => {
    const q = normalize(text.trim());
    if (q.length < 2) return [];
    const hit = stops.map((s) => ({s, n: normalize(s.name)})).filter((x) => x.n.includes(q));
    // primero los que empiezan por lo escrito, luego por modo (tren, metro, urbano, interurbano) y nombre
    const order = {train: 0, metro: 1, emt: 2, bus: 3};
    hit.sort((a, b) => Number(!a.n.startsWith(q)) - Number(!b.n.startsWith(q)) || order[kindOf(a.s)] - order[kindOf(b.s)] || a.n.localeCompare(b.n));
    return hit.slice(0, 8).map((x) => x.s);
  }, [text, stops]);
  return (
    <div>
      <div className="relative">
      <label className="sr-only">{label}</label>
      <MapPin size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-junta" />
      <input
        value={shown}
        onChange={(e) => {
          if (value) onChange(null);
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-10 text-sm outline-none focus:ring-2 focus:ring-brand/40"
      />
      {myLocation && (
        <button type="button" onClick={onMyLocation} aria-label={myLabel} title={myLabel} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-border/50">
          <LocateFixed size={16} />
        </button>
      )}
      </div>
      {open && !value && matches.length > 0 && (
        <ul className="mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-lg">
          {matches.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange({lat: s.lat, lon: s.lon, name: s.name});
                  setText('');
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-paper"
              >
                {(() => {
                  const Icon = KIND_ICON[kindOf(s)];
                  return <Icon size={15} className="shrink-0 text-brand" aria-hidden />;
                })()}
                <span className="truncate">{s.name}</span>
                <span className="ml-auto shrink-0 text-xs text-muted">{modeLabel(kindOf(s), s.nucleo, modeNames[kindOf(s)])}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function JourneyPlanner({stops, modeNames, message, user, onLocate, onJourney, onClose}: {stops: Stop[]; modeNames: Record<string, string>; message: string | null; user: {lat: number; lon: number} | null; onLocate: () => void; onJourney: (j: Journey | null) => void; onClose: () => void}) {
  const t = useTranslations('Route');
  const locale = useLocale();
  const [from, setFrom] = useState<Point | null>(null);
  const [to, setTo] = useState<Point | null>(null);
  const [state, setState] = useState<State>({status: 'idle'});
  const [pick, setPick] = useState<string | null>(null);
  const wantMe = useRef(false);

  const hour = useMemo(() => new Intl.DateTimeFormat(locale, {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'}), [locale]);
  const min = (s: number) => t('min', {n: Math.max(1, Math.round(s / 60))});

  // «Mi ubicación» pendiente de que llegue la posición
  useEffect(() => {
    if (wantMe.current && user) {
      wantMe.current = false;
      setFrom({lat: user.lat, lon: user.lon, name: t('myLocation')});
    }
  }, [user, t]);

  useEffect(() => {
    if (!from || !to) {
      setState({status: 'idle'});
      setPick(null);
      onJourney(null);
      return;
    }
    const ac = new AbortController();
    setState({status: 'loading'});
    const q = new URLSearchParams({fromLat: String(from.lat), fromLon: String(from.lon), toLat: String(to.lat), toLon: String(to.lon), fromName: from.name, toName: to.name, locale});
    fetch(`/api/ruta?${q}`, {signal: ac.signal})
      .then((r) => (r.ok ? (r.json() as Promise<RouteResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        setState({status: 'ready', data});
        const first = data.journeys.find((j) => j.id === data.recommendedId) ?? data.journeys[0] ?? null;
        setPick(first?.id ?? null);
        onJourney(first);
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setState({status: 'error'});
        onJourney(null);
      });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, locale]);

  useEffect(() => () => onJourney(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  const useMyLocation = () => {
    if (user) setFrom({lat: user.lat, lon: user.lon, name: t('myLocation')});
    else {
      wantMe.current = true;
      onLocate();
    }
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const summary = (j: Journey) =>
    j.legs.map((l, i) =>
      l.mode === 'transit' ? (
        <span key={i} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold text-white" style={{background: l.color ?? '#16202c'}}>
          <BusFront size={12} aria-hidden /> {l.routes?.join('/')}
        </span>
      ) : (
        <span key={i} className="inline-flex items-center text-muted" aria-label={t('walk')}>
          <Footprints size={14} aria-hidden />
        </span>
      )
    );

  const picked = state.status === 'ready' ? state.data.journeys.find((j) => j.id === pick) ?? null : null;

  return (
    <div className="flex max-h-[70dvh] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl md:max-h-none md:h-full md:rounded-none md:border-0 md:border-r">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="font-display text-lg font-bold">{t('title')}</h2>
        <button onClick={onClose} aria-label={t('close')} className="rounded-lg p-1.5 text-muted hover:bg-border/50">
          <X size={18} />
        </button>
      </div>
      <div className="space-y-2 overflow-y-auto p-3">
        <div className="flex items-start gap-1.5">
          <div className="min-w-0 flex-1 space-y-2">
            <StopField label={t('from')} placeholder={t('fromPlaceholder')} value={from} onChange={setFrom} stops={stops} modeNames={modeNames} myLocation onMyLocation={useMyLocation} myLabel={t('useMyLocation')} />
            <StopField label={t('to')} placeholder={t('toPlaceholder')} value={to} onChange={setTo} stops={stops} modeNames={modeNames} myLabel="" />
          </div>
          <button onClick={swap} aria-label={t('swap')} title={t('swap')} className="mt-8 rounded-lg p-2 text-muted hover:bg-border/50">
            <ArrowDownUp size={16} />
          </button>
        </div>

        {message && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{message}</p>}
        {state.status === 'idle' && <p className="px-1 py-2 text-sm text-muted">{t('hint')}</p>}
        {state.status === 'loading' && <p role="status" className="px-1 py-2 text-sm text-muted">{t('loading')}</p>}
        {state.status === 'error' && <p role="alert" className="px-1 py-2 text-sm text-red-700">{t('error')}</p>}
        {state.status === 'ready' && (
          <>
            {state.data.provider === 'mock' && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('demo')}</p>}
            {state.data.journeys.length === 0 ? (
              <p className="px-1 py-2 text-sm text-muted">{t('none')}</p>
            ) : (
              <ul className="space-y-2" aria-label={t('results')}>
                {state.data.journeys.map((j) => (
                  <li key={j.id}>
                    <button
                      onClick={() => {
                        setPick(j.id);
                        onJourney(j);
                      }}
                      aria-pressed={pick === j.id}
                      className={`w-full rounded-xl border p-3 text-left ${pick === j.id ? 'border-brand bg-brand/5' : 'border-border hover:bg-paper'}`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-lg font-bold">{min(j.totalSeconds)}</span>
                        <span className="text-xs text-muted">{hour.format(j.departureAt)} → {hour.format(j.arrivalAt)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{summary(j)}</div>
                      <p className="mt-1.5 text-xs text-muted">
                        {t('walking', {time: min(j.walkSeconds)})} · {t('transfers', {count: j.transfers})}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {picked && (
              <ol className="mt-1 space-y-2 border-t border-border pt-3 text-sm">
                {picked.legs.map((l, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-0.5 shrink-0 text-muted">{l.mode === 'transit' ? <BusFront size={15} aria-hidden /> : <Footprints size={15} aria-hidden />}</span>
                    <div>
                      {l.mode === 'transit' ? (
                        <>
                          <p className="font-semibold">{t('take', {route: l.routes?.join('/') ?? '', headsign: l.headsign ?? ''})}</p>
                          <p className="text-xs text-muted">{t('legTransit', {from: l.from.name, to: l.to.name, stops: l.stopCount ?? 0, time: hour.format(l.departureAt)})}</p>
                        </>
                      ) : (
                        <>
                          <p className="font-semibold">{t('walkTo', {name: l.to.name || to?.name || ''})}</p>
                          <p className="text-xs text-muted">{min(l.seconds)} · {formatDistance(l.distanceM)}</p>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </div>
  );
}
