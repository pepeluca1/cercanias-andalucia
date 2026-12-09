'use client';

import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Pencil, Plus, Trash2} from 'lucide-react';
import {EVENT_CATEGORIES, EVENT_CITIES, type EventCategory} from '@/lib/events-config';
import type {EventRow} from '@/lib/events-admin';
import {deleteEventAction, saveEventAction} from './actions';

const CATEGORY_LABEL: Record<EventCategory, string> = {music: 'Música', arts: 'Teatro y artes', exhibition: 'Exposiciones', family: 'Familia y talleres', fair: 'Ferias y jornadas', sports: 'Deportes', other: 'Otros'};
const cityName = (id: string) => EVENT_CITIES.find((c) => c.id === id)?.name ?? id;
const fmt = (d: string) => new Intl.DateTimeFormat('es-ES', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'}).format(new Date(d));

type Form = {
  title: string; description: string; category: EventCategory; city: string; venue: string; address: string; lat: string; lon: string;
  startDate: string; endDate: string; timeText: string; free: boolean; priceFrom: string; url: string; imageUrl: string; published: boolean;
};

const empty = (today: string): Form => ({title: '', description: '', category: 'music', city: EVENT_CITIES[0].id, venue: '', address: '', lat: '', lon: '', startDate: today, endDate: '', timeText: '', free: false, priceFrom: '', url: '', imageUrl: '', published: true});
const fromRow = (r: EventRow): Form => ({
  title: r.title, description: r.description ?? '', category: (EVENT_CATEGORIES as readonly string[]).includes(r.category) ? (r.category as EventCategory) : 'other', city: r.city, venue: r.venue ?? '', address: r.address ?? '',
  lat: r.lat?.toString() ?? '', lon: r.lon?.toString() ?? '', startDate: r.startDate, endDate: r.endDate ?? '', timeText: r.timeText ?? '', free: r.free, priceFrom: r.priceFrom?.toString() ?? '', url: r.url ?? '', imageUrl: r.imageUrl ?? '', published: r.published
});

const input = 'h-9 w-full rounded-lg border border-border bg-paper px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-junta/40';

function Field({label, hint, children}: {label: string; hint?: string; children: React.ReactNode}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export default function EventsEditor({events, today}: {events: EventRow[]; today: string}) {
  const router = useRouter();
  const [editing, setEditing] = useState<{id: number | null; form: Form} | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [pending, start] = useTransition();

  const isPast = (e: EventRow) => (e.endDate ?? e.startDate) < today;
  const shown = events.filter((e) => showPast || !isPast(e)).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setEditing((s) => (s ? {...s, form: {...s.form, [k]: v}} : s));

  const save = () =>
    start(async () => {
      if (!editing) return;
      const res = await saveEventAction(editing.id, editing.form);
      if (res.ok) {
        setMsg({ok: true, text: editing.id === null ? 'Evento creado.' : 'Evento guardado.'});
        setEditing(null);
        router.refresh();
      } else setMsg({ok: false, text: res.error});
    });

  const del = (id: number) =>
    start(async () => {
      const res = await deleteEventAction(id);
      setConfirmDel(null);
      setMsg(res.ok ? {ok: true, text: 'Evento borrado.'} : {ok: false, text: res.error});
      if (res.ok) router.refresh();
    });

  const f = editing?.form;
  return (
    <div className="mt-6 grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setEditing({id: null, form: empty(today)}); setMsg(null); }} className="inline-flex items-center gap-1.5 rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white">
          <Plus size={16} aria-hidden /> Nuevo evento
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} className="h-4 w-4 accent-junta" /> Ver también los ya pasados
        </label>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-junta' : 'text-transport'}`}>{msg.text}</p>}
      </div>

      {editing && f && (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-4 rounded-2xl border border-border bg-paper p-4" aria-label={editing.id === null ? 'Nuevo evento' : 'Editar evento'}>
          <h2 className="font-display text-lg font-bold">{editing.id === null ? 'Nuevo evento' : 'Editar evento'}</h2>
          <Field label="Título"><input required maxLength={140} value={f.title} onChange={(e) => set('title', e.target.value)} className={input} /></Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label="Ciudad">
              <select value={f.city} onChange={(e) => set('city', e.target.value)} className={input}>
                {EVENT_CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Categoría">
              <select value={f.category} onChange={(e) => set('category', e.target.value as EventCategory)} className={input}>
                {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </Field>
            <Field label="Fecha de inicio"><input required type="date" value={f.startDate} onChange={(e) => set('startDate', e.target.value)} className={input} /></Field>
            <Field label="Fecha de fin" hint="Solo si dura varios días (feria, exposición)."><input type="date" min={f.startDate} value={f.endDate} onChange={(e) => set('endDate', e.target.value)} className={input} /></Field>
            <Field label="Horario" hint="Texto libre: «21:00», «De 10 a 14 h»."><input maxLength={60} value={f.timeText} onChange={(e) => set('timeText', e.target.value)} className={input} /></Field>
            <Field label="Lugar"><input maxLength={120} value={f.venue} onChange={(e) => set('venue', e.target.value)} className={input} /></Field>
          </div>
          <Field label="Descripción" hint="Breve: se muestra recortada en la tarjeta."><textarea rows={3} maxLength={2000} value={f.description} onChange={(e) => set('description', e.target.value)} className={`${input} h-auto`} /></Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label="Enlace (entradas o más información)" hint="Dirección completa: https://…"><input type="url" value={f.url} onChange={(e) => set('url', e.target.value)} className={input} /></Field>
            <Field label="Imagen" hint="Dirección completa de una imagen apaisada (opcional)."><input type="url" value={f.imageUrl} onChange={(e) => set('imageUrl', e.target.value)} className={input} /></Field>
            <Field label="Precio desde (€)"><input type="number" min={0} step="0.01" value={f.priceFrom} disabled={f.free} onChange={(e) => set('priceFrom', e.target.value)} className={`${input} disabled:opacity-50`} /></Field>
            <label className="flex items-center gap-2 self-end pb-1.5 text-sm font-semibold">
              <input type="checkbox" checked={f.free} onChange={(e) => { set('free', e.target.checked); if (e.target.checked) set('priceFrom', ''); }} className="h-4 w-4 accent-junta" /> Entrada gratuita
            </label>
            <Field label="Dirección" hint="Solo informativa."><input maxLength={200} value={f.address} onChange={(e) => set('address', e.target.value)} className={input} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Latitud"><input inputMode="decimal" value={f.lat} onChange={(e) => set('lat', e.target.value)} className={input} /></Field>
              <Field label="Longitud"><input inputMode="decimal" value={f.lon} onChange={(e) => set('lon', e.target.value)} className={input} /></Field>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={f.published} onChange={(e) => set('published', e.target.checked)} className="h-4 w-4 accent-junta" /> Publicado (si lo desmarcas queda oculto en la web)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={pending} className="rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{pending ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" onClick={() => { setEditing(null); setMsg(null); }} className="text-sm text-muted underline">Cancelar</button>
            {msg && !msg.ok && <p role="alert" className="text-sm text-transport">{msg.text}</p>}
          </div>
        </form>
      )}

      {shown.length === 0 ? (
        <p className="text-sm text-muted">Todavía no hay eventos {showPast ? '' : 'próximos '}añadidos a mano.</p>
      ) : (
        <ul className="grid gap-2">
          {shown.map((e) => (
            <li key={e.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-surface p-3 ${isPast(e) || !e.published ? 'opacity-60' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{e.title}</p>
                <p className="text-xs text-muted">
                  {fmt(e.startDate)}{e.endDate ? ` → ${fmt(e.endDate)}` : ''} · {cityName(e.city)} · {CATEGORY_LABEL[e.category as EventCategory] ?? e.category}
                  {e.free && ' · Gratis'}{!e.published && ' · Oculto'}{isPast(e) && ' · Pasado'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => { setEditing({id: e.id, form: fromRow(e)}); setMsg(null); window.scrollTo({top: 0, behavior: 'smooth'}); }} aria-label={`Editar ${e.title}`} className="rounded-lg border border-border p-2 text-muted hover:bg-paper"><Pencil size={15} aria-hidden /></button>
                {confirmDel === e.id ? (
                  <>
                    <button type="button" disabled={pending} onClick={() => del(e.id)} className="rounded-lg bg-transport px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Borrar</button>
                    <button type="button" onClick={() => setConfirmDel(null)} className="text-sm text-muted underline">No</button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmDel(e.id)} aria-label={`Borrar ${e.title}`} className="rounded-lg border border-border p-2 text-muted hover:bg-paper"><Trash2 size={15} aria-hidden /></button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
