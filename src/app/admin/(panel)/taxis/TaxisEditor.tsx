'use client';

import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Trash2, Upload} from 'lucide-react';
import {MAX_TAXI_CHARS, TAXI_CRS, type TaxiOptions, type TaxiRow} from '@/lib/taxis-config';
import {clearTaxiAreaAction, deleteTaxiAction, importTaxisAction} from './actions';

const input = 'h-9 w-full rounded-lg border border-border bg-paper px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-junta/40';

export default function TaxisEditor({areas, area, stops, total}: {areas: {id: string; name: string; count: number}[]; area: string; stops: TaxiRow[]; total: number}) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [mode, setMode] = useState<'replace' | 'add'>('replace');
  const [source, setSource] = useState<'file' | 'url'>('file');
  const [url, setUrl] = useState('');
  const [opt, setOpt] = useState<TaxiOptions>({});
  const setO = (k: keyof TaxiOptions, v: string) => setOpt((o) => ({...o, [k]: v}));
  const [confirmClear, setConfirmClear] = useState(false);
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [pending, start] = useTransition();
  const areaName = areas.find((a) => a.id === area)?.name ?? area;

  const readFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_TAXI_CHARS) return setMsg({ok: false, text: 'El fichero pesa más de 900 KB. Divídelo por zonas.'});
    setText(await f.text());
    setFileName(f.name);
    setMsg(null);
  };

  const load = () =>
    start(async () => {
      if (mode === 'replace' && total > 0 && !window.confirm(`Se sustituirán las ${total} paradas actuales de ${areaName}. ¿Continuar?`)) return;
      const res = await importTaxisAction(area, mode, source === 'url' ? {url} : {text}, opt);
      if (!res.ok) return setMsg({ok: false, text: res.error});
      const extra = [res.removed ? `${res.removed} sustituidas` : '', res.duplicates ? `${res.duplicates} repetidas` : '', res.invalid ? `${res.invalid} descartadas (sin coordenadas o fuera de Andalucía)` : ''].filter(Boolean);
      setMsg({ok: true, text: `${res.inserted} paradas cargadas en ${areaName}${extra.length ? ` · ${extra.join(' · ')}` : ''}.`});
      setText('');
      setFileName('');
      setUrl('');
      router.refresh();
    });

  const del = (id: number) =>
    start(async () => {
      const res = await deleteTaxiAction(id);
      setMsg(res.ok ? {ok: true, text: 'Parada borrada.'} : {ok: false, text: res.error});
      if (res.ok) router.refresh();
    });

  const clear = () =>
    start(async () => {
      const res = await clearTaxiAreaAction(area);
      setConfirmClear(false);
      setMsg(res.ok ? {ok: true, text: `Paradas de ${areaName} borradas.`} : {ok: false, text: res.error});
      if (res.ok) router.refresh();
    });

  return (
    <div className="mt-6 grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Área</span>
          <select value={area} onChange={(e) => router.push(`/admin/taxis?area=${e.target.value}`)} className={`${input} w-56`}>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.count})</option>)}
          </select>
        </label>
      </div>

      <section aria-labelledby="h-load" className="grid gap-3 rounded-2xl border border-border bg-paper p-4">
        <h2 id="h-load" className="font-display text-lg font-bold">Cargar paradas en {areaName}</h2>
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="sr-only">Origen de los datos</legend>
          <label className="flex items-center gap-2"><input type="radio" name="source" checked={source === 'file'} onChange={() => setSource('file')} className="accent-junta" /> Fichero o texto</label>
          <label className="flex items-center gap-2"><input type="radio" name="source" checked={source === 'url'} onChange={() => setSource('url')} className="accent-junta" /> Desde una URL</label>
        </fieldset>
        {source === 'url' ? (
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">URL https de un JSON o CSV (datos abiertos, Overpass…)</span>
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://datosabiertos.malaga.eu/recursos/transporte/paradasTaxis/da_transporte_paradasTaxi-25830.geojson" className={input} />
          </label>
        ) : (
          <>
        <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold hover:bg-border/40">
          <Upload size={16} aria-hidden /> Elegir fichero JSON (.geojson, .json) o CSV
          <input type="file" accept=".geojson,.json,.csv,.txt,application/json,text/csv" onChange={(e) => readFile(e.target.files?.[0])} className="sr-only" />
        </label>
        {fileName && <p className="text-xs text-muted">Fichero: {fileName}</p>}
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">…o pega aquí el contenido</span>
          <textarea rows={6} value={text} onChange={(e) => { setText(e.target.value); setFileName(''); }} placeholder={'[{"name":"Plaza de España","lat":36.5271,"lon":-6.2886}]\no un GeoJSON de Overpass, o un CSV: lat;lon;nombre'} className="w-full rounded-lg border border-border bg-surface p-2.5 font-mono text-xs outline-none focus:ring-2 focus:ring-junta/40" />
        </label>
          </>
        )}
        <details className="rounded-xl border border-border bg-surface p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Parámetros de lectura (opcional)</summary>
          <p className="mt-2 text-xs text-muted">Déjalos vacíos para la detección automática. Los nombres de campo distinguen la propiedad del JSON o la columna del CSV; admiten rutas como <code>tags.name</code>.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1"><span className="font-semibold">Campo del nombre</span><input value={opt.nameField ?? ''} onChange={(e) => setO('nameField', e.target.value)} placeholder="name · NOMBRE" className={input} /></label>
            <label className="grid gap-1"><span className="font-semibold">Campo del identificador</span><input value={opt.idField ?? ''} onChange={(e) => setO('idField', e.target.value)} placeholder="id" className={input} /></label>
            <label className="grid gap-1"><span className="font-semibold">Campo de latitud / Y</span><input value={opt.latField ?? ''} onChange={(e) => setO('latField', e.target.value)} placeholder="lat (si no va en la geometría)" className={input} /></label>
            <label className="grid gap-1"><span className="font-semibold">Campo de longitud / X</span><input value={opt.lonField ?? ''} onChange={(e) => setO('lonField', e.target.value)} placeholder="lon" className={input} /></label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="font-semibold">Sistema de coordenadas</span>
              <select value={TAXI_CRS.some((c) => c.code === (opt.crs ?? '')) ? (opt.crs ?? '') : 'other'} onChange={(e) => setO('crs', e.target.value === 'other' ? '25830' : e.target.value)} className={input}>
                {TAXI_CRS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                <option value="other">Otro código EPSG UTM…</option>
              </select>
            </label>
            {opt.crs && !TAXI_CRS.some((c) => c.code === opt.crs) && <label className="grid gap-1"><span className="font-semibold">Código EPSG</span><input value={opt.crs} onChange={(e) => setO('crs', e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={input} /></label>}
          </div>
        </details>
        <fieldset className="grid gap-1.5 text-sm">
          <legend className="font-semibold">Qué hacer con las que ya hay ({total})</legend>
          <label className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} className="accent-junta" /> Sustituirlas por las del fichero</label>
          <label className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === 'add'} onChange={() => setMode('add')} className="accent-junta" /> Añadir las nuevas (se ignoran las que están en la misma posición)</label>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={load} disabled={pending || (source === 'url' ? !url.trim() : !text.trim())} className="rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{pending ? 'Cargando…' : 'Cargar'}</button>
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-junta' : 'text-transport'}`}>{msg.text}</p>}
        </div>
        <p className="text-xs text-muted">Se aceptan puntos y también polígonos o líneas (se usa su centro). Solo se cargan las ubicaciones dentro de Andalucía. Máximo 3000 paradas y 900 KB por carga.</p>
      </section>

      <section aria-labelledby="h-list" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="h-list" className="font-display text-lg font-bold">Paradas de {areaName} ({total})</h2>
          {total > 0 && (confirmClear ? (
            <span className="flex items-center gap-2 text-sm">
              ¿Borrar las {total}?
              <button type="button" onClick={clear} disabled={pending} className="rounded-lg bg-transport px-3 py-1.5 font-semibold text-white disabled:opacity-50">Sí, borrar</button>
              <button type="button" onClick={() => setConfirmClear(false)} className="rounded-lg border border-border px-3 py-1.5 font-semibold">Cancelar</button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmClear(true)} className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold hover:bg-border/40">Vaciar el área</button>
          ))}
        </div>
        {stops.length === 0 ? (
          <p className="text-sm text-muted">Todavía no hay paradas de taxi en esta área.</p>
        ) : (
          <>
            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
              {stops.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{s.name ?? <span className="font-normal text-muted">Sin nombre</span>}</span>
                  <a href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}#map=18/${s.lat}/${s.lon}`} target="_blank" rel="noopener noreferrer" className="font-mono text-xs text-muted underline">{s.lat.toFixed(5)}, {s.lon.toFixed(5)}</a>
                  <button type="button" onClick={() => del(s.id)} disabled={pending} aria-label={`Borrar ${s.name ?? 'parada sin nombre'}`} className="rounded-lg p-1.5 text-muted hover:bg-border/50 hover:text-transport disabled:opacity-50"><Trash2 size={16} aria-hidden /></button>
                </li>
              ))}
            </ul>
            {total > stops.length && <p className="text-xs text-muted">Se muestran las primeras {stops.length} de {total}.</p>}
          </>
        )}
      </section>
    </div>
  );
}
