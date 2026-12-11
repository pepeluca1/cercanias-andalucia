#!/usr/bin/env python3
"""Conversor genérico de GTFS (metro, tranvía o autobús urbano de una sola área) a JSON estático.
Uso: python3 -I scripts/build_gtfs_generic.py <gtfs_dir> <out_dir> --area sevilla --prefix emt|metro [--color 1c5bae]

- Admite .txt o .csv, BOM, con calendar.txt y/o calendar_dates.txt (cualquier combinación).
- Si no hay shapes.txt, el trazado se dibuja uniendo las paradas del viaje más largo de cada línea.
Salida: stops.json, lines.json, geometry.json {línea: [[lon,lat]…][]}, departures.json {dates, combos, services}, routes.json {route_id: línea}, meta.json
Las salidas se codifican como minutos*1024 + índice de combo [línea, destino] (igual que la EMT de Málaga).
"""
import argparse, colorsys, json
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
import pandas as pd

MUL = 1024
DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

def rd(d, name, optional=False):
    stem = name.rsplit('.', 1)[0]
    for ext in ('txt', 'csv'):
        f = Path(d) / f'{stem}.{ext}'
        if f.exists():
            df = pd.read_csv(f, dtype=str, skipinitialspace=True, keep_default_na=False, encoding='utf-8-sig')
            df.columns = [c.strip().lstrip('﻿') for c in df.columns]
            return df
    if optional:
        return None
    raise SystemExit(f'Falta {stem}.txt en el GTFS')

def to_min(t):
    h, m, *_ = t.strip().split(':')
    return int(h) * 60 + int(m)

def palette(i):
    r, g, b = colorsys.hls_to_rgb((i * 0.618034) % 1, 0.42, 0.62)
    return '#%02X%02X%02X' % (round(r * 255), round(g * 255), round(b * 255))

def parse(d):
    return date(int(d[:4]), int(d[4:6]), int(d[6:8]))

def main(src, out, area, prefix, default_color):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    stops, routes, trips, st = rd(src, 'stops'), rd(src, 'routes'), rd(src, 'trips'), rd(src, 'stop_times')
    freq = rd(src, 'frequencies', True)
    cal, cdt, sh = rd(src, 'calendar', True), rd(src, 'calendar_dates', True), rd(src, 'shapes', True)
    if cal is None and cdt is None:
        raise SystemExit('El GTFS no trae calendar ni calendar_dates')

    routes['short'] = [(s or l).strip() for s, l in zip(routes.route_short_name, routes.route_long_name)]
    route_key = {r.route_id: f'{prefix}-{area}-{r.short}' for r in routes.itertuples()}
    trip_route = dict(zip(trips.trip_id, trips.route_id))
    trip_svc = dict(zip(trips.trip_id, trips.service_id))
    head = trips.trip_headsign.str.strip() if 'trip_headsign' in trips else pd.Series([''] * len(trips))
    trip_dest = dict(zip(trips.trip_id, head))

    st = st[st.trip_id.isin(trip_route)].copy()
    st['seq'] = st.stop_sequence.astype(int)
    st = st.sort_values(['trip_id', 'seq'])
    t = st.departure_time.where(st.departure_time.str.strip() != '', st.arrival_time).str.strip()
    # Paradas sin hora (solo hay horas en los puntos de control): se interpolan entre las paradas con hora del viaje.
    st['dep'] = t.map(lambda x: to_min(x) if x else float('nan')).astype(float)
    st['dep'] = st.groupby('trip_id').dep.transform(lambda x: x.interpolate(limit_area='inside').round())
    st = st[st.dep.notna()].copy()
    st['dep'] = st.dep.astype(int)
    last_seq = st.groupby('trip_id').seq.transform('max')
    dep_rows = st[st.seq != last_seq]

    # frequencies.txt: un viaje se repite cada `headway_secs` dentro de cada franja (desplazando todas sus horas)
    first = st.groupby('trip_id').dep.min()
    offsets = {}
    if freq is not None:
        for f in freq.itertuples():
            if f.trip_id not in first.index:
                continue
            a, b, h = to_min(f.start_time), to_min(f.end_time), max(1, round(int(f.headway_secs) / 60))
            offsets.setdefault(f.trip_id, []).extend(range(a - int(first[f.trip_id]), b - int(first[f.trip_id]) + 1, h))
    combos, combo_idx, per_service = [], {}, {}
    for tid, sid, dep0 in zip(dep_rows.trip_id, dep_rows.stop_id, dep_rows.dep):
        for off in offsets.get(tid, [0]):
            dep = dep0 + off
            key = (route_key[trip_route[tid]], trip_dest[tid] or '')
            ci = combo_idx.get(key)
            if ci is None:
                ci = combo_idx[key] = len(combos); combos.append(list(key))
            assert ci < MUL, 'demasiadas combinaciones línea/destino'
            per_service.setdefault(trip_svc[tid], defaultdict(list))[sid].append(dep * MUL + ci)

    # Servicios activos por fecha (calendar + excepciones)
    active = defaultdict(set)
    if cal is not None:
        for r in cal.itertuples():
            a, b = parse(r.start_date), parse(r.end_date)
            wd = [getattr(r, n) == '1' for n in DAYS]
            d = a
            while d <= b:
                if wd[d.weekday()]:
                    active[d].add(r.service_id)
                d += timedelta(days=1)
    if cdt is not None:
        for r in cdt.itertuples():
            d = parse(r.date)
            if r.exception_type == '1':
                active[d].add(r.service_id)
            elif r.exception_type == '2':
                active[d].discard(r.service_id)

    merged, svc_out, body_idx, dates = {}, [], {}, {}
    for d in sorted(active):
        ids = frozenset(s for s in active[d] if s in per_service)
        if not ids:
            continue
        if ids not in merged:
            body = defaultdict(list)
            for s in ids:
                for stop, v in per_service[s].items():
                    body[stop].extend(v)
            body = {k: sorted(v) for k, v in body.items()}
            h = json.dumps(body, separators=(',', ':'), sort_keys=True)
            if h not in body_idx:
                body_idx[h] = len(svc_out); svc_out.append(body)
            merged[ids] = body_idx[h]
        dates[d.isoformat()] = merged[ids]
    if not dates:
        raise SystemExit('Ninguna fecha con servicio')
    (out / 'departures.json').write_text(json.dumps({'dates': dates, 'combos': combos, 'services': svc_out}, ensure_ascii=False, separators=(',', ':')))

    # Líneas por parada y orden de paradas (viaje más largo por línea y sentido)
    stop_lines = defaultdict(set); order = {}
    for tid, g in st.groupby('trip_id'):
        k = route_key[trip_route[tid]]
        seq = list(g.stop_id)
        for s in seq:
            stop_lines[s].add(k)
        if len(seq) > len(order.get(k, [])):
            order[k] = seq
    wc = (lambda r: int(r.wheelchair_boarding) if getattr(r, 'wheelchair_boarding', '') in ('1', '2') else 0)
    stops_out = []
    for r in stops.itertuples():
        if r.stop_id in stop_lines and r.stop_lat and r.stop_lon:
            stops_out.append({'id': r.stop_id, 'name': r.stop_name.strip(), 'lat': round(float(r.stop_lat), 6), 'lon': round(float(r.stop_lon), 6),
                              'wc': wc(r), 'nucleo': area, 'lines': sorted(stop_lines[r.stop_id])})
    name = {s['id']: s['name'] for s in stops_out}
    coord = {s['id']: [s['lon'], s['lat']] for s in stops_out}

    shapes = {}
    if sh is not None and len(sh):
        sh['seq'] = sh.shape_pt_sequence.astype(int)
        shapes = {sid: [[round(float(x), 5), round(float(y), 5)] for x, y in zip(g.shape_pt_lon, g.shape_pt_lat)] for sid, g in sh.sort_values('seq').groupby('shape_id')}
    has_shape = 'shape_id' in trips

    lines_out, geom = [], {}
    for i, r in enumerate(routes.itertuples()):
        k = route_key[r.route_id]
        seq = order.get(k, [])
        if not seq:
            continue
        tr = trips[trips.route_id == r.route_id]
        g = []
        if shapes and has_shape:
            col = 'direction_id' if 'direction_id' in tr else None
            ids = tr.groupby(col).shape_id.agg(lambda x: x.value_counts().index[0]) if col else [tr.shape_id.value_counts().index[0]]
            g = [shapes[s] for s in ids if s in shapes]
        if not g:
            g = [[coord[s] for s in seq if s in coord]]
        geom[k] = g
        color = ('#' + r.route_color.strip().lstrip('#').upper()) if getattr(r, 'route_color', '').strip() else (default_color or palette(i))
        lines_out.append({'key': k, 'nucleo': area, 'name': r.short, 'longName': r.route_long_name.strip(), 'color': color,
                          'geometry': g if prefix == 'metro' else [], 'stops': seq, 'terminals': [name.get(seq[0], ''), name.get(seq[-1], '')]})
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
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--area', required=True); ap.add_argument('--prefix', required=True, choices=['emt', 'metro'])
    ap.add_argument('--color', default='')
    a = ap.parse_args()
    main(a.src, a.out, a.area, a.prefix, ('#' + a.color.lstrip('#').upper()) if a.color else '')
