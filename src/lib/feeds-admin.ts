import {desc, eq, gt, and} from 'drizzle-orm';
import {z} from 'zod';
import {getDb, schema} from '@/db';
import {FEED_DEFS, FEED_KEYS} from './feeds-config';

const {feeds, importRuns, auditLog} = schema;
export type Actor = {id: string; email: string};
export type Result = {ok: true; message?: string; changed?: boolean} | {ok: false; error: string};

export interface FeedAdminRow {
  key: string;
  name: string;
  enabled: boolean;
  napDatasetId: number | null;
  sourceUrl: string | null;
  remoteUpdatedAt: string | null;
  checkedAt: string | null;
  importedAt: string | null;
  validFrom: string | null;
  validTo: string | null;
  stops: number | null;
  lines: number | null;
  status: string | null;
  message: string | null;
}
export interface RunRow {
  id: number;
  feedKey: string;
  startedAt: string;
  finishedAt: string | null;
  trigger: string;
  status: string;
  message: string | null;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);
export async function listFeeds(): Promise<FeedAdminRow[]> {
  // Fuentes nuevas del catálogo aún sin fila: se crean para poder configurarlas desde el panel
  await getDb().insert(feeds).values(FEED_DEFS.map((d) => ({key: d.key, name: d.name, sourceUrl: d.defaultSourceUrl}))).onConflictDoNothing();
  const rows = await getDb().select().from(feeds);
  return FEED_KEYS.flatMap((k) => rows.filter((r) => r.key === k)).map((r) => ({
    key: r.key, name: r.name, enabled: r.enabled, napDatasetId: r.napDatasetId, sourceUrl: r.sourceUrl,
    remoteUpdatedAt: iso(r.remoteUpdatedAt), checkedAt: iso(r.checkedAt), importedAt: iso(r.importedAt),
    validFrom: r.validFrom, validTo: r.validTo, stops: r.stops, lines: r.lines, status: r.status, message: r.message
  }));
}
export async function listRuns(limit = 15): Promise<RunRow[]> {
  const rows = await getDb().select().from(importRuns).orderBy(desc(importRuns.id)).limit(limit);
  return rows.map((r) => ({id: r.id, feedKey: r.feedKey, startedAt: r.startedAt.toISOString(), finishedAt: iso(r.finishedAt), trigger: r.trigger, status: r.status, message: r.message}));
}

const url = z
  .string()
  .trim()
  .max(300, 'La URL admite 300 caracteres como máximo')
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === 'https:' && !u.username && !u.password;
    } catch {
      return false;
    }
  }, 'La URL debe ser https y sin usuario ni contraseña');
const saveSchema = z.object({
  items: z
    .array(
      z.object({
        key: z.string(),
        enabled: z.boolean(),
        napDatasetId: z.number().int().min(1).max(2_000_000_000).nullable(),
        sourceUrl: url.nullable()
      })
    )
    .length(FEED_KEYS.length)
});

/** Solo edita las fuentes existentes: activación, id del conjunto de datos del NAP y URL directa. */
export async function applyFeedsUpdate(input: unknown, actor: Actor): Promise<Result> {
  const p = saveSchema.safeParse(input);
  if (!p.success) return {ok: false, error: p.error.issues[0]?.message?.includes('URL') ? p.error.issues[0].message : 'Datos no válidos'};
  const items = p.data.items;
  if (new Set(items.map((i) => i.key)).size !== items.length || items.some((i) => !FEED_KEYS.includes(i.key))) return {ok: false, error: 'Fuentes no válidas'};
  return getDb().transaction(async (tx): Promise<Result> => {
    const cur = await tx.select().from(feeds).for('update');
    const pick = (r: {key: string; enabled: boolean; napDatasetId: number | null; sourceUrl: string | null}) => ({key: r.key, enabled: r.enabled, napDatasetId: r.napDatasetId, sourceUrl: r.sourceUrl});
    const before = FEED_KEYS.map((k) => pick(cur.find((c) => c.key === k)!));
    const after = FEED_KEYS.map((k) => pick(items.find((i) => i.key === k)!));
    if (JSON.stringify(before) === JSON.stringify(after)) return {ok: true, changed: false};
    for (const i of items) {
      const old = cur.find((c) => c.key === i.key)!;
      // Si cambia el origen, la huella anterior ya no sirve: la próxima importación descargará de nuevo.
      const originChanged = old.napDatasetId !== i.napDatasetId || old.sourceUrl !== i.sourceUrl;
      await tx.update(feeds).set({enabled: i.enabled, napDatasetId: i.napDatasetId, sourceUrl: i.sourceUrl, ...(originChanged ? {signature: null} : {}), updatedAt: new Date()}).where(eq(feeds.key, i.key));
    }
    await tx.insert(auditLog).values({userId: actor.id, userEmail: actor.email, action: 'feeds.update', detail: {before, after}});
    return {ok: true, changed: true};
  });
}

const reqSchema = z.object({feed: z.string(), force: z.boolean()});
/** Pide a GitHub Actions que importe (workflow_dispatch). La conversión pesada no puede hacerse en Vercel. */
export async function requestImport(input: unknown, actor: Actor): Promise<Result> {
  const p = reqSchema.safeParse(input);
  if (!p.success || (p.data.feed !== 'all' && !FEED_KEYS.includes(p.data.feed))) return {ok: false, error: 'Datos no válidos'};
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!repo || !token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    return {ok: false, error: 'Falta configurar GITHUB_REPOSITORY y GITHUB_DISPATCH_TOKEN en Vercel (ver README, sección Importación).'};
  }
  const db = getDb();
  const recent = await db.select({id: auditLog.id}).from(auditLog).where(and(eq(auditLog.action, 'feeds.import.request'), gt(auditLog.at, new Date(Date.now() - 60_000)))).limit(1);
  if (recent.length) return {ok: false, error: 'Ya se pidió una importación hace menos de un minuto. Espera un poco.'};
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/import-feeds.yml/dispatches`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json'},
    body: JSON.stringify({ref: process.env.GITHUB_REF_NAME || 'main', inputs: {feed: p.data.feed, force: String(p.data.force), trigger: 'manual'}}),
    signal: AbortSignal.timeout(15_000)
  });
  if (res.status !== 204) {
    console.error('[admin] dispatch', res.status, (await res.text().catch(() => '')).slice(0, 200));
    return {ok: false, error: res.status === 401 || res.status === 403 ? 'GitHub rechazó el token (¿caducado o sin permiso de Actions?).' : res.status === 404 ? 'No se encontró el repositorio o el workflow import-feeds.yml en la rama indicada.' : `GitHub respondió ${res.status}.`};
  }
  await db.insert(auditLog).values({userId: actor.id, userEmail: actor.email, action: 'feeds.import.request', detail: p.data});
  return {ok: true, message: 'Importación solicitada. Tarda unos minutos; recarga esta página para ver el resultado.'};
}
