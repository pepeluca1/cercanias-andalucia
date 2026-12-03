#!/usr/bin/env python3
"""Convierte el GTFS unificado de la Red de Consorcios de Transporte de Andalucía (api.ctan.es)
a JSON estático para la web. Uso: python3 -I scripts/build_consorcios.py <gtfs_dir> data/consorcios

Salida:
  stops.json            todas las paradas [{id,name,lat,lon,area,lines:[key]}]
  lines.json            metadatos de líneas [{key,area,label,name,color,terminals}]
  areas/<area>.json     {trips,dests,services,deps} para calcular salidas (patrón semanal + fechas extra)
  geometry/<area>.json  {lineKey: [[[lon,lat],...], ...]} trazados simplificados
  meta.json             rango de fechas del horario
"""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
import pandas as pd

AREAS = {  # prefijo de id -> (slug, nombre)
    '1': ('sevilla', 'Sevilla'), '2': ('cadiz', 'Bahía de Cádiz'), '3': ('granada', 'Granada'),
    '4': ('malaga', 'Málaga'), '5': ('gibraltar', 'Campo de Gibraltar'), '6': ('almeria', 'Almería'),
    '7': ('jaen', 'Jaén'), '8': ('cordoba', 'Córdoba'), '9': ('huelva', 'Costa de Huelva'),
}

def rd(d, name, **kw):
    df = pd.read_csv(d / name, dtype=str, skipinitialspace=True, keep_default_na=False, **kw)
    df.columns = [c.strip() for c in df.columns]
    for c in df.columns:
        df[c] = df[c].str.strip()
    return df

def to_min(t):
    h, m, *_ = t.split(':')
    return int(h) * 60 + int(m)

def simplify(pts, tol):
    """Douglas-Peucker iterativo sobre [(lon,lat)]."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        n = dx * dx + dy * dy
        best, idx = 0.0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            if n == 0:
                d = ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
            else:
                t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / n))
                d = ((x - (x1 + t * dx)) ** 2 + (y - (y1 + t * dy)) ** 2) ** 0.5
            if d > best:
                best, idx = d, i
        if best > tol and idx > 0:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]

def main(src, out):
    src, out = Path(src), Path(out)
    (out / 'areas').mkdir(parents=True, exist_ok=True)
    (out / 'geometry').mkdir(parents=True, exist_ok=True)

    routes = rd(src, 'routes.txt')
    trips = rd(src, 'trips.txt')
    stops = rd(src, 'stops.txt')
    cal = rd(src, 'calendar.txt')
    cdt = rd(src, 'calendar_dates.txt')
    st = rd(src, 'stop_times.txt')

    stop_name = dict(zip(stops.stop_id, stops.stop_name))
    stops = stops[(stops.stop_lat != '') & (stops.stop_lon != '')]  # hay paradas sin coordenadas
    stop_xy = {r.stop_id: (float(r.stop_lat), float(r.stop_lon)) for r in stops.itertuples()}

    # --- líneas: route_id es una variante; se agrupa por (área, código de línea)
    routes['pre'] = routes.route_id.str.split('_').str[0]
    code_re = re.compile(r'^([A-Za-z]{1,3}-?\d+[A-Za-z]?)\s+(.*)$')
    route_line, line_meta = {}, {}
    ntrips = trips.route_id.value_counts().to_dict()
    for r in routes.itertuples():
        slug = AREAS[r.pre][0]
        label, name = r.route_short_name, r.route_long_name
        if slug == 'sevilla':  # Sevilla pone el código al principio del nombre largo
            m = code_re.match(r.route_long_name)
            if m:
                label, name = m.group(1), m.group(2)
        key = f'bus-{slug}-{label}'
        route_line[r.route_id] = key
        meta = line_meta.setdefault(key, {'key': key, 'area': slug, 'label': label, 'name': name, '_n': -1, 'color': '#' + (r.route_color or 'FF0000').upper()})
        if ntrips.get(r.route_id, 0) > meta['_n']:
            meta.update(name=name, color='#' + (r.route_color or 'FF0000').upper(), _n=ntrips.get(r.route_id, 0))

    # --- servicios
    adds = defaultdict(list)
    for r in cdt.itertuples():
        if r.exception_type == '1':
            adds[r.service_id].append(int(r.date))
    svc = {}
    for r in cal.itertuples():
        mask = sum(int(getattr(r, d)) << i for i, d in enumerate(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']))
        svc[r.service_id] = [mask, int(r.start_date), int(r.end_date), sorted(adds.get(r.service_id, []))]

    # --- stop_times -> salidas por parada
    st['seq'] = st.stop_sequence.astype(int)
    st = st.sort_values(['trip_id', 'seq'])
    st['dep'] = st.departure_time.where(st.departure_time != '', st.arrival_time).map(to_min)
    last_stop = st.groupby('trip_id').stop_id.last().to_dict()
    first_stops = st.groupby('trip_id').stop_id.first().to_dict()
    trip_stops = st.groupby('trip_id').stop_id.apply(list).to_dict()
    tinfo = trips.set_index('trip_id')

    per_area = defaultdict(lambda: {'trips': [], 'dests': [], 'services': [], 'deps': defaultdict(list)})
    line_stops = defaultdict(Counter)   # línea -> paradas (frecuencia)
    line_terms = defaultdict(Counter)
    stop_lines = defaultdict(set)
    idx = {}
    for trip_id, row in tinfo.iterrows():
        if trip_id not in last_stop or row.service_id not in svc:
            continue
        slug = AREAS[trip_id.split('_')[0]][0]
        a = per_area[slug]
        lkey = route_line[row.route_id]
        dest = stop_name.get(last_stop[trip_id], '')
        a.setdefault('_di', {}); a.setdefault('_si', {}); a.setdefault('_li', {})
        di = a['_di'].setdefault(dest, len(a['_di']))
        si = a['_si'].setdefault(row.service_id, len(a['_si']))
        li = a['_li'].setdefault(lkey, len(a['_li']))
        idx[trip_id] = (slug, len(a['trips']))
        a['trips'].append([li, si, di])
        line_terms[lkey][(stop_name.get(first_stops[trip_id], ''), dest)] += 1
        for s in trip_stops[trip_id]:
            line_stops[lkey][s] += 1
            stop_lines[s].add(lkey)

    for r in st.itertuples():
        if r.trip_id not in idx or r.stop_id == last_stop[r.trip_id] or r.pickup_type == '1':
            continue
        slug, ti = idx[r.trip_id]
        per_area[slug]['deps'][r.stop_id].append([r.dep, ti])

    meta_ends = Counter(v[2] for v in svc.values() if v[2] < 20300101)
    starts = Counter(v[1] for v in svc.values())
    for slug, a in per_area.items():
        dests = [d for d, _ in sorted(a['_di'].items(), key=lambda x: x[1])]
        services = [None] * len(a['_si'])
        for k, i in a['_si'].items():
            services[i] = svc[k]
        lines = [k for k, _ in sorted(a['_li'].items(), key=lambda x: x[1])]
        deps = {s: sorted(v) for s, v in a['deps'].items()}
        (out / 'areas' / f'{slug}.json').write_text(json.dumps({'lines': lines, 'dests': dests, 'services': services, 'trips': a['trips'], 'deps': deps}, ensure_ascii=False, separators=(',', ':')))

    # --- paradas
    stops_out = []
    for r in stops.itertuples():
        if r.stop_id not in stop_lines:
            continue
        lat, lon = stop_xy[r.stop_id]
        stops_out.append({'id': r.stop_id, 'name': r.stop_name, 'lat': round(lat, 6), 'lon': round(lon, 6),
                          'area': AREAS[r.stop_id.split('_')[0]][0], 'lines': sorted(stop_lines[r.stop_id])})
    (out / 'stops.json').write_text(json.dumps(stops_out, ensure_ascii=False, separators=(',', ':')))

    # --- líneas y trazados
    shapes = pd.read_csv(src / 'shapes.txt', dtype={'shape_id': str})
    shapes.columns = [c.strip() for c in shapes.columns]
    shp = {k: g.sort_values('shape_pt_sequence') for k, g in shapes.groupby('shape_id')}
    tr = trips.copy()
    tr['line'] = tr.route_id.map(route_line)
    lines_out, geom = [], defaultdict(dict)
    for key, meta in sorted(line_meta.items()):
        if key not in line_stops:
            continue
        t, f = max(line_terms[key].items(), key=lambda x: x[1])[0]
        lines_out.append({'key': key, 'area': meta['area'], 'label': meta['label'], 'name': meta['name'], 'color': meta['color'], 'terminals': [t, f]})
        cnt = tr[tr.line == key].groupby(['direction_id', 'shape_id']).size().reset_index(name='n').sort_values('n', ascending=False)
        chosen = cnt.drop_duplicates('direction_id').shape_id.tolist()
        paths = []
        for sid in chosen:
            if sid in shp:
                g = shp[sid]
                pts = list(zip(g.shape_pt_lon.round(5), g.shape_pt_lat.round(5)))
                paths.append([[float(x), float(y)] for x, y in simplify(pts, 0.00008)])
        if paths:
            geom[meta['area']][key] = paths
    (out / 'lines.json').write_text(json.dumps(lines_out, ensure_ascii=False, separators=(',', ':')))
    for slug, g in geom.items():
        (out / 'geometry' / f'{slug}.json').write_text(json.dumps(g, separators=(',', ':')))

    to = meta_ends.most_common(1)[0][0]
    frm = starts.most_common(1)[0][0]  # el inicio más habitual (algunos servicios antiguos empiezan en 2017)
    fmt = lambda n: f'{str(n)[:4]}-{str(n)[4:6]}-{str(n)[6:]}'
    (out / 'meta.json').write_text(json.dumps({'from': fmt(frm), 'to': fmt(to), 'stops': len(stops_out), 'lines': len(lines_out),
                                               'areas': [{'id': v[0], 'name': v[1]} for v in AREAS.values()]}, ensure_ascii=False))
    print(f'OK {len(stops_out)} paradas, {len(lines_out)} líneas, {fmt(frm)} -> {fmt(to)}')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
