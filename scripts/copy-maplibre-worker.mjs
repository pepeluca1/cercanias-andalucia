// Copia el worker de MapLibre a /public/maplibre para servirlo desde el mismo origen
// (Turbopack no lo empaqueta bien). Se ejecuta en postinstall, predev y prebuild.
import {cpSync, mkdirSync} from 'node:fs';

const src = 'node_modules/maplibre-gl/dist';
mkdirSync('public/maplibre', {recursive: true});
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) cpSync(`${src}/${f}`, `public/maplibre/${f}`);
console.log('MapLibre worker copiado a public/maplibre');
