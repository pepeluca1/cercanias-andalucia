#!/usr/bin/env python3
"""Convierte el GTFS de la EMT de Málaga (datosabiertos.malaga.eu/recursos/transporte/EMT/lineasYHorarios/google_transit.zip) a JSON estático.
Uso: python3 -I scripts/build_emt_malaga.py <gtfs_dir> data/emt

El feed trae ficheros .csv (no .txt). Sin calendar.csv útil: cada fecha se declara en calendar_dates (exception_type=1).
Salida: stops.json, lines.json, geometry.json {línea: [[lon,lat]…][]}, departures.json {dates, combos, services}, meta.json
Las salidas se codifican como minutos*1024 + índice de combo [línea, destino].
"""
import json, sys
from collections import defaultdict
from pathlib import Path
import pandas as pd

AREA = 'malaga'
MUL = 1024

def rd(d, name):
    # El feed del Ayuntamiento trae .csv, pero el mismo GTFS publicado en el NAP llega con .txt: se admiten ambos.
    f = Path(d) / name
    if not f.exists():
        alt = f.with_suffix('.txt' if f.suffix == '.csv' else '.csv')
        if alt.exists():
            f = alt
    df = pd.read_csv(f, dtype=str, skipinitialspace=True, keep_default_na=False)
    df.columns = [c.strip() for c in df.columns]
    return df

def to_min(t):
    h, m, *_ = t.split(':')
    return int(h) * 60 + int(m)

def main(src, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    stops, routes, trips = rd(src, 'stops.csv'), rd(src, 'routes.csv'), rd(src, 'trips.csv')
    st, cdt, sh = rd(src, 'stop_times.csv'), rd(src, 'calendar_dates.csv'), rd(src, 'shapes.csv')

    route_key = {r.route_id: f'emt-{AREA}-{r.route_short_name}' for r in routes.itertuples()}
    trip_route = dict(zip(trips.trip_id, trips.route_id))
    trip_svc = dict(zip(trips.trip_id, trips.service_id))
    trip_dest = dict(zip(trips.trip_id, trips.trip_headsign.str.strip()))

    st['seq'] = st.stop_sequence.astype(int)
    st = st.sort_values(['trip_id', 'seq'])
    st['dep'] = st.departure_time.where(st.departure_time != '', st.arrival_time).map(to_min)
    last_seq = st.groupby('trip_id').seq.transform('max')
    dep_rows = st[st.seq != last_seq]

    combos, combo_idx = [], {}
    services = {}
    for tid, sid, dep, svc in zip(dep_rows.trip_id, dep_rows.stop_id, dep_rows.dep, dep_rows.trip_id.map(trip_svc)):
        key = (route_key[trip_route[tid]], trip_dest[tid])
        ci = combo_idx.get(key)
        if ci is None:
            ci = combo_idx[key] = len(combos); combos.append(list(key))
        assert ci < MUL
        services.setdefault(svc, defaultdict(list))[sid].append(dep * MUL + ci)
    # servicios con contenido idéntico comparten índice
    uniq, svc_index, svc_out = {}, {}, []
    for k, v in services.items():
        body = {s: sorted(x) for s, x in v.items()}
        h = json.dumps(body, separators=(',', ':'), sort_keys=True)
        if h not in uniq:
            uniq[h] = len(svc_out); svc_out.append(body)
        svc_index[k] = uniq[h]
    fmt = lambda n: f'{n[:4]}-{n[4:6]}-{n[6:]}'
    dates = {fmt(r.date): svc_index[r.service_id] for r in cdt.itertuples() if r.exception_type == '1' and r.service_id in svc_index}
    (out / 'departures.json').write_text(json.dumps({'dates': dates, 'combos': combos, 'services': svc_out}, ensure_ascii=False, separators=(',', ':')))

    # Líneas por parada y orden de paradas (viaje más largo por línea)
    stop_lines = defaultdict(set); order = {}
    for tid, g in st.groupby('trip_id'):
        k = route_key[trip_route[tid]]
        seq = list(g.stop_id)
        stop_lines[seq[0]].add(k)
        for s in seq: stop_lines[s].add(k)
        if len(seq) > len(order.get(k, [])): order[k] = seq
    stops_out = []
    for r in stops.itertuples():
        if r.stop_id in stop_lines and r.stop_lat and r.stop_lon:
            stops_out.append({'id': r.stop_id, 'name': r.stop_name.strip(), 'lat': round(float(r.stop_lat), 6), 'lon': round(float(r.stop_lon), 6),
                              'wc': 0, 'nucleo': AREA, 'lines': sorted(stop_lines[r.stop_id])})
    name = {s['id']: s['name'] for s in stops_out}

    sh['seq'] = sh.shape_pt_sequence.astype(int)
    shapes = {sid: [[round(float(x), 5), round(float(y), 5)] for x, y in zip(g.shape_pt_lon, g.shape_pt_lat)] for sid, g in sh.sort_values('seq').groupby('shape_id')}
    lines_out, geom = [], {}
    for r in routes.itertuples():
        k = route_key[r.route_id]
        tr = trips[trips.route_id == r.route_id]
        # forma más usada por sentido
        geom[k] = [shapes[s] for s in tr.groupby('direction_id').shape_id.agg(lambda x: x.value_counts().index[0]) if s in shapes]
        seq = order.get(k, [])
        if not seq: continue
        lines_out.append({'key': k, 'nucleo': AREA, 'name': r.route_short_name, 'longName': r.route_long_name, 'color': '#' + (r.route_color or '555555').upper(),
                          'geometry': [], 'stops': seq, 'terminals': [name.get(seq[0], ''), name.get(seq[-1], '')]})
    (out / 'stops.json').write_text(json.dumps(stops_out, ensure_ascii=False, separators=(',', ':')))
    (out / 'lines.json').write_text(json.dumps(lines_out, ensure_ascii=False, separators=(',', ':')))
    (out / 'geometry.json').write_text(json.dumps(geom, separators=(',', ':')))
    ds = sorted(dates)
    meta = {'from': ds[0], 'to': ds[-1], 'stops': len(stops_out), 'lines': len(lines_out)}
    # route_id del GTFS → clave de línea, para casar el tiempo real (GTFS-RT) con las líneas
    live = {l['key'] for l in lines_out}
    (out / 'routes.json').write_text(json.dumps({rid: k for rid, k in route_key.items() if k in live}, separators=(',', ':')))
    (out / 'meta.json').write_text(json.dumps(meta))
    print('OK', meta, 'servicios únicos:', len(svc_out), 'fechas:', len(dates))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
