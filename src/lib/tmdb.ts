
/** Películas de The Movie Database (TMDB). Hace falta TMDB_API_KEY (el «API Read Access Token»). */
export interface Film {
  id: number;
  title: string;
  overview: string;
  poster: string | null;
  release: string | null;
  rating: number | null;
}

interface TmdbResult {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
}

const BASE = process.env.TMDB_API_BASE ?? 'https://api.themoviedb.org/3';
export const POSTER_BASE = 'https://image.tmdb.org/t/p/w342';
const HOURS_6 = 6 * 60 * 60;

export const tmdbConfigured = () => !!process.env.TMDB_API_KEY;

async function list(kind: 'now_playing' | 'upcoming', language: string, pages: number): Promise<Film[] | null> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  const lang = language === 'en' ? 'en-US' : 'es-ES';
  try {
    const out: Film[] = [];
    const seen = new Set<number>(); // TMDB puede repetir películas entre páginas
    for (let page = 1; page <= pages; page++) {
      const res = await fetch(`${BASE}/movie/${kind}?language=${lang}&region=ES&page=${page}`, {
        headers: {Authorization: `Bearer ${key}`, accept: 'application/json'},
        next: {revalidate: HOURS_6, tags: ['tmdb']}
      });
      if (!res.ok) return out.length ? out : null;
      const data = (await res.json()) as {results: TmdbResult[]; total_pages: number};
      for (const r of data.results) {
        if (!r.poster_path || seen.has(r.id)) continue;
        seen.add(r.id);
        out.push({
          id: r.id,
          title: r.title,
          overview: r.overview ?? '',
          poster: r.poster_path,
          release: r.release_date || null,
          rating: r.vote_count && r.vote_count >= 20 && r.vote_average ? Math.round(r.vote_average * 10) / 10 : null
        });
      }
      if (page >= data.total_pages) break;
    }
    return out;
  } catch {
    return null;
  }
}

/** En cartel en España. null = TMDB no configurado o no responde. */
export const getNowPlaying = (language: string) => list('now_playing', language, 2);
export const getUpcoming = (language: string) => list('upcoming', language, 1);
