'use client';

import {useEffect, useState, useTransition} from 'react';
import type {FeedAdminRow, RunRow} from '@/lib/feeds-admin';
import {importFeedsAction, saveFeedsAction} from './actions';

const fmt = new Intl.DateTimeFormat('es-ES', {timeZone: 'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short'});
const day = new Intl.DateTimeFormat('es-ES', {timeZone: 'Europe/Madrid', dateStyle: 'medium'});
const when = (iso: string | null, d = false) => (iso ? (d ? day : fmt).format(new Date(iso)) : '—');
const field = 'w-full rounded-lg border border-border bg-paper px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-junta/40';
const STATUS: Record<string, string> = {ok: 'text-junta', error: 'text-transport', skipped: 'text-muted', running: 'text-amber-700'};
const STATUS_TXT: Record<string, string> = {ok: 'Importado', error: 'Error', skipped: 'Sin cambios', running: 'En curso'};

type Draft = {key: string; enabled: boolean; napDatasetId: string; sourceUrl: string};
const toDraft = (f: FeedAdminRow): Draft => ({key: f.key, enabled: f.enabled, napDatasetId: f.napDatasetId?.toString() ?? '', sourceUrl: f.sourceUrl ?? ''});

export default function FeedsEditor({feeds, runs}: {feeds: FeedAdminRow[]; runs: RunRow[]}) {
  const [saved, setSaved] = useState(feeds.map(toDraft));
  const [draft, setDraft] = useState(saved);
  const [force, setForce] = useState(false);
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const patch = (key: string, p: Partial<Draft>) => {
    setDraft((d) => d.map((x) => (x.key === key ? {...x, ...p} : x)));
    setMsg(null);
  };

  const save = () =>
    start(async () => {
      const items = draft.map((d) => ({key: d.key, enabled: d.enabled, napDatasetId: d.napDatasetId.trim() ? Number(d.napDatasetId) : null, sourceUrl: d.sourceUrl.trim() || null}));
      if (items.some((i) => i.napDatasetId !== null && !Number.isInteger(i.napDatasetId))) return setMsg({ok: false, text: 'El id del conjunto de datos debe ser un número entero.'});
      const res = await saveFeedsAction({items});
      if (res.ok) {
        setSaved(draft);
        setMsg({ok: true, text: res.changed ? 'Guardado. La próxima importación usará estos orígenes.' : 'Sin cambios.'});
      } else setMsg({ok: false, text: res.error});
    });

  const run = (feed: string) =>
    start(async () => {
      const res = await importFeedsAction({feed, force});
      setMsg(res.ok ? {ok: true, text: res.message ?? 'Solicitado.'} : {ok: false, text: res.error});
    });

  return (
    <div className="mt-6 grid gap-5">
      <ul className="grid gap-3">
        {feeds.map((f) => {
          const d = draft.find((x) => x.key === f.key)!;
          return (
            <li key={f.key} className={`rounded-2xl border border-border bg-paper p-4 ${d.enabled ? '' : 'opacity-70'}`}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-lg font-bold">{f.name}</h2>
                {f.status && <span className={`text-sm font-semibold ${STATUS[f.status] ?? ''}`}>{STATUS_TXT[f.status] ?? f.status}</span>}
                <label className="ml-auto flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={d.enabled} onChange={(e) => patch(f.key, {enabled: e.target.checked})} className="h-4 w-4 accent-junta" />
                  Activa
                </label>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr]">
                <label className="grid gap-1 text-sm font-medium">
                  Id en el NAP
                  <input inputMode="numeric" value={d.napDatasetId} onChange={(e) => patch(f.key, {napDatasetId: e.target.value.replace(/\D/g, '')})} placeholder="p. ej. 1234" className={field} />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  URL directa (solo si no se usa el NAP; https)
                  <input type="url" value={d.sourceUrl} onChange={(e) => patch(f.key, {sourceUrl: e.target.value})} placeholder="https://…/google_transit.zip" className={field} />
                </label>
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm text-muted sm:grid-cols-2">
                <div>Actualizado en origen: <span className="text-ink">{when(f.remoteUpdatedAt)}</span></div>
                <div>Última importación: <span className="text-ink">{when(f.importedAt)}</span></div>
                <div>Última comprobación: <span className="text-ink">{when(f.checkedAt)}</span></div>
                <div>Vigencia: <span className="text-ink">{f.validFrom ? `${when(f.validFrom, true)} – ${when(f.validTo, true)}` : '—'}</span></div>
                <div>Paradas / líneas: <span className="text-ink">{f.stops ?? '—'} / {f.lines ?? '—'}</span></div>
              </dl>
              {f.status === 'error' && f.message && <p role="alert" className="mt-2 text-sm text-transport">{f.message}</p>}
              <button onClick={() => run(f.key)} disabled={pending || dirty} title={dirty ? 'Guarda los cambios antes de importar' : undefined} className="mt-3 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm font-semibold hover:bg-paper disabled:opacity-50">
                Importar ahora
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={save} disabled={!dirty || pending} className="rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? 'Un momento…' : 'Guardar cambios'}
        </button>
        {dirty && !pending && <span className="text-sm text-amber-700">Cambios sin guardar</span>}
        {dirty && !pending && <button onClick={() => { setDraft(saved); setMsg(null); }} className="text-sm text-muted underline">Descartar</button>}
        <span className="mx-2 hidden h-5 w-px bg-border sm:block" />
        <button onClick={() => run('all')} disabled={pending || dirty} className="rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold hover:bg-paper disabled:opacity-50">
          Importar todas
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} className="h-4 w-4 accent-junta" />
          Forzar (reimportar aunque no haya cambios)
        </label>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-junta' : 'text-transport'}`}>{msg.text}</p>}
      </div>

      <section aria-labelledby="h-runs">
        <h2 id="h-runs" className="font-display text-lg font-bold">Últimas importaciones</h2>
        {runs.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Todavía no se ha importado nada.</p>
        ) : (
          <ol className="mt-2 grid gap-2">
            {runs.map((r) => (
              <li key={r.id} className="rounded-xl border border-border bg-surface p-3 text-sm">
                <p>
                  <span className="font-mono text-xs text-muted">{when(r.startedAt)}</span> · {feeds.find((f) => f.key === r.feedKey)?.name ?? r.feedKey} ·{' '}
                  <span className={`font-semibold ${STATUS[r.status] ?? ''}`}>{STATUS_TXT[r.status] ?? r.status}</span>
                  <span className="text-muted"> · {r.trigger}</span>
                </p>
                {r.message && <p className="mt-0.5 text-muted">{r.message}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
