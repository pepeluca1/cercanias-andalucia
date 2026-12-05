import {requireAdmin} from '@/lib/admin';
import {listAreas, listModes} from '@/lib/regions-admin';
import ZonesEditor from './ZonesEditor';

export default async function ZonesPage() {
  await requireAdmin();
  const [areas, modes] = await Promise.all([listAreas(), listModes()]);
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Áreas y modos</h1>
      <p className="mt-1 text-sm text-muted">
        Dos maestros: las <strong>áreas</strong> de transporte y los <strong>modos</strong>. En cada uno puedes activar, ordenar (arrastrando) y renombrar; no se pueden crear ni eliminar.
        Dentro de cada área marcas qué modos ofrece (todos están disponibles; los marcados «sin datos» aún no tienen información y el mapa saldrá vacío). Los cambios se ven en el mapa al guardar.
      </p>
      <ZonesEditor areas={areas} modes={modes} />
    </main>
  );
}
