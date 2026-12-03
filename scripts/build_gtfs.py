#!/usr/bin/env python3
"""Convierte el GTFS de Cercanías (Renfe) en JSON estáticos para Andalucía.

Uso:  python3 scripts/build_gtfs.py RUTA_AL_GTFS_DESCOMPRIMIDO [salida=data]
Núcleos andaluces según el prefijo de route_id: 30 Sevilla, 31 Cádiz, 32 Málaga.
"""
import json, sys, os
import pandas as pd

SRC = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else "data"
NUCLEOS = {"30": "sevilla", "31": "cadiz", "32": "malaga"}


def rd(name, **kw):
    d = pd.read_csv(os.path.join(SRC, name), dtype=str, skipinitialspace=True, **kw)
    d.columns = [c.strip() for c in d.columns]
    for c in d.columns:
        d[c] = d[c].str.strip()
    return d


routes = rd("routes.txt")
routes["pre"] = routes.route_id.str[:2]
routes = routes[routes.pre.isin(NUCLEOS)].copy()
routes["nucleo"] = routes.pre.map(NUCLEOS)
routes["key"] = routes.nucleo + "-" + routes.route_short_name

trips = rd("trips.txt")
trips = trips[trips.route_id.isin(routes.route_id)].merge(
    routes[["route_id", "key", "nucleo", "route_short_name"]], on="route_id")
cal = rd("calendar.txt")[["service_id", "start_date"]]
trips = trips.merge(cal, on="service_id", how="inner")
trips["date"] = trips.start_date.str[:4] + "-" + trips.start_date.str[4:6] + "-" + trips.start_date.str[6:]

ids = set(trips.trip_id)
parts = []
for ch in pd.read_csv(os.path.join(SRC, "stop_times.txt"), dtype=str, skipinitialspace=True, chunksize=500000):
    ch.columns = [c.strip() for c in ch.columns]
    for c in ch.columns:
        ch[c] = ch[c].str.strip()
    parts.append(ch[ch.trip_id.isin(ids)])
st = pd.concat(parts)
st["seq"] = st.stop_sequence.astype(int)
st = st.sort_values(["trip_id", "seq"])


def mins(t):
    h, m, *_ = t.split(":")
    return int(h) * 60 + int(m)


st["dep"] = st.departure_time.map(mins)
stops = rd("stops.txt")
stops["lat"] = stops.stop_lat.astype(float)
stops["lon"] = stops.stop_lon.astype(float)
names = stops.set_index("stop_id").stop_name.to_dict()

last = st.groupby("trip_id").tail(1).set_index("trip_id").stop_id.to_dict()
st = st.merge(trips[["trip_id", "key", "nucleo", "date"]], on="trip_id")
st["is_last"] = st.apply(lambda r: last[r.trip_id] == r.stop_id, axis=1)

# --- paradas ---
sl = st.groupby("stop_id").agg(
    nucleo=("nucleo", lambda x: sorted(set(x))[0]),
    lines=("key", lambda x: sorted(set(x)))).reset_index()
sl = sl.merge(stops[["stop_id", "stop_name", "lat", "lon", "wheelchair_boarding"]], on="stop_id")
paradas = [
    {"id": r.stop_id, "name": r.stop_name, "lat": round(r.lat, 6), "lon": round(r.lon, 6),
     "wc": int(r.wheelchair_boarding or 0), "nucleo": r.nucleo, "lines": r.lines}
    for r in sl.itertuples()
]

# --- líneas (trazado + orden de paradas) ---
shapes = pd.read_csv(os.path.join(SRC, "shapes.txt"), dtype=str, skipinitialspace=True)
shapes.columns = [c.strip() for c in shapes.columns]
shapes["shape_id"] = shapes.shape_id.str.strip()
shapes = shapes[shapes.shape_id.str[:2].isin(NUCLEOS)]
shapes["seq"] = shapes.shape_pt_sequence.astype(int)
shp = {}
for sid, g in shapes.sort_values("seq").groupby("shape_id"):
    shp[sid] = [[round(float(a), 5), round(float(b), 5)] for a, b in zip(g.shape_pt_lon, g.shape_pt_lat)]

lineas = []
for key, g in routes.groupby("key"):
    pre, short = g.pre.iloc[0], g.route_short_name.iloc[0]
    geoms = [shp[s] for s in (f"{pre}_{short}", f"{pre}_{short}_INV") if s in shp]
    # recorrido de referencia: el viaje con más paradas
    tt = st[st.key == key]
    best = tt.groupby("trip_id").size().idxmax()
    order = tt[tt.trip_id == best].stop_id.tolist()
    color = g.route_color.iloc[0].strip().lstrip("#")
    lineas.append({
        "key": key, "nucleo": g.nucleo.iloc[0], "name": short,
        "color": "#" + color.upper(), "geometry": geoms, "stops": order,
        "terminals": [names[order[0]], names[order[-1]]],
    })

os.makedirs(os.path.join(OUT, "departures"), exist_ok=True)
json.dump(paradas, open(os.path.join(OUT, "stops.json"), "w"), ensure_ascii=False, separators=(",", ":"))
json.dump(lineas, open(os.path.join(OUT, "lines.json"), "w"), ensure_ascii=False, separators=(",", ":"))

# --- salidas: {fecha: {parada: [[min, lineKey, destino, tripId]]}} ---
for nuc in NUCLEOS.values():
    dep = {}
    d = st[(st.nucleo == nuc) & (~st.is_last)]
    for r in d.itertuples():
        dest = names[last[r.trip_id]]
        dep.setdefault(r.date, {}).setdefault(r.stop_id, []).append([r.dep, r.key, dest, r.trip_id])
    for date in dep:
        for sid in dep[date]:
            dep[date][sid].sort()
    json.dump(dep, open(os.path.join(OUT, "departures", f"{nuc}.json"), "w"), ensure_ascii=False, separators=(",", ":"))

dates = sorted(trips.date.unique())
json.dump({"from": dates[0], "to": dates[-1], "stops": len(paradas), "lines": len(lineas)},
          open(os.path.join(OUT, "meta.json"), "w"))
print("OK", len(paradas), "paradas,", len(lineas), "líneas,", dates[0], "→", dates[-1])
