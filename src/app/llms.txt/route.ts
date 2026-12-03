import {SITE} from '@/config/site';

export function GET() {
  const body = `# ${SITE.name}

> ${SITE.description}

- Mapa: ${SITE.url}/es/transporte
- API de paradas: ${SITE.url}/api/cercanias/stops
- API de líneas: ${SITE.url}/api/cercanias/lines
- API de autobuses: ${SITE.url}/api/consorcios/stops
- Datos: Cercanías (Renfe: GTFS y GTFS-RT, Sevilla, Cádiz y Málaga) y GTFS de la Red de Consorcios de Transporte de Andalucía (horario programado).
`;
  return new Response(body, {headers: {'Content-Type': 'text/plain; charset=utf-8'}});
}
