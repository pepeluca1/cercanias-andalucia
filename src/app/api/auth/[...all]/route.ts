import {toNextJsHandler} from 'better-auth/next-js';
import {getAuth} from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Se crea el manejador al recibir la petición (no al importar) para que `next build` no necesite las variables de entorno.
export function GET(req: Request) {
  return toNextJsHandler(getAuth()).GET(req);
}
export function POST(req: Request) {
  return toNextJsHandler(getAuth()).POST(req);
}
