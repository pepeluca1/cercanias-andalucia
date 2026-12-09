/** Hoy en Madrid (YYYY-MM-DD). La agenda se evalúa siempre en hora local española, no en la del servidor. */
export const todayMadrid = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid'}).format(new Date());

/** Decodifica las entidades HTML habituales (nombradas y numéricas). */
export function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;?/gi, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

/** Quita etiquetas HTML y decodifica entidades. */
export function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return decodeEntities(
    html
      .replace(/<\/(p|div|li|h\d)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

export const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);
