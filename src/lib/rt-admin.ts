import {unstable_cache} from 'next/cache';
import {eq} from 'drizzle-orm';
import {getDb, schema} from '@/db';
import {DEFAULT_RT, EMPTY_RT, hasAnyRt, rtUrlError, type RtUrls} from './rt-config';
import {EMT_AREAS} from './types';
import type {Actor, SaveResult} from './regions-admin';

const validArea = (a: string) => EMT_AREAS.some((x) => x.id === a);
const defaults = (area: string): RtUrls => DEFAULT_RT[area] ?? EMPTY_RT;

const loadAll = unstable_cache(
  async (): Promise<Record<string, RtUrls>> => {
    const rows = await getDb().select().from(schema.rtFeeds);
    return Object.fromEntries(rows.map((r) => [r.area, {vehicles: r.vehiclesUrl, trips: r.tripsUrl, alerts: r.alertsUrl}]));
  },
  ['rt-feeds'],
  {tags: ['rt'], revalidate: 3600}
);

/** URLs efectivas de un área: la fila del back-office si existe; si no, las de por defecto. Si la base de datos falla, las de por defecto. */
export async function getRtUrls(area: string): Promise<RtUrls> {
  if (!validArea(area)) return EMPTY_RT;
  try {
    return (await loadAll())[area] ?? defaults(area);
  } catch {
    return defaults(area);
  }
}

/** Áreas con algún feed de tiempo real configurado. */
export async function getRtAreas(): Promise<string[]> {
  const out: string[] = [];
  for (const a of EMT_AREAS) if (hasAnyRt(await getRtUrls(a.id))) out.push(a.id);
  return out;
}

export interface RtAdminRow {
  area: string;
  name: string;
  urls: RtUrls;
  /** true si hay una fila guardada (puede estar todo vacío); false = se usan los valores por defecto. */
  custom: boolean;
  defaults: RtUrls;
}

export async function listRt(): Promise<RtAdminRow[]> {
  const saved = await getDb().select().from(schema.rtFeeds);
  return EMT_AREAS.map((a) => {
    const r = saved.find((x) => x.area === a.id);
    return {area: a.id, name: a.name, custom: !!r, defaults: defaults(a.id), urls: r ? {vehicles: r.vehiclesUrl, trips: r.tripsUrl, alerts: r.alertsUrl} : defaults(a.id)};
  });
}

export function cleanRtUrls(input: Partial<RtUrls>): {ok: true; urls: RtUrls} | {ok: false; error: string} {
  const urls: RtUrls = {vehicles: (input.vehicles ?? '').trim(), trips: (input.trips ?? '').trim(), alerts: (input.alerts ?? '').trim()};
  for (const [k, label] of [['vehicles', 'Posiciones'], ['trips', 'Actualizaciones de viaje'], ['alerts', 'Avisos']] as const) {
    const e = rtUrlError(urls[k]);
    if (e) return {ok: false, error: `${label}: ${e}`};
  }
  return {ok: true, urls};
}

export async function saveRt(area: string, input: Partial<RtUrls>, actor: Actor): Promise<SaveResult> {
  if (!validArea(area)) return {ok: false, error: 'Área no válida.'};
  const c = cleanRtUrls(input);
  if (!c.ok) return c;
  const t = schema.rtFeeds;
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const before = (await tx.select().from(t).where(eq(t.area, area)))[0];
    const prev: RtUrls = before ? {vehicles: before.vehiclesUrl, trips: before.tripsUrl, alerts: before.alertsUrl} : defaults(area);
    if (before && prev.vehicles === c.urls.vehicles && prev.trips === c.urls.trips && prev.alerts === c.urls.alerts) return {ok: true, changed: false};
    await tx
      .insert(t)
      .values({area, vehiclesUrl: c.urls.vehicles, tripsUrl: c.urls.trips, alertsUrl: c.urls.alerts})
      .onConflictDoUpdate({target: t.area, set: {vehiclesUrl: c.urls.vehicles, tripsUrl: c.urls.trips, alertsUrl: c.urls.alerts, updatedAt: new Date()}});
    await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'rt.save', detail: {area, before: prev, after: c.urls}});
    return {ok: true, changed: true};
  });
}

/** Quita la configuración guardada: el área vuelve a usar las URLs por defecto. */
export async function resetRt(area: string, actor: Actor): Promise<SaveResult> {
  if (!validArea(area)) return {ok: false, error: 'Área no válida.'};
  const t = schema.rtFeeds;
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const rows = await tx.delete(t).where(eq(t.area, area)).returning({area: t.area});
    if (rows.length) await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'rt.reset', detail: {area}});
    return {ok: true, changed: rows.length > 0};
  });
}
