import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {getAuth} from './auth';

/**
 * Comprueba la sesión del administrador. Se llama en CADA página y CADA server action del back-office:
 * no se confía solo en el proxy ni en el layout.
 * Sin 2FA activado solo se permite la pantalla de seguridad, para que lo active.
 */
export async function requireAdmin(opts: {allowWithout2fa?: boolean} = {}) {
  const h = await headers(); // primero: marca la ruta como dinámica antes de tocar la base de datos
  const session = await getAuth().api.getSession({headers: h});
  if (!session) redirect('/admin/login');
  if (!session.user.twoFactorEnabled && !opts.allowWithout2fa) redirect('/admin/seguridad');
  return session;
}
