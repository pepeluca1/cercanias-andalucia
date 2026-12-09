import {mockProvider} from './mock';
import type {RouteProvider} from './types';

/**
 * Motor de rutas elegido por ROUTING_PROVIDER.
 *  - mock (por defecto): rutas inventadas para desarrollar la interfaz.
 *  - motis: pendiente. Aquí se añadirá el adaptador a MOTIS (MOTIS_URL) que traduzca su respuesta a Journey.
 */
export function getRouteProvider(): RouteProvider {
  const id = process.env.ROUTING_PROVIDER ?? 'mock';
  switch (id) {
    case 'mock':
      return mockProvider;
    default:
      throw new Error(`Motor de rutas no disponible: ${id}`);
  }
}
