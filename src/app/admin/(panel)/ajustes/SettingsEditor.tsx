'use client';

import {useEffect, useState, useTransition} from 'react';
import {RotateCcw} from 'lucide-react';
import {DEFAULT_LOCATE_ZOOM, DEFAULT_STOP_ZOOM, ZOOM_MAX, ZOOM_MIN, clampZoom, type MapSettings} from '@/lib/map-settings';
import {saveMapSettingsAction} from './actions';

type AreaItem = {id: string; name: string; enabled: boolean};

const scale = (z: number) => (z < 8 ? 'región' : z < 11 ? 'provincia' : z < 13 ? 'ciudad' : z < 15 ? 'barrio' : z < 17 ? 'calles' : 'edificios');

function ZoomField({id, label, value, onChange, disabled}: {id: string; label: string; value: number; onChange: (n: number) => void; disabled?: boolean}) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${disabled ? 'opacity-50' : ''}`}>
      <input
        id={`${id}-r`}
        type="range"
        min={ZOOM_MIN}
        max={ZOOM_MAX}
        step={0.5}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(clampZoom(+e.target.value))}
        aria-label={`${label} (deslizador)`}
        className="min-w-40 flex-1 accent-junta"
      />
      <input
        id={`${id}-n`}
        type="number"
        min={ZOOM_MIN}
        max={ZOOM_MAX}
        step={0.5}
        value={value}
        disabled={disabled}
        onChange={(e) => e.target.value !== '' && Number.isFinite(+e.target.value) && onChange(clampZoom(+e.target.value))}
        aria-label={label}
        className="w-20 rounded-lg border border-border bg-paper px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-junta/40"
      />
      <span className="w-20 text-xs text-muted">{scale(value)}</span>
    </div>
  );
}

export default function SettingsEditor({initial, areas}: {initial: MapSettings; areas: AreaItem[]}) {
  const [saved, setSaved] = useState(initial);
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const set = (p: Partial<MapSettings>) => {
    setS((prev) => ({...prev, ...p}));
    setMsg(null);
  };
  const setArea = (id: string, z: number | null) => {
    const next = {...s.areaZoom};
    if (z === null) delete next[id];
    else next[id] = z;
    set({areaZoom: next});
  };

  const doSave = () =>
    start(async () => {
      const res = await saveMapSettingsAction({locateZoom: s.locateZoom, stopZoom: s.stopZoom, areaZoom: Object.fromEntries(areas.map((a) => [a.id, s.areaZoom[a.id] ?? null]))});
      if (res.ok) {
        setSaved(s);
        setMsg({ok: true, text: res.changed ? 'Guardado. Ya se ve en el mapa.' : 'Sin cambios.'});
      } else setMsg({ok: false, text: res.error});
    });

  return (
    <div className="mt-6 grid gap-5">
      <section aria-labelledby="h-locate" className="rounded-2xl border border-border bg-paper p-4">
        <h2 id="h-locate" className="font-display text-lg font-bold">Botón de posicionamiento</h2>
        <p className="mt-0.5 text-sm text-muted">Zoom al que se acerca el mapa cuando alguien pulsa el icono «Mi ubicación». Más alto = más cerca.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ZoomField id="locate" label="Zoom al localizar" value={s.locateZoom} onChange={(n) => set({locateZoom: n})} />
          {s.locateZoom !== DEFAULT_LOCATE_ZOOM && (
            <button type="button" onClick={() => set({locateZoom: DEFAULT_LOCATE_ZOOM})} title={`Restaurar (${DEFAULT_LOCATE_ZOOM})`} aria-label={`Restaurar el valor original (${DEFAULT_LOCATE_ZOOM})`} className="rounded-lg p-1.5 text-muted hover:bg-border/50">
              <RotateCcw size={16} />
            </button>
          )}
        </div>
      </section>

      <section aria-labelledby="h-stop" className="rounded-2xl border border-border bg-paper p-4">
        <h2 id="h-stop" className="font-display text-lg font-bold">Elegir una parada</h2>
        <p className="mt-0.5 text-sm text-muted">Zoom al que se acerca el mapa cuando alguien elige una parada desde «Cerca de ti» o desde el buscador. Al tocar una parada directamente en el mapa no se cambia el zoom a la fuerza.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ZoomField id="stop" label="Zoom al elegir una parada" value={s.stopZoom} onChange={(n) => set({stopZoom: n})} />
          {s.stopZoom !== DEFAULT_STOP_ZOOM && (
            <button type="button" onClick={() => set({stopZoom: DEFAULT_STOP_ZOOM})} title={`Restaurar (${DEFAULT_STOP_ZOOM})`} aria-label={`Restaurar el valor original (${DEFAULT_STOP_ZOOM})`} className="rounded-lg p-1.5 text-muted hover:bg-border/50">
              <RotateCcw size={16} />
            </button>
          )}
        </div>
      </section>

      <section aria-labelledby="h-areas" className="rounded-2xl border border-border bg-paper p-4">
        <h2 id="h-areas" className="font-display text-lg font-bold">Zoom al elegir un área</h2>
        <p className="mt-0.5 text-sm text-muted">
          Con «Automático» el mapa encuadra todas las paradas del área. Si fijas un zoom, el mapa se centra en el área y se acerca a ese nivel.
        </p>
        <ul className="mt-3 grid gap-2">
          {areas.map((a) => {
            const custom = a.id in s.areaZoom;
            return (
              <li key={a.id} className={`rounded-xl border border-border bg-surface p-2.5 ${a.enabled ? '' : 'opacity-70'}`}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="w-44 min-w-0">
                    <p className="truncate text-sm font-semibold">{a.name}</p>
                    <p className="font-mono text-[11px] text-muted">{a.id}{!a.enabled && ' · oculta'}</p>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={!custom} onChange={(e) => setArea(a.id, e.target.checked ? null : 11)} className="h-4 w-4 accent-junta" />
                    Automático
                  </label>
                  <div className="min-w-0 flex-1">
                    <ZoomField id={`area-${a.id}`} label={`Zoom de ${a.name}`} value={s.areaZoom[a.id] ?? 11} disabled={!custom} onChange={(n) => setArea(a.id, n)} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={doSave} disabled={!dirty || pending} className="rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? 'Guardando…' : 'Guardar cambios'}
        </button>
        {dirty && !pending && <span className="text-sm text-amber-700">Cambios sin guardar</span>}
        {dirty && !pending && (
          <button onClick={() => { setS(saved); setMsg(null); }} className="text-sm text-muted underline">Descartar</button>
        )}
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-junta' : 'text-transport'}`}>{msg.text}</p>}
      </div>
    </div>
  );
}
