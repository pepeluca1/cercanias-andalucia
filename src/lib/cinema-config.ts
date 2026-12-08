/**
 * Ciudades y cines de la cartelera. Cada cine declara de dónde saldrían sus sesiones (`provider`):
 * hoy todos son 'none' (solo se enlaza a la web de la cadena); más adelante 'manual' o un lector de su web.
 */
export type CinemaProvider = 'none' | 'manual';

export interface Cinema {
  id: string;
  name: string;
  chain: string;
  address: string;
  municipality: string;
  /** Web de la cadena (o del cine, si se conoce). */
  url?: string;
  /** Solo versión original subtitulada, para mostrarlo como etiqueta. */
  vose?: boolean;
  provider: CinemaProvider;
}

export interface CinemaCity {
  id: string;
  name: string;
  cinemas: Cinema[];
}

const YELMO = 'https://www.yelmocines.es';
const CINESUR = 'https://www.cinesur.com';
const CINESA = 'https://www.cinesa.es';
const KINEPOLIS = 'https://www.kinepolis.es';

export const CINEMA_CITIES: CinemaCity[] = [
  {
    id: 'sevilla',
    name: 'Sevilla',
    cinemas: [
      {id: 'sevilla-lagoh', name: 'Yelmo Cines Premium Lagoh', chain: 'Yelmo', address: 'C.C. Lagoh, Av. de Palmas Altas, s/n', municipality: 'Sevilla', url: YELMO, provider: 'none'},
      {id: 'sevilla-nervion', name: 'mk2 Cinesur Nervión Plaza', chain: 'Cinesur', address: 'Av. Luis de Morales, s/n', municipality: 'Sevilla', url: CINESUR, provider: 'none'},
      {id: 'sevilla-avenida5', name: 'Avenida 5 Cines', chain: 'Independiente', address: 'C/ Marqués de Paradas, 15', municipality: 'Sevilla', vose: true, provider: 'none'},
      {id: 'sevilla-axion', name: 'Cines Axion Sevilla', chain: 'Axion', address: 'C.C. Aleste Plaza, C/ Periodista José Antonio Garmendia, 3', municipality: 'Sevilla', provider: 'none'},
      {id: 'sevilla-losarcos', name: 'Los Arcos Multicines', chain: 'Multicines', address: 'C.C. Los Arcos, Av. de Andalucía, s/n', municipality: 'Sevilla', provider: 'none'},
      {id: 'sevilla-camas', name: 'Cinesa Camas', chain: 'Cinesa', address: 'C.C. Camas Aljarafe, C/ Poeta Muñoz San Román, s/n', municipality: 'Camas', url: CINESA, provider: 'none'}
    ]
  },
  {
    id: 'malaga',
    name: 'Málaga',
    cinemas: [
      {id: 'malaga-vialia', name: 'Yelmo Cines Vialia Málaga', chain: 'Yelmo', address: 'C.C. Vialia, C/ Explanada de la Estación, s/n', municipality: 'Málaga', url: YELMO, provider: 'none'},
      {id: 'malaga-plazamayor', name: 'Yelmo Cines Plaza Mayor', chain: 'Yelmo', address: 'Centro de Ocio Plaza Mayor, Av. Alfonso Ponce de León, 1', municipality: 'Málaga', url: YELMO, provider: 'none'},
      {id: 'malaga-nostrum', name: 'mk2 Cinesur Málaga Nostrum', chain: 'Cinesur', address: 'Parque Comercial Málaga Nostrum, C/ Jaén, 1', municipality: 'Málaga', url: CINESUR, provider: 'none'},
      {id: 'malaga-albeniz', name: 'Cine Albéniz', chain: 'Independiente', address: 'C/ Alcazabilla, 4', municipality: 'Málaga', vose: true, provider: 'none'},
      {id: 'malaga-rosaleda', name: 'Multicines Rosaleda', chain: 'Unión Cine Ciudad', address: 'C.C. Rosaleda', municipality: 'Málaga', provider: 'none'}
    ]
  },
  {
    id: 'granada',
    name: 'Granada',
    cinemas: [
      {id: 'granada-kinepolis', name: 'Kinépolis Granada', chain: 'Kinépolis', address: 'Parque Comercial Kinépolis, Blvd. Billy Wilder, s/n', municipality: 'Pulianas', url: KINEPOLIS, provider: 'none'},
      {id: 'granada-nevada', name: 'Kinépolis Nevada', chain: 'Kinépolis', address: 'C.C. Nevada, C/ Hipócrates, s/n', municipality: 'Armilla', url: KINEPOLIS, provider: 'none'},
      {id: 'granada-megarama', name: 'Megarama Granada', chain: 'Megarama', address: 'C.C. Neptuno, C/ Arabial, 45', municipality: 'Granada', provider: 'none'}
    ]
  },
  {
    id: 'cadiz',
    name: 'Bahía de Cádiz',
    cinemas: [
      {id: 'cadiz-mk2', name: 'mk2 Bahía de Cádiz', chain: 'mk2', address: 'Av. de las Cortes, s/n', municipality: 'Cádiz', provider: 'none'},
      {id: 'cadiz-alandalus', name: 'Al-Andalus Cádiz', chain: 'Al-Andalus', address: 'C/ Barrié, 26', municipality: 'Cádiz', provider: 'none'},
      {id: 'cadiz-bahiasur', name: 'Yelmo Cines Premium Bahía Sur', chain: 'Yelmo', address: 'C.C. Bahía Sur, Av. Caño Herrera, s/n', municipality: 'San Fernando', url: YELMO, provider: 'none'},
      {id: 'cadiz-plazasf', name: 'Cines Plaza San Fernando', chain: 'Independiente', address: 'Av. Almirante León Herrero, 16', municipality: 'San Fernando', provider: 'none'},
      {id: 'cadiz-areasur', name: 'Yelmo Cines Área Sur', chain: 'Yelmo', address: 'C.C. Área Sur, N-IV km 639', municipality: 'Jerez de la Frontera', url: YELMO, provider: 'none'},
      {id: 'cadiz-artesiete', name: 'Artesiete Bahía', chain: 'Artesiete', address: 'Pol. Ind. Guadalete, 17', municipality: 'El Puerto de Santa María', provider: 'none'},
      {id: 'cadiz-salinas', name: 'Multicines Las Salinas', chain: 'Multicines', address: 'Av. de los Descubrimientos, s/n, Pol. Ind. El Torno I', municipality: 'Chiclana de la Frontera', provider: 'none'}
    ]
  }
];

export const DEFAULT_CINEMA_CITY = 'sevilla';
export const findCinemaCity = (id: string | undefined | null) => CINEMA_CITIES.find((c) => c.id === id) ?? CINEMA_CITIES[0];
