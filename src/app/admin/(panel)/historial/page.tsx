import {requireAdmin} from '@/lib/admin';
import {listAudit} from '@/lib/regions-admin';

const fmt = new Intl.DateTimeFormat('es-ES', {timeZone: 'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short'});

export default async function HistoryPage() {
  await requireAdmin();
  const entries = await listAudit();
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Historial</h1>
      <p className="mt-1 text-sm text-muted">Últimos cambios hechos en el back-office (hora de Madrid).</p>
      {entries.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Todavía no hay cambios registrados.</p>
      ) : (
        <ol className="mt-6 grid gap-3">
          {entries.map((e) => (
            <li key={e.id} className="rounded-xl border border-border bg-surface p-3 text-sm">
              <p className="font-mono text-xs text-muted">{fmt.format(e.at)} · {e.email ?? 'sistema'}</p>
              <ul className="mt-1 grid gap-0.5">
                {(e.lines.length ? e.lines : [e.action]).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
