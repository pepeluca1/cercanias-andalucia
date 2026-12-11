import {requireAdmin} from '@/lib/admin';
import {listRt} from '@/lib/rt-admin';
import RtEditor from './RtEditor';

export default async function RtPage() {
  await requireAdmin();
  const rows = await listRt();
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Tiempo real</h1>
      <p className="mt-1 text-sm text-muted">
        URLs de los feeds GTFS-RT (protobuf) de los autobuses urbanos de cada área. Una URL vacía desactiva ese feed; sin ninguna, el área no muestra tiempo real. Cada área necesita el horario (GTFS) importado con los mismos identificadores de línea.
      </p>
      <RtEditor rows={rows} />
    </main>
  );
}
