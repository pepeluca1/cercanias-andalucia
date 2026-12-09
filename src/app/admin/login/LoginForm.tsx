'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {authClient} from '@/lib/auth-client';
import {TRUST_DEVICE_WEEKS} from '@/lib/auth-config';

export default function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [useBackup, setUseBackup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (status?: number) =>
    setError(status === 429 ? 'Demasiados intentos. Espera unos minutos.' : step === 'code' ? 'Código incorrecto.' : 'Correo o contraseña incorrectos.');

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const {data, error: err} = await authClient.signIn.email({email, password});
    setBusy(false);
    if (err) return fail(err.status);
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) return setStep('code');
    router.replace('/admin/zonas');
    router.refresh();
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const {error: err} = useBackup ? await authClient.twoFactor.verifyBackupCode({code: code.trim(), trustDevice: trust}) : await authClient.twoFactor.verifyTotp({code: code.replace(/\s/g, ''), trustDevice: trust});
    setBusy(false);
    if (err) return fail(err.status);
    router.replace('/admin/zonas');
    router.refresh();
  }

  const input = 'w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-junta/40';
  const button = 'w-full rounded-xl bg-junta px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';

  return step === 'password' ? (
    <form onSubmit={submitPassword} className="grid gap-3" aria-label="Iniciar sesión">
      <label className="grid gap-1 text-sm font-medium">
        Correo
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Contraseña
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      </label>
      {error && <p role="alert" className="text-sm text-transport">{error}</p>}
      <button disabled={busy} className={button}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  ) : (
    <form onSubmit={submitCode} className="grid gap-3" aria-label="Verificación en dos pasos">
      <label className="grid gap-1 text-sm font-medium">
        {useBackup ? 'Código de respaldo' : 'Código de la app de autenticación'}
        <input inputMode={useBackup ? 'text' : 'numeric'} autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} className={`${input} font-mono tracking-widest`} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} className="h-4 w-4 accent-[var(--color-junta)]" />
        Confiar en este equipo {TRUST_DEVICE_WEEKS} semanas
      </label>
      {error && <p role="alert" className="text-sm text-transport">{error}</p>}
      <button disabled={busy} className={button}>{busy ? 'Verificando…' : 'Verificar'}</button>
      <button type="button" onClick={() => { setUseBackup(!useBackup); setCode(''); setError(null); }} className="text-left text-xs text-muted underline">
        {useBackup ? 'Usar el código de la app' : 'Usar un código de respaldo'}
      </button>
    </form>
  );
}
