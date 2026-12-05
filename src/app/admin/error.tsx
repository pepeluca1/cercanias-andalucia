'use client';

export default function AdminError({reset}: {error: Error & {digest?: string}; reset: () => void}) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
      <h1 className="font-display text-2xl font-bold">No se puede abrir el back-office</h1>
      <p className="text-sm text-muted">
        Casi siempre es un problema de configuración o de conexión con la base de datos. Comprueba que existen y son correctas las variables <code className="font-mono">DATABASE_URL</code>,{' '}
        <code className="font-mono">BETTER_AUTH_SECRET</code> y <code className="font-mono">BETTER_AUTH_URL</code>, que la base de datos está activa y que has ejecutado{' '}
        <code className="font-mono">npm run db:migrate</code>. El detalle del error está en la consola del servidor.
      </p>
      <button onClick={reset} className="w-fit rounded-xl bg-junta px-4 py-2 text-sm font-semibold text-white">Reintentar</button>
    </main>
  );
}
