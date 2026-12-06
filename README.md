# Muévete por Andalucía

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

## Back-office (`/admin`)
Panel privado para un único administrador: activar/desactivar, ordenar y renombrar las zonas de cada modo (Cercanías, Metro, Urbano, Metropolitano). **No permite crear ni borrar zonas**: las zonas válidas están en `src/lib/types.ts` y se cargan en la base de datos con el seed.

Pila: Neon Postgres + Drizzle (`src/db`), Better Auth (correo + contraseña + 2FA TOTP obligatorio, registro público desactivado, límite de intentos), Server Actions + Zod, dnd-kit.

### Puesta en marcha
1. Crea una base de datos en Neon (desde el Marketplace de Vercel o en neon.tech) y copia su cadena de conexión *pooled*.
2. Copia `.env.example` a `.env.local` y rellénalo (`DATABASE_URL`, `BETTER_AUTH_SECRET` con `openssl rand -base64 32`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`).
3. `npm install`, y después:

        npm run db:migrate     # crea las tablas
        npm run db:seed        # carga las zonas (idempotente: nunca pisa nombres, orden ni estado ya editados)
        npm run admin:create   # crea el administrador (ver abajo)

   `admin:create` lee `ADMIN_EMAIL` y `ADMIN_PASSWORD` (mínimo 12 caracteres); en PowerShell:
   `$env:ADMIN_EMAIL='tu@correo.es'; $env:ADMIN_PASSWORD='contraseña larga'; npm run admin:create`. Se niega a crear un segundo usuario.
4. Entra en `/admin`, inicia sesión y activa el 2FA (QR + códigos de respaldo). Hasta activarlo, solo se ve la pantalla de Seguridad.

### Vercel
Define en el proyecto las mismas variables (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` = URL pública, `NEXT_PUBLIC_SITE_URL`). Las migraciones y el seed se ejecutan desde tu equipo con `DATABASE_URL` apuntando a la base de producción.

### Cómo funciona con el mapa
La página pública lee las zonas con `unstable_cache` (etiqueta `regions`, 5 min); al guardar en el back-office se invalida la etiqueta y el cambio se ve al instante. Si la base de datos no responde o falta la configuración, el mapa usa las zonas por defecto del código.

### Añadir una zona nueva
Añádela a las constantes de `src/lib/types.ts` (`NUCLEOS`, `BUS_AREAS`…) junto con sus datos y ejecuta `npm run db:seed`: solo inserta las que falten.

## Importación de feeds (NAP)

Las fuentes de datos se gestionan en el back-office (**Fuentes**, `/admin/feeds`): activar, indicar el **id del conjunto de datos del NAP** (o una URL directa) y lanzar la importación.

- **Qué hace:** `scripts/import-feeds.ts` consulta el NAP (`/api/v2/conjunto-dato/{id}`), elige el fichero GTFS más reciente, lo descarga con la cabecera `ApiKey`, lo convierte con el script de Python de cada fuente y sustituye los JSON de `data/`. Si la versión en origen no ha cambiado, no hace nada. Si el número de paradas cae a menos de la mitad, aborta (usa «Forzar» para saltarlo).
- **Dónde corre:** en GitHub Actions: cada noche y bajo demanda. Copia `docs/github-actions/import-feeds.yml` a `.github/workflows/import-feeds.yml`. Sube los cambios de `data/` al repositorio y Vercel despliega solo (Vercel no puede hacer la conversión: pandas, ficheros grandes).
- **Secretos del repositorio** (Settings → Secrets and variables → Actions): `DATABASE_URL` (la misma de Neon) y `NAP_API_KEY`.
- **Botón «Importar ahora»:** variables en Vercel `GITHUB_REPOSITORY` (`usuario/repo`), `GITHUB_DISPATCH_TOKEN` (token fino de GitHub, solo ese repo, permiso Actions: Read and write) y, si no es `main`, `GITHUB_REF_NAME`.
- **Local:** `npm run import:feeds -- --feed emt-malaga --force` (necesita `DATABASE_URL`, `python3` con `pandas` y `unzip`).
- **Licencia NAP:** el pie de página cita a MITRAMS, indica que los datos están procesados, muestra «Powered by MITRAMS» con enlace y conserva la fecha de actualización de cada fuente (campo `fechaActualizacion` del NAP).
- Los endpoints están resumidos en `docs/nap/nap-api-v2.resumen.json`.
