// Carga .env.local (o .env) si existe, sin dependencias. Debe importarse el primero.
for (const f of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(f);
  } catch {
    /* no existe */
  }
}
