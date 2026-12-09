'use server';

import {revalidatePath, updateTag} from 'next/cache';
import {requireAdmin} from '@/lib/admin';
import {applyAreasUpdate, applyModesUpdate, type SaveResult} from '@/lib/regions-admin';

async function run(fn: typeof applyAreasUpdate, input: unknown): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await fn(input, {id: session.user.id, email: session.user.email});
    if (res.ok && res.changed) {
      updateTag('regions'); // la web pública lee los maestros con esta etiqueta de caché
      revalidatePath('/es/transporte');
      revalidatePath('/en/transporte');
    }
    return res;
  } catch (e) {
    console.error('[admin] guardar', e);
    return {ok: false, error: 'No se pudo guardar. Inténtalo de nuevo.'};
  }
}
export async function saveAreasAction(input: unknown): Promise<SaveResult> {
  return run(applyAreasUpdate, input);
}
export async function saveModesAction(input: unknown): Promise<SaveResult> {
  return run(applyModesUpdate, input);
}
