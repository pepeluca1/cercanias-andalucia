import {boolean, check, integer, jsonb, pgTable, primaryKey, serial, text, timestamp} from 'drizzle-orm/pg-core';
import {sql} from 'drizzle-orm';

/**
 * Maestros del mapa. Se rellenan solo con el seed desde el código (src/lib/regions-config.ts):
 * el back-office únicamente edita `name`, `enabled` y `sort_order`; nunca crea ni borra filas.
 */
const master = (name: string) =>
  pgTable(
    name,
    {
      id: text('id').primaryKey(),
      defaultName: text('default_name').notNull(),
      name: text('name').notNull(),
      enabled: boolean('enabled').notNull().default(true),
      sortOrder: integer('sort_order').notNull(),
      updatedAt: timestamp('updated_at', {withTimezone: true}).notNull().defaultNow()
    },
    (t) => [check(`${name}_name_len`, sql`char_length(${t.name}) between 1 and 40`)]
  );

/** Áreas de transporte (Sevilla, Granada, Campo de Gibraltar…). */
export const areas = master('areas');
/** Modos de transporte (Cercanías, Metro, Urbano, Metropolitano). */
export const modes = master('modes');

/** Qué modos hay en cada área. Solo existen los pares con datos; el back-office solo activa o desactiva. */
export const areaModes = pgTable(
  'area_modes',
  {
    areaId: text('area_id').notNull().references(() => areas.id),
    modeId: text('mode_id').notNull().references(() => modes.id),
    enabled: boolean('enabled').notNull().default(true)
  },
  (t) => [primaryKey({columns: [t.areaId, t.modeId]})]
);

export const auditLog = pgTable('audit_log', {
  id: serial('id').primaryKey(),
  at: timestamp('at', {withTimezone: true}).notNull().defaultNow(),
  userId: text('user_id'),
  userEmail: text('user_email'),
  action: text('action').notNull(),
  detail: jsonb('detail')
});
