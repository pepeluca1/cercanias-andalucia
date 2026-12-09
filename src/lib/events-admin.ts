import {asc, desc, eq} from 'drizzle-orm';
import {z} from 'zod';
import {getDb, schema} from '@/db';
import {EVENT_CATEGORIES, EVENT_CITIES} from './events-config';
import type {Actor, SaveResult} from './regions-admin';

export type EventRow = {
  id: number;
  title: string;
  description: string | null;
  category: string;
  city: string;
  venue: string | null;
  address: string | null;
  lat: number | null;
  lon: number | null;
  startDate: string;
  endDate: string | null;
  timeText: string | null;
  free: boolean;
  priceFrom: number | null;
  url: string | null;
  imageUrl: string | null;
  published: boolean;
};

const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const text = (max: number, what: string) => z.preprocess(blank, z.string().trim().max(max, `${what}: máximo ${max} caracteres`).nullable());
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida').refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), 'Fecha no válida');
const link = (what: string) =>
  z.preprocess(
    blank,
    z
      .string()
      .trim()
      .max(500, `${what}: demasiado largo`)
      .refine((u) => /^https?:\/\//i.test(u) && URL.canParse(u), `${what}: debe ser una dirección http(s) completa`)
      .nullable()
  );
const num = (min: number, max: number, what: string) => z.preprocess((v) => (blank(v) === null || v === undefined ? null : Number(v)), z.number({error: `${what}: número no válido`}).min(min, `${what}: mínimo ${min}`).max(max, `${what}: máximo ${max}`).nullable());

export const eventSchema = z
  .object({
    title: z.string().trim().min(1, 'Falta el título').max(140, 'Título: máximo 140 caracteres'),
    description: text(2000, 'Descripción'),
    category: z.enum(EVENT_CATEGORIES, {error: 'Categoría no válida'}),
    city: z.enum(EVENT_CITIES.map((c) => c.id) as [string, ...string[]], {error: 'Ciudad no válida'}),
    venue: text(120, 'Lugar'),
    address: text(200, 'Dirección'),
    lat: num(35.5, 39, 'Latitud'),
    lon: num(-8, -1, 'Longitud'),
    startDate: isoDate,
    endDate: z.preprocess(blank, isoDate.nullable()),
    timeText: text(60, 'Horario'),
    free: z.boolean(),
    priceFrom: num(0, 10000, 'Precio'),
    url: link('Enlace'),
    imageUrl: link('Imagen'),
    published: z.boolean()
  })
  .refine((e) => !e.endDate || e.endDate >= e.startDate, {message: 'La fecha de fin no puede ser anterior a la de inicio', path: ['endDate']})
  .refine((e) => (e.lat === null) === (e.lon === null), {message: 'Indica latitud y longitud, o ninguna de las dos', path: ['lat']});
export type EventInput = z.input<typeof eventSchema>;

export async function listEvents(): Promise<EventRow[]> {
  const t = schema.events;
  const rows = await getDb().select().from(t).orderBy(desc(t.startDate), asc(t.id));
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    city: r.city,
    venue: r.venue,
    address: r.address,
    lat: r.lat,
    lon: r.lon,
    startDate: r.startDate,
    endDate: r.endDate,
    timeText: r.timeText,
    free: r.free,
    priceFrom: r.priceFrom,
    url: r.url,
    imageUrl: r.imageUrl,
    published: r.published
  }));
}

const firstError = (e: z.ZodError) => e.issues[0]?.message ?? 'Datos no válidos';

/** Crea (id = null) o actualiza un evento y lo anota en el historial. */
export async function saveEvent(id: number | null, input: unknown, actor: Actor): Promise<SaveResult> {
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return {ok: false, error: firstError(parsed.error)};
  const v = parsed.data;
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    if (id === null) {
      const [row] = await tx.insert(schema.events).values(v).returning({id: schema.events.id});
      await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'event.create', detail: {id: row.id, title: v.title, city: v.city, startDate: v.startDate}});
      return {ok: true, changed: true};
    }
    const rows = await tx.select().from(schema.events).where(eq(schema.events.id, id)).for('update');
    if (!rows[0]) return {ok: false, error: 'Ese evento ya no existe.'};
    await tx.update(schema.events).set({...v, updatedAt: new Date()}).where(eq(schema.events.id, id));
    await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'event.update', detail: {id, title: v.title, before: rows[0].title}});
    return {ok: true, changed: true};
  });
}

export async function removeEvent(id: number, actor: Actor): Promise<SaveResult> {
  if (!Number.isInteger(id)) return {ok: false, error: 'Evento no válido'};
  return getDb().transaction(async (tx): Promise<SaveResult> => {
    const rows = await tx.delete(schema.events).where(eq(schema.events.id, id)).returning({title: schema.events.title});
    if (!rows[0]) return {ok: false, error: 'Ese evento ya no existe.'};
    await tx.insert(schema.auditLog).values({userId: actor.id, userEmail: actor.email, action: 'event.delete', detail: {id, title: rows[0].title}});
    return {ok: true, changed: true};
  });
}
