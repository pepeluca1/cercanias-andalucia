'use server';

import {revalidatePath, updateTag} from 'next/cache';
import {requireAdmin} from '@/lib/admin';
import {applyMapSettings} from '@/lib/settings-admin';
import type {SaveResult} from '@/lib/regions-admin';

export async function saveMapSettingsAction(input: unknown): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await applyMapSettings(input, {id: session.user.id, email: session.user.email});
    if (res.ok && res.changed) {
      updateTag('settings'); // la web pública lee los ajustes con esta etiqueta de caché
      revalidatePath('/es/transporte');
      revalidatePath('/en/transporte');
    }
    return res;
  } catch (e) {
    console.error('[admin] guardar ajustes', e);
    return {ok: false, error: 'No se pudo guardar. Inténtalo de nuevo.'};
  }
}
