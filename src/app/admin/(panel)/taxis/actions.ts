'use server';

import {revalidatePath, updateTag} from 'next/cache';
import {requireAdmin} from '@/lib/admin';
import {clearTaxiArea, importTaxiStops, removeTaxiStop, type TaxiImport, type TaxiOptions} from '@/lib/taxis-admin';
import type {SaveResult} from '@/lib/regions-admin';

function refresh() {
  updateTag('taxis'); // la API pública lee las paradas con esta etiqueta de caché
  revalidatePath('/admin/taxis');
}

export async function importTaxisAction(area: string, mode: 'replace' | 'add', source: {text?: string; url?: string}, options: TaxiOptions): Promise<TaxiImport> {
  const session = await requireAdmin();
  try {
    const res = await importTaxiStops(area, mode, source, options, {id: session.user.id, email: session.user.email});
    if (res.ok) refresh();
    return res;
  } catch (e) {
    console.error('[admin] cargar taxis', e);
    return {ok: false, error: 'No se pudo cargar. Inténtalo de nuevo.'};
  }
}

export async function deleteTaxiAction(id: number): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await removeTaxiStop(id, {id: session.user.id, email: session.user.email});
    if (res.ok) refresh();
    return res;
  } catch (e) {
    console.error('[admin] borrar parada de taxi', e);
    return {ok: false, error: 'No se pudo borrar. Inténtalo de nuevo.'};
  }
}

export async function clearTaxiAreaAction(area: string): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await clearTaxiArea(area, {id: session.user.id, email: session.user.email});
    if (res.ok) refresh();
    return res;
  } catch (e) {
    console.error('[admin] vaciar taxis', e);
    return {ok: false, error: 'No se pudo vaciar el área. Inténtalo de nuevo.'};
  }
}
