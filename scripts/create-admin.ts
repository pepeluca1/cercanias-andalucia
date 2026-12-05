import './_env';
import {count} from 'drizzle-orm';
import {getDb, getPool, schema} from '../src/db';
import {buildAuth} from '../src/lib/auth';

/**
 * Crea el único administrador. Uso:
 *   ADMIN_EMAIL=tu@correo.es ADMIN_PASSWORD='contraseña larga' npm run admin:create
 * Se niega a crear un segundo usuario.
 */
async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Define ADMIN_EMAIL y ADMIN_PASSWORD (mínimo 12 caracteres).');
  const [{n}] = await getDb().select({n: count()}).from(schema.user);
  if (n > 0) throw new Error('Ya existe un usuario. Este back-office admite un único administrador.');
  const auth = buildAuth({allowSignUp: true, inNext: false});
  await auth.api.signUpEmail({body: {email, password, name: 'Administrador'}});
  console.log(`Administrador creado: ${email}. Al entrar por primera vez tendrás que activar el 2FA.`);
  await getPool().end();
}
main().catch((e) => {
  const cause = (e as {cause?: {message?: string}})?.cause?.message;
  console.error(e instanceof Error ? e.message : e);
  if (cause) console.error('Causa:', cause);
  process.exit(1);
});
