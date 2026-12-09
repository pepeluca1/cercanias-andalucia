import {requireAdmin} from '@/lib/admin';
import {listAreas} from '@/lib/regions-admin';
import {readMapSettings} from '@/lib/settings-admin';
import SettingsEditor from './SettingsEditor';

export default async function SettingsPage() {
  await requireAdmin();
  const [settings, areas] = await Promise.all([readMapSettings(), listAreas()]);
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Ajustes del mapa</h1>
      <p className="mt-1 text-sm text-muted">
        Comportamientos del mapa público. Los cambios se ven al guardar (la web puede tardar unos segundos en actualizarse).
      </p>
      <SettingsEditor initial={settings} areas={areas.map((a) => ({id: a.id, name: a.name, enabled: a.enabled}))} />
    </main>
  );
}
