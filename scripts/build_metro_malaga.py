#!/usr/bin/env python3
"""Convierte el GTFS de Metro de Málaga (https://metromalaga.es/GTFS/GTFS_METRO_MALAGA.zip) a JSON estático.
Uso: python3 -I scripts/build_metro_malaga.py <gtfs_dir> data/metro

Este GTFS no trae calendar.txt: cada fecha se declara en calendar_dates.txt (exception_type=1) con su servicio.
Salida: stops.json, lines.json (con trazado), departures.json {dates, combos, services}, meta.json
"""
import json, sys
from collections import defaultdict
from pathlib import Path
import pandas as pd

AREA = 'malaga'

def rd(d, name):
    df = pd.read_csv(Path(d) / name, dtype=str, skipinitialspace=True, keep_default_na=False)
    df.columns = [c.strip() for c in df.columns]
    return df

def to_min(t):
    h, m, *_ = t.split(':')
    return int(h) * 60 + int(m)

def clean_dest(h):
    return h.replace(' - L1', '').replace(' - L2', '').strip()

def main(src, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    stops, routes, trips = rd(src, 'stops.txt'), rd(src, 'routes.txt'), rd(src, 'trips.txt')
    st, cdt, feed = rd(src, 'stop_times.txt'), rd(src, 'calendar_dates.txt'), rd(src, 'feed_info.txt')

    # Andenes (location_type 0 con parent_station) -> estación padre
    parent = {r.stop_id: (r.parent_station or r.stop_id) for r in stops.itertuples() if r.location_type in ('0', '1')}
    station_rows = {r.stop_id: r for r in stops.itertuples() if r.location_type != '2' and not r.parent_station}

    route_key = {r.route_id: f'metro-{AREA}-{r.route_short_name}' for r in routes.itertuples()}
    trip_route = dict(zip(trips.trip_id, trips.route_id))
    trip_svc = dict(zip(trips.trip_id, trips.service_id))
    trip_dest = {r.trip_id: clean_dest(r.trip_headsign) for r in trips.itertuples()}

    st['seq'] = st.stop_sequence.astype(int)
    st = st.sort_values(['trip_id', 'seq'])
    st['dep'] = st.departure_time.where(st.departure_time != '', st.arrival_time).map(to_min)
    st['stop'] = st.stop_id.map(parent)
    last_seq = st.groupby('trip_id').seq.transform('max')
    dep_rows = st[st.seq != last_seq]  # la última parada del viaje no tiene salida

    combos, combo_idx = [], {}
    services = {}  # service_id -> {stop: [[dep, combo]]}
    for r in dep_rows.itertuples():
        key = (route_key[trip_route[r.trip_id]], trip_dest[r.trip_id])
        ci = combo_idx.setdefault(key, len(combo_idx))
        if ci == len(combos):
            combos.append(list(key))
        services.setdefault(trip_svc[r.trip_id], defaultdict(list))[r.stop].append([r.dep, ci])
    svc_list = list(services)
    svc_out = [{s: sorted(v) for s, v in services[k].items()} for k in svc_list]
    fmt = lambda n: f'{n[:4]}-{n[4:6]}-{n[6:]}'
    dates = {fmt(r.date): svc_list.index(r.service_id) for r in cdt.itertuples() if r.exception_type == '1' and r.service_id in services}
    (out / 'departures.json').write_text(json.dumps({'dates': dates, 'combos': combos, 'services': svc_out}, ensure_ascii=False, separators=(',', ':')))

    # Líneas por estación y orden de paradas (viaje con más paradas por línea)
    stop_lines = defaultdict(set); order = {}
    for tid, g in st.groupby('trip_id'):
        k = route_key[trip_route[tid]]
        seq = [parent[s] for s in g.stop_id]
        for s in seq: stop_lines[s].add(k)
        if len(seq) > len(order.get(k, [])): order[k] = seq
    stops_out = []
    for sid, r in station_rows.items():
        if sid in stop_lines:
            stops_out.append({'id': sid, 'name': r.stop_name, 'lat': round(float(r.stop_lat), 6), 'lon': round(float(r.stop_lon), 6),
                              'wc': 0, 'nucleo': AREA, 'lines': sorted(stop_lines[sid])})
    name = {s['id']: s['name'] for s in stops_out}

    sh = rd(src, 'shapes.txt')
    sh['seq'] = sh.shape_pt_sequence.astype(int)
    lines_out = []
    for r in routes.itertuples():
        k = route_key[r.route_id]
        sid = trips[trips.route_id == r.route_id].shape_id.value_counts().index[0]
        g = sh[sh.shape_id == sid].sort_values('seq')
        geom = [[[round(float(x), 6), round(float(y), 6)] for x, y in zip(g.shape_pt_lon, g.shape_pt_lat)]]
        seq = order[k]
        lines_out.append({'key': k, 'nucleo': AREA, 'name': r.route_short_name, 'longName': r.route_long_name, 'color': '#' + r.route_color.upper(),
                          'geometry': geom, 'stops': seq, 'terminals': [name[seq[0]], name[seq[-1]]]})
    (out / 'stops.json').write_text(json.dumps(stops_out, ensure_ascii=False, separators=(',', ':')))
    (out / 'lines.json').write_text(json.dumps(lines_out, ensure_ascii=False, separators=(',', ':')))
    f = feed.iloc[0]
    meta = {'from': fmt(f.feed_start_date), 'to': fmt(f.feed_end_date), 'stops': len(stops_out), 'lines': len(lines_out)}
    (out / 'meta.json').write_text(json.dumps(meta))
    print('OK', meta, 'fechas con servicio:', len(dates))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
