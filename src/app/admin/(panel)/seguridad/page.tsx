import {requireAdmin} from '@/lib/admin';
import TwoFactorSetup from './TwoFactorSetup';
import {BackupCodes, ChangePasswordForm} from './AccountSecurity';

export default async function SecurityPage() {
  const session = await requireAdmin({allowWithout2fa: true});
  const enabled = !!session.user.twoFactorEnabled;
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Seguridad</h1>
      <h2 className="mt-6 font-display text-lg font-bold">Verificación en dos pasos</h2>
      {enabled ? (
        <>
          <p className="mt-2 rounded-xl border border-border bg-surface p-4 text-sm">
            Está <strong className="text-junta">activada</strong>. Se pedirá un código de tu app de autenticación en cada inicio de sesión.
          </p>
          <h3 className="mt-5 text-sm font-semibold">Códigos de respaldo</h3>
          <BackupCodes />
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">Para usar el back-office hay que activar la verificación en dos pasos con una app de autenticación (Google Authenticator, Aegis, 1Password…).</p>
          <TwoFactorSetup />
        </>
      )}
      <h2 className="mt-8 font-display text-lg font-bold">Contraseña</h2>
      <ChangePasswordForm />
    </main>
  );
}
