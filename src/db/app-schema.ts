import {boolean, check, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex} from 'drizzle-orm/pg-core';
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

/**
 * Fuentes de datos (GTFS). Solo existen las que define el código (src/lib/feeds-config.ts); el back-office
 * edita `enabled`, `nap_dataset_id` y `source_url`. Las rellena la importación (script / GitHub Action).
 */
export const feeds = pgTable('feeds', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  napDatasetId: integer('nap_dataset_id'),
  sourceUrl: text('source_url'),
  /** Huella de la última versión importada (NAP: fichero + fecha; URL: ETag / Last-Modified). */
  signature: text('signature'),
  /** Fecha de actualización del fichero en origen (metadato que exige la licencia del NAP). */
  remoteUpdatedAt: timestamp('remote_updated_at', {withTimezone: true}),
  checkedAt: timestamp('checked_at', {withTimezone: true}),
  importedAt: timestamp('imported_at', {withTimezone: true}),
  validFrom: text('valid_from'),
  validTo: text('valid_to'),
  stops: integer('stops'),
  lines: integer('lines'),
  status: text('status'),
  message: text('message'),
  updatedAt: timestamp('updated_at', {withTimezone: true}).notNull().defaultNow()
});

export const importRuns = pgTable('import_runs', {
  id: serial('id').primaryKey(),
  feedKey: text('feed_key').notNull(),
  startedAt: timestamp('started_at', {withTimezone: true}).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', {withTimezone: true}),
  trigger: text('trigger').notNull(),
  status: text('status').notNull(),
  message: text('message')
});

/**
 * Ajustes del back-office: clave → valor JSON. Hoy solo existe la clave `map` (zoom del mapa);
 * se validan en src/lib/map-settings.ts, que también define los valores por defecto.
 */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', {withTimezone: true}).notNull().defaultNow()
});

/** Eventos cargados a mano desde el back-office (ferias, conciertos, fiestas que no traen las otras fuentes). */
export const events = pgTable(
  'events',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    description: text('description'),
    category: text('category').notNull(),
    /** Id de la ciudad de la agenda (src/lib/events-config.ts). */
    city: text('city').notNull(),
    venue: text('venue'),
    address: text('address'),
    lat: doublePrecision('lat'),
    lon: doublePrecision('lon'),
    startDate: date('start_date', {mode: 'string'}).notNull(),
    endDate: date('end_date', {mode: 'string'}),
    /** Horario en texto libre («21:00», «De 10 a 14 h»). */
    timeText: text('time_text'),
    free: boolean('free').notNull().default(false),
    priceFrom: doublePrecision('price_from'),
    url: text('url'),
    imageUrl: text('image_url'),
    published: boolean('published').notNull().default(true),
    createdAt: timestamp('created_at', {withTimezone: true}).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).notNull().defaultNow()
  },
  (t) => [check('events_title_len', sql`char_length(${t.title}) between 1 and 140`), check('events_dates', sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`)]
);

/** Paradas de taxi cargadas desde el back-office (GeoJSON de Overpass o CSV), por área (src/lib/types.ts → BUS_AREAS). */
export const taxiStops = pgTable(
  'taxi_stops',
  {
    id: serial('id').primaryKey(),
    area: text('area').notNull(),
    name: text('name'),
    /** Id en la fuente (p. ej. «node/123» de OpenStreetMap), solo informativo. */
    sourceId: text('source_id'),
    lat: doublePrecision('lat').notNull(),
    lon: doublePrecision('lon').notNull(),
    createdAt: timestamp('created_at', {withTimezone: true}).notNull().defaultNow()
  },
  (t) => [uniqueIndex('taxi_stops_area_pos').on(t.area, t.lat, t.lon), index('taxi_stops_area_idx').on(t.area), check('taxi_stops_name_len', sql`${t.name} is null or char_length(${t.name}) <= 120`)]
);

/** URLs del tiempo real (GTFS-RT) de los autobuses urbanos por área, editables desde el back-office. Una URL vacía desactiva ese feed. */
export const rtFeeds = pgTable(
  'rt_feeds',
  {
    area: text('area').primaryKey(),
    vehiclesUrl: text('vehicles_url').notNull().default(''),
    tripsUrl: text('trips_url').notNull().default(''),
    alertsUrl: text('alerts_url').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).notNull().defaultNow()
  },
  (t) => [check('rt_feeds_url_len', sql`char_length(${t.vehiclesUrl}) <= 500 and char_length(${t.tripsUrl}) <= 500 and char_length(${t.alertsUrl}) <= 500`)]
);
