'use client';

import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {RT_KINDS, type RtKind, type RtUrls} from '@/lib/rt-config';
import type {RtAdminRow} from '@/lib/rt-admin';
import {resetRtAction, saveRtAction, testRtAction, type RtTest} from './actions';

const input = 'h-9 w-full rounded-lg border border-border bg-paper px-2.5 py-1.5 font-mono text-xs outline-none focus:ring-2 focus:ring-junta/40';
const same = (a: RtUrls, b: RtUrls) => a.vehicles === b.vehicles && a.trips === b.trips && a.alerts === b.alerts;

function AreaCard({row}: {row: RtAdminRow}) {
  const router = useRouter();
  const [urls, setUrls] = useState<RtUrls>(row.urls);
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [test, setTest] = useState<RtTest | null>(null);
  const [pending, start] = useTransition();
  const dirty = !same(urls, row.urls);

  const save = () =>
    start(async () => {
      const r = await saveRtAction(row.area, urls);
      setMsg(r.ok ? {ok: true, text: r.changed ? 'Guardado.' : 'Sin cambios.'} : {ok: false, text: r.error});
      if (r.ok) router.refresh();
    });
  const reset = () =>
    start(async () => {
      const r = await resetRtAction(row.area);
      if (r.ok) {
        setUrls(row.defaults);
        setMsg({ok: true, text: 'Restauradas las URLs por defecto.'});
        router.refresh();
      } else setMsg({ok: false, text: r.error});
    });
  const run = () =>
    start(async () => {
      setTest(null);
      setTest(await testRtAction(row.area, urls));
    });

  return (
    <section aria-labelledby={`rt-${row.area}`} className="grid gap-3 rounded-2xl border border-border bg-paper p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`rt-${row.area}`} className="font-display text-lg font-bold">{row.name}</h2>
        <span className="text-xs text-muted">{row.custom ? 'Configuración propia' : Object.values(row.defaults).some(Boolean) ? 'URLs por defecto' : 'Sin tiempo real'}</span>
      </div>
      {RT_KINDS.map((k) => (
        <label key={k.id} className="grid gap-1 text-sm">
          <span className="font-semibold">{k.label} <span className="font-normal text-muted">· {k.hint}</span></span>
          <input type="url" value={urls[k.id]} onChange={(e) => setUrls((u) => ({...u, [k.id as RtKind]: e.target.value}))} placeholder="https://…  (vacío = desactivado)" className={input} spellCheck={false} />
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={save} disabled={pending || !dirty} className="rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Guardar</button>
        <button type="button" onClick={run} disabled={pending} className="rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-border/40 disabled:opacity-50">{pending ? 'Trabajando…' : 'Probar'}</button>
        {(row.custom || dirty) && <button type="button" onClick={reset} disabled={pending} className="rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-border/40 disabled:opacity-50">Restaurar por defecto</button>}
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-junta' : 'text-transport'}`}>{msg.text}</p>}
      </div>
      {test && (
        <div className="rounded-xl border border-border bg-surface p-3 text-sm" role="status">
          {!test.ok ? (
            <p className="text-transport">{test.error}</p>
          ) : (
            <ul className="grid gap-1.5">
              {RT_KINDS.map((k) => {
                const r = test.result[k.id];
                return (
                  <li key={k.id}>
                    <span className="font-semibold">{k.label}: </span>
                    {r?.disabled ? <span className="text-muted">desactivado</span> : r?.ok ? (
                      <span>
                        <span className="text-junta">responde</span> · {Object.entries(r.stats ?? {}).map(([n, v]) => `${n}: ${v}`).join(' · ')}
                        {r.headerTimestamp ? ` · feed de ${new Date(r.headerTimestamp * 1000).toLocaleTimeString('es-ES')}` : ''}
                      </span>
                    ) : (
                      <span className="text-transport">error — {r?.error}</span>
                    )}
                  </li>
                );
              })}
              <li className="text-xs text-muted">«matchedLine» son los elementos cuyo route_id coincide con una línea del GTFS importado; si es 0 con entidades &gt; 0, los identificadores no coinciden.</li>
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export default function RtEditor({rows}: {rows: RtAdminRow[]}) {
  return <div className="mt-6 grid gap-5">{rows.map((r) => <AreaCard key={r.area + JSON.stringify(r.urls)} row={r} />)}</div>;
}
