import {unstable_cache} from 'next/cache';
import {BAHIA_MUNICIPIOS, type EventCategory, type EventCity} from './events-config';
import {decodeEntities, stripHtml, todayMadrid, truncate} from './agenda-utils';
import {normalize} from './geo';
import type {EventItem} from './ticketmaster';

/**
 * Agenda Cultural de Andalucía (Agencia Andaluza de Instituciones Culturales, Junta de Andalucía).
 * No tiene API ni feed: el buscador devuelve HTML (Drupal) con 12 actividades por página, ordenado por fecha de inicio.
 * Se lee con poca frecuencia (caché de 6 h) y se cita siempre el origen.
 */
const SITE = 'https://www.juntadeandalucia.es';
const BASE = process.env.AGENDA_CULTURAL_BASE ?? `${SITE}/aaiicc/agendaculturaldeandalucia`;
const HOURS_6 = 6 * 60 * 60;
const PAGE_SIZE = 12;
const MAX_PAGES = 30;
const CONCURRENCY = 4;
/** Días hacia delante que se piden. */
const WINDOW_DAYS = 14;
/** Las actividades «permanentes» (visitas guiadas de 2024 a 2030…) no son planes: se descartan las que duran más de esto. */
const MAX_SPAN_DAYS = 300;

/** Identificadores de provincia del buscador. */
const PROVINCE: Record<string, number> = {sevilla: 1445, malaga: 1444, granada: 1485, cadiz: 1439};

const MONTHS: Record<string, string> = {enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06', julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10', noviembre: '11', diciembre: '12'};

export type Card = {path: string; title: string; start: string; end: string | null; space: string | null; schedule: string | null; image: string | null};

/** Extrae las tarjetas de actividad de una página de resultados. Función pura (se prueba con HTML real). */
export function parseCards(html: string): Card[] {
  const cards: Card[] = [];
  for (const raw of html.split('<article role="article"').slice(1)) {
    const part = raw.split('</article>')[0];
    const head = /<div\s+class="headline[^"]*">\s*<a\s+href="([^"]+)"[^>]*>\s*([\s\S]*?)\s*<\/a>/.exec(part);
    if (!head) continue;
    const dates = [...part.matchAll(/text-4xl font-light">\s*(\d{1,2})\s*<\/div>\s*<div>\s*<div[^>]*>\s*([A-Za-zÁÉÍÓÚáéíóúñ]+)\s*<\/div>\s*<div[^>]*>\s*(\d{4})\s*<\/div>/g)].map((m) => {
      const month = MONTHS[normalize(m[2])];
      return month ? `${m[3]}-${month}-${m[1].padStart(2, '0')}` : null;
    });
    if (!dates.length || !dates[0]) continue;
    const end = dates[1] && dates[1] > dates[0] ? dates[1] : null;
    const space = /<div\s+class="text-accent text_base">\s*<a\s[^>]*>([^<]+)<\/a>/.exec(part)?.[1];
    // El horario va tras el icono del reloj y antes del siguiente icono, si lo hay
    const clock = part.split('fa-clock')[1];
    const schedule = clock ? stripHtml(clock.split(/<i class=/)[0].replace(/^[^>]*><\/i>/, '')) : '';
    const img = /<img\s+src="([^"]+)"/.exec(part)?.[1];
    cards.push({
      path: head[1],
      title: stripHtml(head[2]),
      start: dates[0],
      end,
      space: space ? decodeEntities(space).trim() : null,
      schedule: schedule || null,
      image: img && !/nofoto/i.test(img) ? img : null
    });
  }
  return cards;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

function categoryOf(text: string): EventCategory {
  const t = normalize(text);
  if (/exposici|muestra|galeria/.test(t)) return 'exhibition';
  if (/flamenco|concierto|musica|coral|jazz|orquesta|sinfonic|recital|cantaor|guitarra|zambomba|villancico/.test(t)) return 'music';
  if (/taller|infantil|familiar|ninos|ninas|cuentacuentos|cuentos|marioneta|titere/.test(t)) return 'family';
  if (/teatro|danza|ballet|circo|espectaculo|cine|proyeccion|pelicula|monologo|comedia|zarzuela|opera|poesia|ciclo/.test(t)) return 'arts';
  if (/feria|jornada|congreso|salon|mercadillo|mercado/.test(t)) return 'fair';
  return 'other';
}

export function toEvent(c: Card, today: string): EventItem | null {
  if ((c.end ?? c.start) < today) return null;
  if (c.end && daysBetween(c.start, c.end) > MAX_SPAN_DAYS) return null;
  // El buscador da «Recinto - Municipio» o «Recinto. Municipio - Provincia»: se muestra tal cual, sin intentar separarlo
  return {
    id: `agenda-${c.path.split('/').pop()}`,
    source: 'junta',
    name: c.title,
    url: c.path.startsWith('http') ? c.path : `${SITE}${c.path}`,
    image: c.image ? (c.image.startsWith('http') ? c.image : `${SITE}${c.image}`) : null,
    date: c.start,
    endDate: c.end,
    time: c.schedule ? truncate(c.schedule, 60) : null,
    venue: c.space ? c.space.replace(/\s*-\s*$/, '') || null : null,
    city: null,
    category: categoryOf(`${c.title} ${c.space ?? ''}`),
    free: /gratuit|gratis|entrada libre/i.test(c.title + ' ' + (c.schedule ?? '')),
    price: null,
    priceText: null,
    description: null
  };
}

const BAHIA_RE = new RegExp(`(^|[\\s.,-])(${BAHIA_MUNICIPIOS.map((m) => normalize(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})($|[\\s.,-])`);
/** ¿El texto del espacio («Teatro Falla - Cádiz») menciona un municipio de la Bahía? */
const inBahia = (space: string | null) => !!space && BAHIA_RE.test(normalize(space));

const UA = 'RecorreAndalucia/1.0 (agenda de planes; contacto en el sitio web)';

async function fetchPage(qs: URLSearchParams, page: number): Promise<string> {
  qs.set('page', String(page));
  const res = await fetch(`${BASE}/buscador?${qs}`, {cache: 'no-store', headers: {'user-agent': UA, 'accept-language': 'es'}, signal: AbortSignal.timeout(15000)});
  if (!res.ok) throw new Error(`Agenda Cultural ${res.status}`);
  return res.text();
}

const load = (cityId: string) =>
  unstable_cache(
    async (): Promise<EventItem[]> => {
      const today = todayMadrid();
      const to = new Date(Date.parse(`${today}T00:00:00Z`) + WINDOW_DAYS * 86400000).toISOString().slice(0, 10);
      const qs = new URLSearchParams({text: '', province: String(PROVINCE[cityId]), audience: 'All', topic: 'All', date_from: today, date_to: to});
      const first = await fetchPage(new URLSearchParams(qs), 0);
      const total = Number(/(\d[\d.]*)\s+Actividades/.exec(first)?.[1]?.replace(/\./g, '') ?? 0);
      const pages = Math.min(Math.ceil(total / PAGE_SIZE), MAX_PAGES);
      const htmls = [first];
      // Va ordenado por fecha de inicio: lo más cercano está en las últimas páginas, así que hay que leerlas todas
      for (let p = 1; p < pages; p += CONCURRENCY) {
        const batch = Array.from({length: Math.min(CONCURRENCY, pages - p)}, (_, i) => fetchPage(new URLSearchParams(qs), p + i));
        htmls.push(...(await Promise.all(batch)));
      }
      const seen = new Set<string>();
      const out: EventItem[] = [];
      for (const html of htmls) {
        for (const card of parseCards(html)) {
          const e = toEvent(card, today);
          if (!e || seen.has(e.id)) continue;
          if (cityId === 'cadiz' && !inBahia(e.venue)) continue;
          seen.add(e.id);
          out.push(e);
        }
      }
      return out;
    },
    ['agenda-cultural-v1', cityId],
    {tags: ['events'], revalidate: HOURS_6}
  )();

/** Próximas actividades de la Agenda Cultural de Andalucía en la provincia. Si falla devuelve [] (la agenda sigue con las otras fuentes). */
export async function getAgendaCultural(city: EventCity): Promise<EventItem[]> {
  if (!PROVINCE[city.id]) return [];
  try {
    return await load(city.id);
  } catch (e) {
    console.error('[eventos] Agenda Cultural de Andalucía:', e instanceof Error ? e.message : e);
    return [];
  }
}
