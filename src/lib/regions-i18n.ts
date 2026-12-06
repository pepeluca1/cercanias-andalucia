import {DEFAULT_AREAS, DEFAULT_MODES, type RegionsConfig} from './regions-config';

/**
 * Traduce los nombres de áreas y modos que siguen con el nombre por defecto. Si el administrador los ha renombrado
 * en el back-office, se respeta su texto (el back-office es de un solo idioma).
 */
export function localizeRegions(cfg: RegionsConfig, lookup: (key: string) => string | undefined, locale: string): RegionsConfig {
  if (locale === 'es') return cfg;
  const area = (a: {id: string; name: string}) => {
    const def = DEFAULT_AREAS.find((x) => x.id === a.id);
    return def && def.name === a.name ? {...a, name: lookup(`areas.${a.id}`) ?? a.name} : a;
  };
  const mode = (m: {id: string; name: string}) => {
    const def = DEFAULT_MODES.find((x) => x.id === m.id);
    return def && def.name === m.name ? {...m, name: lookup(`modes.${m.id}`) ?? m.name} : m;
  };
  const out = {...cfg, areaList: cfg.areaList.map(area), modeList: cfg.modeList.map((m) => ({...m, name: mode(m).name}))} as RegionsConfig;
  for (const m of ['train', 'metro', 'emt', 'bus'] as const) out[m] = cfg[m].map(area);
  return out;
}
