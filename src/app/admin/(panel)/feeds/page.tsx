import {requireAdmin} from '@/lib/admin';
import {listFeeds, listRuns} from '@/lib/feeds-admin';
import FeedsEditor from './FeedsEditor';

export default async function FeedsPage() {
  await requireAdmin();
  const [feeds, runs] = await Promise.all([listFeeds(), listRuns()]);
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Fuentes de datos</h1>
      <p className="mt-1 text-sm text-muted">
        Cada fuente se descarga del NAP (indicando el id de su conjunto de datos) o de una URL directa, se convierte y se publica. Una acción programada de GitHub lo hace cada noche; aquí puedes lanzarlo a mano.
        No se pueden crear ni eliminar fuentes.
      </p>
      <FeedsEditor feeds={feeds} runs={runs} />
    </main>
  );
}
