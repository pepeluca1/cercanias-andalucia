#!/usr/bin/env python3
"""Urbanos de Cádiz capital desde OpenStreetMap (export de Overpass Turbo en GeoJSON). No hay horarios: la empresa no publica open data.
Uso: python3 -I scripts/build_emt_cadiz_osm.py <export.geojson> [salida=data/emt/cadiz]
Salida: stops.json, lines.json, geometry.json, departures.json (vacío), meta.json (noSchedule).
Datos © colaboradores de OpenStreetMap, licencia ODbL.
"""
import json, math, sys
from pathlib import Path

src = Path(sys.argv[1])
out = Path(sys.argv[2] if len(sys.argv) > 2 else 'data/emt/cadiz')
out.mkdir(parents=True, exist_ok=True)
feats = json.load(open(src, encoding='utf-8'))['features']

rels = {}   # id -> {ref, name, colour, from, to, lines: [[lon,lat]…][]}
for f in feats:
    p = f['properties']
    if not f['id'].startswith('relation') or p.get('route') != 'bus':
        continue
    g = f['geometry']
    parts = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    rels[int(f['id'].split('/')[1])] = {'ref': p['ref'], 'name': p.get('name', ''), 'colour': p.get('colour', '#1c5bae'), 'from': p.get('from', ''), 'to': p.get('to', ''),
                                         'parts': [[[round(x, 5), round(y, 5)] for x, y in part] for part in parts]}

def key(ref): return f'emt-cadiz-{ref}'

def proj_pos(pt, line):
    """Posición (0..) del punto proyectado sobre la polilínea: segmento + fracción."""
    kx = math.cos(math.radians(pt[1]))
    best = (1e18, 0.0)
    for i in range(len(line) - 1):
        ax, ay, bx, by = line[i][0] * kx, line[i][1], line[i + 1][0] * kx, line[i + 1][1]
        dx, dy = bx - ax, by - ay
        n = dx * dx + dy * dy
        t = 0 if n == 0 else max(0, min(1, ((pt[0] * kx - ax) * dx + (pt[1] - ay) * dy) / n))
        d = (pt[0] * kx - (ax + t * dx)) ** 2 + (pt[1] - (ay + t * dy)) ** 2
        if d < best[0]:
            best = (d, i + t)
    return best[1]

stops, used = [], set()
per_line = {}   # key -> {rel: [(pos, stopId)]}
for f in feats:
    p = f['properties']
    if f['geometry']['type'] != 'Point' or p.get('highway') != 'bus_stop' or p.get('public_transport') != 'platform':
        continue
    sid = str(p.get('ref') or f['id'].split('/')[1])
    if sid in used:
        sid = f"{sid}-{f['id'].split('/')[1]}"
    used.add(sid)
    lon, lat = f['geometry']['coordinates']
    lines = set()
    for r in p.get('@relations', []):
        rid = r['rel']
        if rid not in rels:
            continue
        k = key(rels[rid]['ref'])
        lines.add(k)
        longest = max(rels[rid]['parts'], key=len)
        per_line.setdefault(k, {}).setdefault(rid, []).append((proj_pos([lon, lat], longest), sid))
    if not lines:
        continue
    stops.append({'id': sid, 'name': p['name'], 'lat': round(lat, 6), 'lon': round(lon, 6), 'wc': 1 if p.get('wheelchair') == 'yes' else 0, 'nucleo': 'cadiz', 'lines': sorted(lines)})

by_ref = {}
for rid, r in rels.items():
    by_ref.setdefault(r['ref'], []).append((rid, r))
lines_out, geom = [], {}
for ref in sorted(by_ref, key=lambda x: (len(x), x)):
    k = key(ref)
    group = sorted(by_ref[ref], key=lambda x: x[0])
    order, seen = [], set()
    for rid, _ in group:  # ida y luego vuelta: orden a lo largo de cada recorrido
        for _, sid in sorted(per_line.get(k, {}).get(rid, [])):
            if sid not in seen:
                seen.add(sid); order.append(sid)
    first = group[0][1]
    lines_out.append({'key': k, 'nucleo': 'cadiz', 'name': ref, 'longName': first['name'].replace(' > ', ' – '), 'color': first['colour'].upper(), 'geometry': [], 'stops': order,
                      'terminals': [first['from'].split(' (')[0], first['to'].split(' (')[0]]})
    geom[k] = [part for _, r in group for part in r['parts']]

used_stops = {s for l in lines_out for s in l['stops']}
stops = [s for s in stops if s['id'] in used_stops]
dump = lambda n, o: (out / n).write_text(json.dumps(o, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
dump('stops.json', stops); dump('lines.json', lines_out); dump('geometry.json', geom)
dump('departures.json', {'dates': {}, 'combos': [], 'services': []})
dump('meta.json', {'from': '', 'to': '', 'stops': len(stops), 'lines': len(lines_out), 'source': 'osm', 'noSchedule': True})
print(f'OK {len(stops)} paradas, {len(lines_out)} líneas, {sum(len(v) for v in geom.values())} tramos')
for l in lines_out: print(' ', l['name'], l['longName'], len(l['stops']), 'paradas')
