import {internalProvider} from './internal';
import {mockProvider} from './mock';
import type {RouteProvider} from './types';

/**
 * Motor de rutas elegido por ROUTING_PROVIDER.
 *  - mock: rutas inventadas para desarrollar la interfaz.
 *  - internal (por defecto): planificador propio (RAPTOR) sobre data/routing, sin servidor aparte.
 *  - motis: pendiente. Aquí se añadirá el adaptador a MOTIS (MOTIS_URL) que traduzca su respuesta a Journey.
 */
export function getRouteProvider(): RouteProvider {
  const id = process.env.ROUTING_PROVIDER ?? 'internal';
  switch (id) {
    case 'internal':
      return internalProvider;
    case 'mock':
      return mockProvider;
    default:
      throw new Error(`Motor de rutas no disponible: ${id}`);
  }
}
