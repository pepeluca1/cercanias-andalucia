'use server';

import {updateTag} from 'next/cache';
import {requireAdmin} from '@/lib/admin';
import {applyFeedsUpdate, requestImport, type Result} from '@/lib/feeds-admin';

export async function saveFeedsAction(input: unknown): Promise<Result> {
  const session = await requireAdmin();
  try {
    const res = await applyFeedsUpdate(input, {id: session.user.id, email: session.user.email});
    if (res.ok && res.changed) updateTag('feeds');
    return res;
  } catch (e) {
    console.error('[admin] saveFeeds', e);
    return {ok: false, error: 'No se pudo guardar. Inténtalo de nuevo.'};
  }
}

export async function importFeedsAction(input: unknown): Promise<Result> {
  const session = await requireAdmin();
  try {
    return await requestImport(input, {id: session.user.id, email: session.user.email});
  } catch (e) {
    console.error('[admin] importFeeds', e);
    return {ok: false, error: 'No se pudo solicitar la importación.'};
  }
}
