'use client';

import {useState} from 'react';
import {authClient} from '@/lib/auth-client';

const input = 'w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-junta/40';
const button = 'rounded-xl bg-junta px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';

export function ChangePasswordForm() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (next.length < 12) return setMsg({ok: false, text: 'La nueva contraseña debe tener al menos 12 caracteres.'});
    if (next !== repeat) return setMsg({ok: false, text: 'Las contraseñas nuevas no coinciden.'});
    setBusy(true);
    const {error} = await authClient.changePassword({currentPassword: current, newPassword: next, revokeOtherSessions: true});
    setBusy(false);
    if (error) return setMsg({ok: false, text: error.status === 429 ? 'Demasiados intentos. Espera unos minutos.' : 'La contraseña actual no es correcta.'});
    setCurrent('');
    setNext('');
    setRepeat('');
    setMsg({ok: true, text: 'Contraseña cambiada. Se han cerrado las demás sesiones.'});
  }

  return (
    <form onSubmit={submit} className="mt-3 grid max-w-sm gap-3 text-sm" aria-label="Cambiar contraseña">
      <label className="grid gap-1 font-medium">
        Contraseña actual
        <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
      </label>
      <label className="grid gap-1 font-medium">
        Nueva contraseña (mínimo 12 caracteres)
        <input type="password" autoComplete="new-password" required minLength={12} value={next} onChange={(e) => setNext(e.target.value)} className={input} />
      </label>
      <label className="grid gap-1 font-medium">
        Repite la nueva contraseña
        <input type="password" autoComplete="new-password" required value={repeat} onChange={(e) => setRepeat(e.target.value)} className={input} />
      </label>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'text-junta' : 'text-transport'}>{msg.text}</p>}
      <button disabled={busy} className={`${button} justify-self-start`}>{busy ? 'Cambiando…' : 'Cambiar contraseña'}</button>
    </form>
  );
}

export function BackupCodes() {
  const [password, setPassword] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const {data, error: err} = await authClient.twoFactor.generateBackupCodes({password});
    setBusy(false);
    if (err || !data) return setError('Contraseña incorrecta.');
    setCodes(data.backupCodes);
    setPassword('');
  }

  return (
    <div className="mt-3 grid max-w-sm gap-3 text-sm">
      {codes ? (
        <>
          <p>Códigos nuevos. <strong>Los anteriores ya no valen.</strong> Cada uno sirve una sola vez; guárdalos en un sitio seguro.</p>
          <ul className="grid grid-cols-2 gap-1 font-mono">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
        </>
      ) : (
        <form onSubmit={submit} className="grid gap-3" aria-label="Generar códigos de respaldo">
          <label className="grid gap-1 font-medium">
            Confirma tu contraseña
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </label>
          {error && <p role="alert" className="text-transport">{error}</p>}
          <button disabled={busy} className={`${button} justify-self-start`}>{busy ? 'Generando…' : 'Generar códigos nuevos'}</button>
        </form>
      )}
    </div>
  );
}
