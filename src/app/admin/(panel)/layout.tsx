import {requireAdmin} from '@/lib/admin';
import AdminNav from './AdminNav';
import LogoutButton from './LogoutButton';

export default async function PanelLayout({children}: {children: React.ReactNode}) {
  const session = await requireAdmin({allowWithout2fa: true});
  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">Back-office</p>
          <p className="font-display text-xl font-bold">Muévete por <span className="text-junta">Andalucía</span></p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-xs text-muted sm:inline">{session.user.email}</span>
          <LogoutButton />
        </div>
      </header>
      <div className="flex flex-col gap-6 md:flex-row md:gap-8">
        <AdminNav />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
