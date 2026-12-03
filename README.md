# Transporte Andalucía

Web con el mismo stack que conocevalencia.es y una única sección, `/es/transporte`:
Next.js (App Router, RSC) · Tailwind CSS 4 · next-intl · MapLibre GL + OpenFreeMap · Lucide · JSON-LD · manifest PWA · llms.txt · listo para Vercel.

## Arranque
    npm install
    npm run dev          # http://localhost:3000  (NEXT_PUBLIC_SITE_URL para canonicals/OG)
    npm run build && npm start

## Actualizar los datos (el GTFS de Renfe caduca; el actual cubre 2026-12-03 → 2027-01-01)
    curl -LO https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip
    unzip -d gtfs fomento_transit.zip
    GTFS_DIR=gtfs npm run data      # requiere python3 + pandas; regenera data/*.json

## Autobuses: Red de Consorcios de Transporte de Andalucía (nueve áreas)
Fuente: GTFS unificado `https://api.ctan.es/v1/datos/UNIFICADO/gtfs.zip` (horario programado, sin tiempo real; metro, tranvía y urbanos municipales no incluidos).
    unzip -d ctan gtfs.zip
    python3 -I scripts/build_consorcios.py ctan data/consorcios      # requiere pandas
Las salidas se calculan en la API a partir del patrón semanal de cada servicio (los festivos sin servicio no se publican en el GTFS).

## Metro de Málaga
Fuente: `https://metromalaga.es/GTFS/GTFS_METRO_MALAGA.zip` (horario programado). El GTFS no trae `calendar.txt`: cada fecha viene en `calendar_dates.txt`.
    unzip -d gtfs_metro GTFS_METRO_MALAGA.zip
    python3 -I scripts/build_metro_malaga.py gtfs_metro data/metro      # requiere pandas
API: `/api/metro/stops`, `/api/metro/lines`, `/api/metro/stops/{id}/departures`.

## API
- `GET /api/cercanias/stops`, `GET /api/cercanias/lines`
- `GET /api/cercanias/stops/{id}/departures?limit=8[&at=YYYY-MM-DDTHH:MM]` (horario + GTFS-RT: retrasos y supresiones; con `at` devuelve solo horario teórico)
- `GET /api/cercanias/vehicles` (trenes en circulación), `GET /api/cercanias/alerts?nucleo=sevilla` (avisos)
- `GET /api/consorcios/stops`, `GET /api/consorcios/lines[?area=sevilla]`, `GET /api/consorcios/stops/{id}/departures`
- `GET /api/cercanias/realtime-status` (diagnóstico: feeds descargados y cuántos trip_id casan con el horario)

## Tiempo real (GTFS-RT de Renfe)
Feeds: `https://gtfsrt.renfe.com/{trip_updates,vehicle_positions,alerts}.pb` (cambiable con `RENFE_RT_BASE`).
Caché en memoria de 15 s por instancia; si Renfe falla, se usan los últimos datos buenos hasta 5 min y después el horario teórico.
Tras desplegar, abre `/api/cercanias/realtime-status` y comprueba que `matchedAndalucia` > 0.

## Pendiente / siguientes pasos
- Más operadores (Metro Málaga, consorcios) y más idiomas (añadir `messages/<loc>.json` y listarlo en `src/i18n/routing.ts`).

Datos: Renfe Cercanías (CC-BY-4.0). Mapa: © OpenStreetMap contributors vía OpenFreeMap.

## EMT Málaga (autobuses urbanos)
Fuente horarios: `https://datosabiertos.malaga.eu/recursos/transporte/EMT/lineasYHorarios/google_transit.zip` (CC BY 4.0, ficheros `.csv`; las fechas vienen en `calendar_dates.csv`).
    unzip -d gtfs_emt google_transit.zip
    python3 -I scripts/build_emt_malaga.py gtfs_emt data/emt      # requiere pandas
Tiempo real (posiciones, sin retrasos por parada): CSV `.../EMT/EMTlineasUbicaciones/lineasyubicaciones.csv`, actualizado cada minuto, leído en servidor por `/api/emt/vehicles` (caché 20 s). Se enlaza con el GTFS por `codLinea` = nombre corto de la línea.
API: `/api/emt/stops`, `/api/emt/lines`, `/api/emt/geometry`, `/api/emt/vehicles`, `/api/emt/stops/{id}/departures`.
