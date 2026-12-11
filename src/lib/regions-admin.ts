import {desc, eq, sql} from 'drizzle-orm';
import {z} from 'zod';
import {getDb, schema} from '@/db';
import {DEFAULT_LINKS, REGION_MODES, type AreaLink, type MasterRow, type RegionMode} from './regions-config';

const {areas, modes, areaModes, auditLog} = schema;

const name = z.string().trim().min(1, 'El nombre no puede estar vacío').max(40, 'El nombre admite 40 caracteres como máximo').regex(/^[^\u0000-\u001f<>]+$/, 'El nombre tiene caracteres no permitidos');
const item = z.object({id: z.string().min(1).max(40), name, enabled: z.boolean()});

export const saveAreasSchema = z.object({
  items: z.array(item.extend({modes: z.array(z.object({id: z.enum(REGION_MODES as [RegionMode, ...RegionMode[]]), enabled: z.boolean()})).max(4)})).min(1).max(30)
});
export const saveModesSchema = z.object({items: z.array(item).min(1).max(10)});
export type SaveResult = {ok: true; changed: boolean} | {ok: false; error: string};
export type Actor = {id: string; email: string};
export interface AreaAdminRow extends MasterRow {
  modes: {id: RegionMode; enabled: boolean}[];
}

const toRow = (r: typeof areas.$inferSelect): MasterRow => ({id: r.id, name: r.name, defaultName: r.defaultName, enabled: r.enabled, sortOrder: r.sortOrder});

export async function listAreas(): Promise<AreaAdminRow[]> {
  const db = getDb();
  const [rows, links] = await Promise.all([db.select().from(areas).orderBy(areas.sortOrder), db.select().from(areaModes)]);
  return rows.map((r) => ({
    ...toRow(r),
    modes: REGION_MODES.flatMap((m) => {
      const l = links.find((x) => x.areaId === r.id && x.modeId === m);
      return l ? [{id: m, enabled: l.enabled}] : [];
    })
  }));
}
export async function listModes(): Promise<MasterRow[]> {
  return (await getDb().select().from(modes).orderBy(modes.sortOrder)).map(toRow);
}

const validate = (parsedIds: string[], currentIds: string[]) => new Set(parsedIds).size === parsedIds.length && parsedIds.length === currentIds.length && parsedIds.every((i) => currentIds.includes(i));
const NOT_MATCH = 'Los elementos no coinciden con los existentes: aquí solo se pueden editar, no crear ni eliminar.';
const NEED_ONE = 'Debe quedar al menos un área activa con algún modo activo.';

/** Comprueba que el mapa tendría algo que mostrar: un área activa con un modo activo asociado. */
function hasService(a: {id: string; enabled: boolean}[], m: {id: string; enabled: boolean}[], l: {areaId: string; modeId: string; enabled: boolean}[]) {
  return a.some((x) => x.enabled && l.some((k) => k.areaId === x.id && k.enabled && m.some((y) => y.id === k.modeId && y.enabled)));
}

/** Nombre, estado, orden y modos asociados de cada área. */
export async function applyAreasUpdate(input: unknown, actor: Actor): Promise<SaveResult> {
  const parsed = saveAreasSchema.safeParse(input);
  if (!parsed.success) return {ok: false, error: parsed.error.issues.find((i) => i.path.includes('name'))?.message ?? 'Datos no válidos'};
  const items = parsed.data.items;
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const current = await tx.select().from(areas).for('update');
    const links = await tx.select().from(areaModes).for('update');
    const modeRows = await tx.select().from(modes);
    if (!validate(items.map((i) => i.id), current.map((c) => c.id))) return {ok: false, error: NOT_MATCH};
    // Solo se pueden activar/desactivar combinaciones que ya existen (las que tienen datos)
    const nextLinks: AreaLink[] = [];
    for (const it of items) {
      const own = links.filter((l) => l.areaId === it.id);
      if (it.modes.length !== own.length || it.modes.some((m) => !own.some((l) => l.modeId === m.id)) || new Set(it.modes.map((m) => m.id)).size !== it.modes.length) return {ok: false, error: NOT_MATCH};
      for (const m of it.modes) nextLinks.push({areaId: it.id, modeId: m.id, enabled: m.enabled});
    }
    if (!hasService(items, modeRows, nextLinks)) return {ok: false, error: NEED_ONE};

    const snap = (rows: {id: string; name: string; enabled: boolean}[], ls: {areaId: string; modeId: string; enabled: boolean}[]) =>
      rows.map((r) => ({id: r.id, name: r.name, enabled: r.enabled, modes: ls.filter((l) => l.areaId === r.id).sort((a, b) => a.modeId.localeCompare(b.modeId)).map((l) => ({id: l.modeId, enabled: l.enabled}))}));
    const before = snap([...current].sort((a, b) => a.sortOrder - b.sortOrder), links);
    const after = snap(items, nextLinks);
    if (JSON.stringify(before) === JSON.stringify(after)) return {ok: true, changed: false};

    for (const [index, it] of items.entries()) {
      await tx.update(areas).set({name: it.name, enabled: it.enabled, sortOrder: index, updatedAt: new Date()}).where(eq(areas.id, it.id));
      for (const m of it.modes) await tx.update(areaModes).set({enabled: m.enabled}).where(sql`${areaModes.areaId} = ${it.id} and ${areaModes.modeId} = ${m.id}`);
    }
    await tx.insert(auditLog).values({userId: actor.id, userEmail: actor.email, action: 'areas.update', detail: {before, after}});
    return {ok: true, changed: true};
  });
}

/** Nombre, estado y orden de los modos. */
export async function applyModesUpdate(input: unknown, actor: Actor): Promise<SaveResult> {
  const parsed = saveModesSchema.safeParse(input);
  if (!parsed.success) return {ok: false, error: parsed.error.issues.find((i) => i.path.includes('name'))?.message ?? 'Datos no válidos'};
  const items = parsed.data.items;
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const current = await tx.select().from(modes).for('update');
    const areaRows = await tx.select().from(areas);
    const links = await tx.select().from(areaModes);
    if (!validate(items.map((i) => i.id), current.map((c) => c.id))) return {ok: false, error: NOT_MATCH};
    if (!hasService(areaRows, items, links)) return {ok: false, error: NEED_ONE};
    const before = [...current].sort((a, b) => a.sortOrder - b.sortOrder).map((r) => ({id: r.id, name: r.name, enabled: r.enabled}));
    const after = items.map((i) => ({id: i.id, name: i.name, enabled: i.enabled}));
    if (JSON.stringify(before) === JSON.stringify(after)) return {ok: true, changed: false};
    for (const [index, it] of items.entries()) await tx.update(modes).set({name: it.name, enabled: it.enabled, sortOrder: index, updatedAt: new Date()}).where(eq(modes.id, it.id));
    await tx.insert(auditLog).values({userId: actor.id, userEmail: actor.email, action: 'modes.update', detail: {before, after}});
    return {ok: true, changed: true};
  });
}

export const VALID_LINKS = DEFAULT_LINKS;

export interface AuditEntry {
  id: number;
  at: Date;
  email: string | null;
  action: string;
  lines: string[];
}

type Snap = {id: string; name: string; enabled: boolean; modes?: {id: string; enabled: boolean}[]}[];
const MODE_NAME: Record<string, string> = {train: 'Cercanías', metro: 'Metro', emt: 'Urbano', bus: 'Metropolitano'};

/** Traduce un registro de auditoría a frases legibles. */
function describe(action: string, detail: unknown): string[] {
  if (action.startsWith('rt.')) {
    const d = detail as {area?: string} | null;
    return [action === 'rt.reset' ? `Tiempo real: restauradas las URLs por defecto de «${d?.area ?? '?'}»` : `Tiempo real: URLs modificadas en «${d?.area ?? '?'}»`];
  }
  if (action.startsWith('taxi.')) {
    const d = detail as {area?: string; mode?: string; inserted?: number; removed?: number; name?: string | null} | null;
    if (action === 'taxi.import') return [`Taxis: ${d?.inserted ?? 0} paradas cargadas en «${d?.area ?? '?'}» (${d?.mode === 'add' ? 'añadidas' : `sustituyendo ${d?.removed ?? 0}`})`];
    if (action === 'taxi.clear') return [`Taxis: borradas las ${d?.removed ?? 0} paradas de «${d?.area ?? '?'}»`];
    return [`Taxis: parada borrada${d?.name ? ` «${d.name}»` : ''} en «${d?.area ?? '?'}»`];
  }
  if (action.startsWith('event.')) {
    const d = detail as {title?: string; before?: string} | null;
    const verb = action === 'event.create' ? 'creado' : action === 'event.delete' ? 'borrado' : 'editado';
    return [`Eventos: ${verb} «${d?.title ?? '?'}»`];
  }
  if (action === 'settings.map') {
    type MS = {locateZoom?: number; stopZoom?: number; areaZoom?: Record<string, number>};
    const m = detail as {before?: MS; after?: MS} | null;
    if (!m?.before || !m.after) return [];
    const out: string[] = [];
    if (m.before.locateZoom !== m.after.locateZoom) out.push(`Ajustes: zoom al localizar ${m.before.locateZoom} → ${m.after.locateZoom}`);
    if (m.before.stopZoom !== m.after.stopZoom) out.push(`Ajustes: zoom al elegir una parada ${m.before.stopZoom ?? 'por defecto'} → ${m.after.stopZoom}`);
    const ids = new Set([...Object.keys(m.before.areaZoom ?? {}), ...Object.keys(m.after.areaZoom ?? {})]);
    for (const id of [...ids].sort()) {
      const b = m.before.areaZoom?.[id];
      const a = m.after.areaZoom?.[id];
      if (b !== a) out.push(`Ajustes: zoom de «${id}» ${b ?? 'automático'} → ${a ?? 'automático'}`);
    }
    return out;
  }
  const d = detail as {mode?: RegionMode; before?: Snap; after?: Snap} | null;
  if (!d?.before || !d.after) return [];
  const kind = action === 'modes.update' ? 'Modos' : action === 'areas.update' ? 'Áreas' : d.mode ? MODE_NAME[d.mode] : 'Zonas';
  const label = (id: string) => d.before!.find((r) => r.id === id)?.name ?? id;
  const out: string[] = [];
  for (const a of d.after) {
    const b = d.before.find((r) => r.id === a.id);
    if (!b) continue;
    if (b.name !== a.name) out.push(`Renombrado «${b.name}» → «${a.name}»`);
    if (b.enabled !== a.enabled) out.push(`${a.enabled ? 'Activado' : 'Desactivado'}: ${a.name}`);
    for (const m of a.modes ?? []) {
      const was = b.modes?.find((x) => x.id === m.id);
      if (was && was.enabled !== m.enabled) out.push(`${a.name}: ${m.enabled ? 'se activa' : 'se desactiva'} ${MODE_NAME[m.id] ?? m.id}`);
    }
  }
  const ids = (s: Snap) => s.map((r) => r.id).join(',');
  if (ids(d.before) !== ids(d.after)) out.push(`Nuevo orden: ${d.after.map((r) => label(r.id)).join(' · ')}`);
  return out.map((l) => `${kind}: ${l}`);
}

export async function listAudit(limit = 40): Promise<AuditEntry[]> {
  const rows = await getDb().select().from(auditLog).orderBy(desc(auditLog.at)).limit(limit);
  return rows.map((r) => ({id: r.id, at: r.at, email: r.userEmail, action: r.action, lines: describe(r.action, r.detail)}));
}
