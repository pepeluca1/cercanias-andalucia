'use server';

import {revalidatePath, updateTag} from 'next/cache';
import {requireAdmin} from '@/lib/admin';
import {removeEvent, saveEvent} from '@/lib/events-admin';
import type {SaveResult} from '@/lib/regions-admin';

function refresh() {
  updateTag('events'); // la agenda pública lee los eventos manuales con esta etiqueta de caché
  revalidatePath('/es/eventos');
  revalidatePath('/en/eventos');
  revalidatePath('/admin/eventos');
}

export async function saveEventAction(id: number | null, input: unknown): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await saveEvent(id, input, {id: session.user.id, email: session.user.email});
    if (res.ok) refresh();
    return res;
  } catch (e) {
    console.error('[admin] guardar evento', e);
    return {ok: false, error: 'No se pudo guardar. Inténtalo de nuevo.'};
  }
}

export async function deleteEventAction(id: number): Promise<SaveResult> {
  const session = await requireAdmin();
  try {
    const res = await removeEvent(id, {id: session.user.id, email: session.user.email});
    if (res.ok) refresh();
    return res;
  } catch (e) {
    console.error('[admin] borrar evento', e);
    return {ok: false, error: 'No se pudo borrar. Inténtalo de nuevo.'};
  }
}
