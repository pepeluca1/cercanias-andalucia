#!/usr/bin/env python3
"""Convierte un GTFS en la red compacta que usa el planificador de rutas «Cómo llegar» (RAPTOR, dentro de Next).
Uso: python3 -I scripts/build_routing.py <gtfs_dir> <out_dir> --feed <clave> --kind renfe|consorcios|generic --source renfe|metro|emt|consorcio [--area sevilla]

Escribe <out_dir>/<feed>[-<área>].json con:
  stops     [[id, nombre, lat, lon]]
  routes    [[corto, largo, color]]
  patterns  [{r: ruta, s: [paradas], h: destino, tm: [[minutos desde la 1ª parada…]], tr: [[inicio (min), servicio, perfil]…]}]
  services  [[máscara lun=bit0…dom=bit6, inicio AAAAMMDD, fin AAAAMMDD, [fechas añadidas], [fechas quitadas]]]
Cada patrón puede llevar `g`: trazado simplificado [[lon,lat]…] del shape del GTFS. Un patrón es una secuencia de paradas de una ruta; cada viaje es (hora de inicio, servicio, perfil de tiempos). Los viajes con
frequencies.txt se expanden. Las horas pueden pasar de 24:00 (viaje que cruza la medianoche).
"""
import argparse, json, re, sys
from collections import defaultdict
from pathlib import Path
import pandas as pd

AREAS = {'1': 'sevilla', '2': 'cadiz', '3': 'granada', '4': 'malaga', '5': 'gibraltar', '6': 'almeria', '7': 'jaen', '8': 'cordoba', '9': 'huelva'}
RENFE = {'30': 'sevilla', '31': 'cadiz', '32': 'malaga'}
DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']


def rd(d, stem, optional=False, **kw):
    for ext in ('txt', 'csv'):
        f = d / f'{stem}.{ext}'
        if f.exists():
            df = pd.read_csv(f, dtype=str, skipinitialspace=True, keep_default_na=False, encoding='utf-8-sig', **kw)
            df.columns = [c.strip().lstrip('﻿') for c in df.columns]
            for c in df.columns:
                df[c] = df[c].str.strip()
            return df
    if optional:
        return None
    raise SystemExit(f'Falta {stem}.txt en el GTFS')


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


def load_shapes(src, wanted):
    """{shape_id: [[lon,lat]…]} solo de los trazados usados, simplificados (~5 m)."""
    f = next((q for q in (src / 'shapes.txt', src / 'shapes.csv') if q.exists()), None)
    if f is None or not wanted:
        return {}
    raw = defaultdict(list)
    for ch in pd.read_csv(f, dtype=str, skipinitialspace=True, keep_default_na=False, chunksize=400000, encoding='utf-8-sig'):
        ch.columns = [c.strip().lstrip('\ufeff') for c in ch.columns]
        ch['shape_id'] = ch.shape_id.str.strip()
        ch = ch[ch.shape_id.isin(wanted)]
        for r in ch.itertuples():
            raw[r.shape_id].append((int(r.shape_pt_sequence), float(r.shape_pt_lon), float(r.shape_pt_lat)))
    out = {}
    for sid, pts in raw.items():
        pts.sort()
        line = simplify([(x, y) for _, x, y in pts], 0.00005)
        out[sid] = [[round(x, 5), round(y, 5)] for x, y in line]
    return out


def secs(t):
    h, m, *s = t.split(':')
    return int(h) * 3600 + int(m) * 60 + (int(s[0]) if s else 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--feed', required=True); ap.add_argument('--kind', default='generic')
    ap.add_argument('--source', default='bus'); ap.add_argument('--area', default='')
    a = ap.parse_args()
    src, out = Path(a.src), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    routes = rd(src, 'routes')
    trips = rd(src, 'trips')
    stops = rd(src, 'stops')
    cal = rd(src, 'calendar', optional=True)
    cdt = rd(src, 'calendar_dates', optional=True)
    freq = rd(src, 'frequencies', optional=True)

    # --- área de cada ruta
    if a.kind == 'renfe':
        routes['area'] = routes.route_id.str[:2].map(RENFE)
    elif a.kind == 'consorcios':
        routes['area'] = routes.route_id.str.split('_').str[0].map(AREAS)
    else:
        routes['area'] = a.area
    routes = routes[routes.area.notna() & (routes.area != '')]
    trips = trips[trips.route_id.isin(routes.route_id)]
    ids = set(trips.trip_id)

    # --- stop_times (por trozos: el de Renfe pesa cientos de MB)
    f = next(p for p in (src / 'stop_times.txt', src / 'stop_times.csv') if p.exists())
    parts = []
    for ch in pd.read_csv(f, dtype=str, skipinitialspace=True, keep_default_na=False, chunksize=400000, encoding='utf-8-sig'):
        ch.columns = [c.strip().lstrip('﻿') for c in ch.columns]
        ch = ch[ch.trip_id.str.strip().isin(ids)]
        parts.append(ch[['trip_id', 'stop_id', 'stop_sequence', 'arrival_time', 'departure_time']])
    st = pd.concat(parts)
    for c in st.columns:
        st[c] = st[c].str.strip()
    st['seq'] = st.stop_sequence.astype(int)
    st = st.sort_values(['trip_id', 'seq'])
    tt = st.departure_time.where(st.departure_time != '', st.arrival_time)
    st['t'] = tt.map(lambda x: secs(x) if x else -1)

    # --- servicios
    adds, rems = defaultdict(list), defaultdict(list)
    if cdt is not None:
        for r in cdt.itertuples():
            (adds if r.exception_type == '1' else rems)[r.service_id].append(int(r.date))
    svc_ids = sorted(set(trips.service_id))
    svc_idx, services = {}, []
    calmap = {r.service_id: r for r in cal.itertuples()} if cal is not None else {}
    for sid in svc_ids:
        r = calmap.get(sid)
        if r is not None:
            mask = sum(int(getattr(r, d)) << i for i, d in enumerate(DAYS))
            rec = [mask, int(r.start_date), int(r.end_date), sorted(set(adds.get(sid, []))), sorted(set(rems.get(sid, [])))]
        else:  # solo calendar_dates
            rec = [0, 0, 0, sorted(set(adds.get(sid, []))), sorted(set(rems.get(sid, [])))]
        svc_idx[sid] = len(services)
        services.append(rec)

    stop_xy = {r.stop_id: (float(r.stop_lat), float(r.stop_lon), r.stop_name) for r in stops.itertuples() if r.stop_lat and r.stop_lon}

    # --- frecuencias
    fr = defaultdict(list)
    if freq is not None:
        for r in freq.itertuples():
            fr[r.trip_id].append((secs(r.start_time), secs(r.end_time), int(r.headway_secs)))

    tinfo = trips.set_index('trip_id')
    rinfo = routes.set_index('route_id')
    # trip -> (paradas, tiempos en segundos)
    by_trip = {}
    for tid, g in st.groupby('trip_id', sort=False):
        by_trip[tid] = (g.stop_id.tolist(), g.t.tolist())

    result = defaultdict(lambda: {'stops': {}, 'routes': {}, 'patterns': {}, 'dates': [10**9, 0]})
    for tid, (sl, tl) in by_trip.items():
        if tid not in tinfo.index or len(sl) < 2 or any(s not in stop_xy for s in sl):
            continue
        row = tinfo.loc[tid]
        rt = rinfo.loc[row.route_id]
        # tiempos sin dato: interpolación lineal
        if tl[0] < 0:
            continue
        for i in range(len(tl)):
            if tl[i] < 0:
                j = next((k for k in range(i + 1, len(tl)) if tl[k] >= 0), None)
                if j is None:
                    tl[i] = tl[i - 1]
                else:
                    tl[i] = tl[i - 1] + (tl[j] - tl[i - 1]) * 1 // (j - i + 1)
        # monotonía
        for i in range(1, len(tl)):
            tl[i] = max(tl[i], tl[i - 1])
        area = rt.area
        R = result[area]
        ri = R['routes'].setdefault(row.route_id, len(R['routes']))
        for s in sl:
            if s not in R['stops']:
                R['stops'][s] = len(R['stops'])
        head = (row.get('trip_headsign', '') or '').strip() or stop_xy[sl[-1]][2]
        key = (ri, head, tuple(sl))
        P = R['patterns'].setdefault(key, {'tm': {}, 'tr': [], 'shape': row.get('shape_id', '') if hasattr(row, 'get') else ''})
        offs = tuple(round((x - tl[0]) / 60) for x in tl)
        ti = P['tm'].setdefault(offs, len(P['tm']))
        si = svc_idx[row.service_id]
        starts = []
        if tid in fr:
            for (b, e, h) in fr[tid]:
                t = b
                while t < e:
                    starts.append(t); t += h
        else:
            starts.append(tl[0])
        for t0 in starts:
            P['tr'].append([round(t0 / 60), si, ti])

    wanted = {P['shape'] for R in result.values() for P in R['patterns'].values() if P['shape']}
    shapes = load_shapes(src, wanted)
    out.mkdir(parents=True, exist_ok=True)
    for area, R in result.items():
        used = {i for key in R['patterns'] for i in key[2]}
        stops_out = [None] * len(R['stops'])
        for s, i in R['stops'].items():
            la, lo, nm = stop_xy[s]
            stops_out[i] = [s, nm, round(la, 6), round(lo, 6)]
        routes_out = [None] * len(R['routes'])
        for rid, i in R['routes'].items():
            rr = rinfo.loc[rid]
            routes_out[i] = [rr.get('route_short_name', ''), rr.get('route_long_name', ''), (rr.get('route_color', '') or '').upper()]
        patterns = []
        for (ri, head, sl), P in R['patterns'].items():
            tm = [None] * len(P['tm'])
            for offs, i in P['tm'].items():
                tm[i] = list(offs)
            P['tr'].sort()
            pat = {'r': ri, 'h': head, 's': [R['stops'][s] for s in sl], 'tm': tm, 'tr': P['tr']}
            if P['shape'] in shapes:
                pat['g'] = shapes[P['shape']]
            patterns.append(pat)
        name = f'{a.feed}-{area}' if a.kind in ('consorcios', 'renfe') else a.feed
        doc = {'feed': a.feed, 'area': area, 'source': a.source, 'stops': stops_out, 'routes': routes_out, 'patterns': patterns, 'services': services}
        p = out / f'{name}.json'
        p.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')))
        ntr = sum(len(x['tr']) for x in patterns)
        print(f'{p.name}: {len(stops_out)} paradas, {len(patterns)} patrones, {ntr} viajes, {p.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
