import {requireAdmin} from '@/lib/admin';
import {listTaxiCounts, listTaxiStops} from '@/lib/taxis-admin';
import {BUS_AREAS} from '@/lib/types';
import TaxisEditor from './TaxisEditor';

export default async function TaxisPage({searchParams}: {searchParams: Promise<{area?: string}>}) {
  await requireAdmin();
  const {area: q} = await searchParams;
  const area = BUS_AREAS.some((a) => a.id === q) ? (q as string) : BUS_AREAS[0].id;
  const [counts, stops] = await Promise.all([listTaxiCounts(), listTaxiStops(area)]);
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Paradas de taxi</h1>
      <p className="mt-1 text-sm text-muted">
        Carga las ubicaciones de las paradas de taxi de un área: un JSON (el GeoJSON de Overpass Turbo con <code>amenity=taxi</code>, o una lista <code>[{'{'}"lat":…, "lon":…, "name":…{'}'}]</code>) o un CSV, subido, pegado o descargado desde una URL (por ejemplo los datos abiertos de un ayuntamiento). Los campos y el sistema de coordenadas son parametrizables. Los datos de OpenStreetMap son © colaboradores de OpenStreetMap (ODbL).
      </p>
      <TaxisEditor areas={BUS_AREAS.map((a) => ({...a, count: counts[a.id] ?? 0}))} area={area} stops={stops} total={counts[area] ?? 0} />
    </main>
  );
}
