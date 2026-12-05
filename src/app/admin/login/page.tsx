import {redirect} from 'next/navigation';
import {headers} from 'next/headers';
import {getAuth} from '@/lib/auth';
import LoginForm from './LoginForm';

export default async function LoginPage() {
  const h = await headers();
  const session = await getAuth().api.getSession({headers: h});
  if (session) redirect('/admin/zonas');
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-wider text-muted">Back-office</p>
        <h1 className="font-display text-2xl font-bold">Muévete por <span className="text-junta">Andalucía</span></h1>
      </div>
      <LoginForm />
    </main>
  );
}
