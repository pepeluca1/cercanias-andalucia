'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {QRCodeSVG} from 'qrcode.react';
import {authClient} from '@/lib/auth-client';

export default function TwoFactorSetup() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<{uri: string; codes: string[]} | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const input = 'w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-junta/40';
  const button = 'rounded-xl bg-junta px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const {data, error: err} = await authClient.twoFactor.enable({password});
    setBusy(false);
    if (err || !data || !('totpURI' in data)) return setError('Contraseña incorrecta.');
    setSetup({uri: data.totpURI, codes: data.backupCodes});
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const {error: err} = await authClient.twoFactor.verifyTotp({code: code.replace(/\s/g, '')});
    setBusy(false);
    if (err) return setError('Código incorrecto.');
    setDone(true);
  }

  if (done) {
    return (
      <div className="mt-4 grid gap-3 rounded-xl border border-border bg-surface p-4 text-sm">
        <p>
          <strong className="text-junta">2FA activado.</strong> Guarda los códigos de respaldo en un sitio seguro: cada uno sirve una vez si pierdes el móvil.
        </p>
        <ul className="grid grid-cols-2 gap-1 font-mono text-sm">{setup?.codes.map((c) => <li key={c}>{c}</li>)}</ul>
        <button onClick={() => { router.replace('/admin/zonas'); router.refresh(); }} className={`${button} justify-self-start`}>Ya los he guardado, continuar</button>
      </div>
    );
  }

  return setup ? (
    <form onSubmit={confirm} className="mt-4 grid gap-4 rounded-xl border border-border bg-surface p-4 text-sm">
      <p>1. Escanea este código con tu app de autenticación.</p>
      <div className="w-fit rounded-lg bg-white p-3">
        <QRCodeSVG value={setup.uri} size={176} />
      </div>
      <p>2. Escribe el código de 6 dígitos que muestra la app.</p>
      <input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} className={`${input} max-w-48 font-mono tracking-widest`} aria-label="Código de 6 dígitos" />
      {error && <p role="alert" className="text-transport">{error}</p>}
      <button disabled={busy} className={`${button} justify-self-start`}>{busy ? 'Comprobando…' : 'Activar'}</button>
    </form>
  ) : (
    <form onSubmit={start} className="mt-4 grid max-w-sm gap-3 text-sm">
      <label className="grid gap-1 font-medium">
        Confirma tu contraseña
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      </label>
      {error && <p role="alert" className="text-transport">{error}</p>}
      <button disabled={busy} className={`${button} justify-self-start`}>{busy ? 'Un momento…' : 'Empezar'}</button>
    </form>
  );
}
