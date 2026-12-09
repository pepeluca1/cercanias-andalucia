'use client';

import {useEffect, useState, useTransition} from 'react';
import {DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent} from '@dnd-kit/core';
import {SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {GripVertical, RotateCcw} from 'lucide-react';
import {hasData, type RegionMode} from '@/lib/regions-config';
import type {AreaAdminRow} from '@/lib/regions-admin';
import {saveAreasAction, saveModesAction} from './actions';

type Item = Omit<AreaAdminRow, 'sortOrder' | 'modes'> & {modes?: AreaAdminRow['modes']};
const MODE_NAME: Record<RegionMode, string> = {train: 'Cercanías', metro: 'Metro', emt: 'Urbano', bus: 'Metropolitano'};

function Row({item, onChange}: {item: Item; onChange: (patch: Partial<Item>) => void}) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({id: item.id});
  return (
    <li
      ref={setNodeRef}
      style={{transform: CSS.Transform.toString(transform), transition}}
      className={`rounded-xl border border-border bg-surface p-2.5 ${isDragging ? 'z-10 shadow-lg' : ''} ${item.enabled ? '' : 'opacity-70'}`}
    >
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`Reordenar ${item.name}`} className="cursor-grab touch-none rounded-lg p-1.5 text-muted hover:bg-border/50 active:cursor-grabbing" {...attributes} {...listeners}>
          <GripVertical size={18} />
        </button>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <input type="checkbox" checked={item.enabled} onChange={(e) => onChange({enabled: e.target.checked})} className="h-4 w-4 accent-junta" />
          <span className="sr-only sm:not-sr-only">Visible</span>
        </label>
        <div className="min-w-0 flex-1">
          <input
            value={item.name}
            maxLength={40}
            onChange={(e) => onChange({name: e.target.value})}
            aria-label={`Nombre de ${item.defaultName}`}
            className="w-full rounded-lg border border-border bg-paper px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-junta/40"
          />
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted">{item.id}{item.name !== item.defaultName && ` · original: ${item.defaultName}`}</p>
        </div>
        {item.name !== item.defaultName && (
          <button type="button" onClick={() => onChange({name: item.defaultName})} aria-label={`Restaurar el nombre original de ${item.defaultName}`} title="Restaurar nombre original" className="rounded-lg p-1.5 text-muted hover:bg-border/50">
            <RotateCcw size={16} />
          </button>
        )}
      </div>
      {item.modes && (
        <fieldset className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2 pl-9 text-sm">
          <legend className="sr-only">Modos de {item.name}</legend>
          <span className="text-xs text-muted">Modos:</span>
          {item.modes.map((m) => (
            <label key={m.id} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={m.enabled}
                onChange={(e) => onChange({modes: item.modes!.map((x) => (x.id === m.id ? {...x, enabled: e.target.checked} : x))})}
                className="h-4 w-4 accent-junta"
              />
              {MODE_NAME[m.id]}
              {!hasData(item.id, m.id) && <span className="text-xs text-muted">(sin datos)</span>}
            </label>
          ))}
        </fieldset>
      )}
    </li>
  );
}

function Master({id, title, hint, initial, save}: {id: string; title: string; hint: string; initial: Item[]; save: (items: Item[]) => Promise<{ok: true; changed: boolean} | {ok: false; error: string}>}) {
  const [saved, setSaved] = useState(initial);
  const [items, setItems] = useState(initial);
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [pending, start] = useTransition();
  const sensors = useSensors(useSensor(PointerSensor, {activationConstraint: {distance: 4}}), useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}));
  const dirty = JSON.stringify(items) !== JSON.stringify(saved);

  // Avisa si se intenta cerrar o recargar la pestaña con cambios sin guardar
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const onDragEnd = (e: DragEndEvent) => {
    const {active, over} = e;
    if (!over || active.id === over.id) return;
    setItems((prev) => arrayMove(prev, prev.findIndex((i) => i.id === active.id), prev.findIndex((i) => i.id === over.id)));
    setMsg(null);
  };
  const patch = (itemId: string, p: Partial<Item>) => {
    setItems((prev) => prev.map((i) => (i.id === itemId ? {...i, ...p} : i)));
    setMsg(null);
  };
  const doSave = () =>
    start(async () => {
      const res = await save(items);
      if (res.ok) {
        const trimmed = items.map((i) => ({...i, name: i.name.trim()}));
        setSaved(trimmed);
        setItems(trimmed);
        setMsg({ok: true, text: res.changed ? 'Guardado. Ya se ve en el mapa.' : 'Sin cambios.'});
      } else setMsg({ok: false, text: res.error});
    });

  return (
    <section aria-labelledby={`h-${id}`} className="rounded-2xl border border-border bg-paper p-4">
      <h2 id={`h-${id}`} className="font-display text-lg font-bold">{title}</h2>
      <p className="mt-0.5 text-sm text-muted">{hint}</p>
      <DndContext id={`dnd-${id}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ul className="mt-3 grid gap-2">
            {items.map((i) => (
              <Row key={i.id} item={i} onChange={(p) => patch(i.id, p)} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={doSave} disabled={!dirty || pending} className="rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? 'Guardando…' : 'Guardar cambios'}
        </button>
        {dirty && !pending && <span className="text-sm text-amber-700">Cambios sin guardar</span>}
        {dirty && !pending && (
          <button onClick={() => { setItems(saved); setMsg(null); }} className="text-sm text-muted underline">Descartar</button>
        )}
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-junta' : 'text-transport'}`}>{msg.text}</p>}
      </div>
    </section>
  );
}

export default function ZonesEditor({areas, modes}: {areas: AreaAdminRow[]; modes: Omit<AreaAdminRow, "modes">[]}) {
  const strip = (r: Item): Item => r;
  return (
    <div className="mt-6 grid gap-5">
      <Master
        id="areas"
        title="Maestro de áreas"
        hint="Cada área indica además qué modos de transporte ofrece."
        initial={areas.map(({sortOrder: _s, ...r}) => r)}
        save={(items) => saveAreasAction({items: items.map((i) => ({id: i.id, name: i.name, enabled: i.enabled, modes: i.modes ?? []}))})}
      />
      <Master
        id="modes"
        title="Maestro de modos"
        hint="Si desactivas un modo desaparece del mapa en todas las áreas."
        initial={modes.map(({sortOrder: _s, ...r}) => strip(r))}
        save={(items) => saveModesAction({items: items.map((i) => ({id: i.id, name: i.name, enabled: i.enabled}))})}
      />
    </div>
  );
}
