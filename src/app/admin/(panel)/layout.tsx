import Link from 'next/link';
import {requireAdmin} from '@/lib/admin';
import LogoutButton from './LogoutButton';

export default async function PanelLayout({children}: {children: React.ReactNode}) {
  const session = await requireAdmin({allowWithout2fa: true});
  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">Back-office</p>
          <p className="font-display text-xl font-bold">Muévete por <span className="text-junta">Andalucía</span></p>
        </div>
        <nav className="flex items-center gap-1 text-sm font-semibold" aria-label="Secciones">
          <Link href="/admin/zonas" className="rounded-lg px-3 py-1.5 hover:bg-border/50">Áreas y modos</Link>
          <Link href="/admin/eventos" className="rounded-lg px-3 py-1.5 hover:bg-border/50">Eventos</Link>
          <Link href="/admin/ajustes" className="rounded-lg px-3 py-1.5 hover:bg-border/50">Ajustes</Link>
          <Link href="/admin/feeds" className="rounded-lg px-3 py-1.5 hover:bg-border/50">Fuentes</Link>
          <Link href="/admin/historial" className="rounded-lg px-3 py-1.5 hover:bg-border/50">Historial</Link>
          <Link href="/admin/seguridad" className="rounded-lg px-3 py-1.5 hover:bg-border/50">Seguridad</Link>
          <span className="mx-2 hidden text-xs font-normal text-muted sm:inline">{session.user.email}</span>
          <LogoutButton />
        </nav>
      </header>
      {children}
    </div>
  );
}
