'use server';

import {revalidatePath, updateTag} from 'next/cache';
import {requireAdmin} from '@/lib/admin';
import {emtRtDebug} from '@/lib/emt-rt';
import {cleanRtUrls, resetRt, saveRt} from '@/lib/rt-admin';
import type {RtUrls} from '@/lib/rt-config';
import {EMT_AREAS} from '@/lib/types';
import type {SaveResult} from '@/lib/regions-admin';

function refresh() {
  updateTag('rt'); // las rutas de la API leen las URLs con esta etiqueta de caché
  revalidatePath('/admin/tiempo-real');
  revalidatePath('/es/transporte');
  revalidatePath('/en/transporte');
}

export async function saveRtAction(area: string, urls: RtUrls): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await saveRt(area, urls, {id: session.user.id, email: session.user.email});
    if (res.ok) refresh();
    return res;
  } catch (e) {
    console.error('[admin] guardar tiempo real', e);
    return {ok: false, error: 'No se pudo guardar. Inténtalo de nuevo.'};
  }
}

export async function resetRtAction(area: string): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await resetRt(area, {id: session.user.id, email: session.user.email});
    if (res.ok) refresh();
    return res;
  } catch (e) {
    console.error('[admin] restaurar tiempo real', e);
    return {ok: false, error: 'No se pudo restaurar. Inténtalo de nuevo.'};
  }
}

export type RtTest = {ok: true; result: Record<string, {ok: boolean; disabled?: boolean; error?: string; stats?: Record<string, number>; headerTimestamp?: number | null}>} | {ok: false; error: string};

/** Descarga y decodifica los feeds indicados (sin guardarlos) y resume su contenido. */
export async function testRtAction(area: string, urls: RtUrls): Promise<RtTest> {
  await requireAdmin();
  if (!EMT_AREAS.some((a) => a.id === area)) return {ok: false, error: 'Área no válida.'};
  const c = cleanRtUrls(urls);
  if (!c.ok) return c;
  try {
    return {ok: true, result: (await emtRtDebug(area, c.urls)) as never};
  } catch (e) {
    console.error('[admin] probar tiempo real', e);
    return {ok: false, error: 'No se pudo probar.'};
  }
}
