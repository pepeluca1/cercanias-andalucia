import {eq} from 'drizzle-orm';
import {z} from 'zod';
import {getDb, schema} from '@/db';
import {resolveMapSettings, ZOOM_MAX, ZOOM_MIN, type MapSettings} from './map-settings';
import type {Actor, SaveResult} from './regions-admin';

const zoom = z.number().min(ZOOM_MIN, `El zoom mínimo es ${ZOOM_MIN}`).max(ZOOM_MAX, `El zoom máximo es ${ZOOM_MAX}`);
export const saveMapSettingsSchema = z.object({
  locateZoom: zoom,
  stopZoom: zoom,
  areaZoom: z.record(z.string().max(40), zoom.nullable())
});

export async function readMapSettings(): Promise<MapSettings> {
  const rows = await getDb().select().from(schema.settings).where(eq(schema.settings.key, 'map'));
  return resolveMapSettings(rows[0]?.value);
}

/** Zoom de la localización y zoom por área. `null` en un área = automático (se guarda quitando la entrada). */
export async function applyMapSettings(input: unknown, actor: Actor): Promise<SaveResult> {
  const parsed = saveMapSettingsSchema.safeParse(input);
  if (!parsed.success) return {ok: false, error: parsed.error.issues[0]?.message ?? 'Datos no válidos'};
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const areaIds = (await tx.select({id: schema.areas.id}).from(schema.areas)).map((a) => a.id);
    const unknown = Object.keys(parsed.data.areaZoom).filter((k) => !areaIds.includes(k));
    if (unknown.length) return {ok: false, error: 'Hay áreas que no existen: aquí solo se pueden editar las existentes.'};
    const rows = await tx.select().from(schema.settings).where(eq(schema.settings.key, 'map')).for('update');
    const before = resolveMapSettings(rows[0]?.value);
    const after = resolveMapSettings({
      locateZoom: parsed.data.locateZoom,
      stopZoom: parsed.data.stopZoom,
      areaZoom: Object.fromEntries(Object.entries(parsed.data.areaZoom).filter(([, v]) => v !== null))
    });
    if (JSON.stringify(before) === JSON.stringify(after)) return {ok: true, changed: false};
    await tx.insert(schema.settings).values({key: 'map', value: after}).onConflictDoUpdate({target: schema.settings.key, set: {value: after, updatedAt: new Date()}});
    await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'settings.map', detail: {before, after}});
    return {ok: true, changed: true};
  });
}
