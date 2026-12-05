import {drizzle, type NodePgDatabase} from 'drizzle-orm/node-postgres';
import {Pool} from 'pg';
import * as schema from './schema';

/**
 * Conexión a Postgres (Neon en producción). La conexión es perezosa: importar este módulo no abre
 * ninguna conexión, así que `next build` funciona aunque DATABASE_URL no esté definida.
 */
const g = globalThis as unknown as {__muevetePool?: Pool; __mueveteDb?: NodePgDatabase<typeof schema>};

export function getPool(): Pool {
  if (!g.__muevetePool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Falta la variable de entorno DATABASE_URL');
    g.__muevetePool = new Pool({connectionString: url, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000});
  }
  return g.__muevetePool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  return (g.__mueveteDb ??= drizzle(getPool(), {schema}));
}

export {schema};
