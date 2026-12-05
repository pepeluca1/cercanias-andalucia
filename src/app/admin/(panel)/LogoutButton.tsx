'use client';

import {useRouter} from 'next/navigation';
import {authClient} from '@/lib/auth-client';

export default function LogoutButton() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await authClient.signOut();
        router.replace('/admin/login');
        router.refresh();
      }}
      className="rounded-lg border border-border px-3 py-1.5 hover:bg-border/50"
    >
      Salir
    </button>
  );
}
