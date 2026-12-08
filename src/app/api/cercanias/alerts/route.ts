import {NextResponse, type NextRequest} from 'next/server';
import {getStops} from '@/lib/data';
import {getAlerts, getTripIndex, routePrefixToNucleo} from '@/lib/realtime';

/** Avisos de Renfe que afectan a Sevilla, Cádiz o Málaga (por route_id, stop_id o viaje). */
export async function GET(req: NextRequest) {
  const nucleo = req.nextUrl.searchParams.get('nucleo');
  const lang = req.nextUrl.searchParams.get('lang') ?? 'es';
  const snap = await getAlerts();
  const stopNucleo = new Map(getStops().map((s) => [s.id, s.nucleo]));
  const idx = getTripIndex();
  const nowS = Date.now() / 1000;
  const alerts = snap.data
    .map((a) => {
      const set = new Set<string>();
      a.routes.forEach((r) => {
        const n = routePrefixToNucleo(r);
        if (n) set.add(n);
      });
      a.stops.forEach((s) => {
        const n = stopNucleo.get(s);
        if (n) set.add(n);
      });
      // Texto en el idioma de la web si Renfe lo publica; si no, el que haya (normalmente español)
      const {i18n, ...rest} = a;
      return {...rest, header: i18n?.header[lang] ?? a.header, description: i18n?.description[lang] ?? a.description, nucleos: [...set]};
    })
    .filter((a) => a.nucleos.length && (!a.end || a.end >= nowS) && (!a.start || a.start <= nowS) && (!nucleo || a.nucleos.includes(nucleo)));
  void idx;
  return NextResponse.json({ok: snap.ok, alerts}, {headers: {'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120'}});
}
