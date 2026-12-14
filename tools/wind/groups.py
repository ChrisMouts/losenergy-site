"""Group Britain's metered wind farms for the site's wind map, and write group-level figures only.

Runs where the private record lives: the power-nowcast repository, after scripts/gb_fleet.py has
written the lines for 1 January to 30 November 2026. It writes groups.json, which holds groups of
farms and fleet totals, never a single farm.

The rule: every group holds at least three farms, and no farm is more than 60% of its group's
capacity, of its output over the days the map replays, or of its output from 1 January to
30 November. A group that breaks the rule is merged into the nearest group (capacity-weighted
centres; offshore joins offshore and onshore joins onshore unless the other kind is much nearer)
until every group keeps it.

    python3 groups.py --root ~/Desktop/power-nowcast --out groups.json
"""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import yaml

MIN_FARMS, MAX_SHARE = 3, 0.6
DAYS = ["2026-10-11", "2026-10-12", "2026-10-13", "2026-10-14"]   # UK days (BST), a calm Sunday into a storm
# REPD gives one point for the whole Dogger Bank zone (55.967 N, 1.668 E). The array areas are further
# south: DBA 54 46.2 N 1 54.6 E (thewindpower.net, inside the array bounds in Dogger Bank's notices to
# mariners), DBB 54 58.8 N 1 40.8 E (thewindpower.net; 4C Offshore 54.977, 1.680).
PLACE = {"Dogger Bank A Offshore WF": (54.77, 1.91), "Dogger Bank B Offshore WF": (54.98, 1.68)}


def is_scotland(lat, lon, offshore):
    """Scotland by location. North Sea farms east of 0 deg are in English waters; the Solway's
    Robin Rigg is in Scottish waters; on land the border runs from the Solway to Berwick."""
    if offshore and lon > 0:
        return False
    if lon < -3.3 and lat > 54.7:
        return True
    if lon <= -3.05:
        return lat > 54.95
    if lon >= -2.03:
        return lat > 55.80
    return lat > 54.98 + (lon + 3.05) / 1.02 * 0.82


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, required=True, help="the power-nowcast repository")
    ap.add_argument("--out", type=Path, default=Path(__file__).with_name("groups.json"))
    a = ap.parse_args(argv)
    root = a.root.expanduser()
    sys.path[:0] = [str(root / "scripts"), str(root / "src")]
    import gb_fleet                                   # the farm list's own fixes (shared REPD sites)

    run = root / "data/processed/gb146/run/out"
    rows = gb_fleet.fixed_rows(yaml.safe_load((root / gb_fleet.FARM_LIST).read_text())["farms"])
    summary = pd.read_csv(run / "farm_summary_2026.csv").set_index("farm")
    farms = []
    for f in rows:
        sites = [(s.get("weather_lat", s["lat"]), s.get("weather_lon", s["lon"]), float(s["mw"])) for s in f["sites"]]
        w = sum(m for _, _, m in sites) or 1.0
        lat = sum(y * m for y, _, m in sites) / w
        lon = sum(x * m for _, x, m in sites) / w
        lat, lon = PLACE.get(f["name"], (lat, lon))
        off = f["technology"] == "Wind Offshore"
        farms.append({"name": f["name"], "off": off, "mw": float(summary.loc[f["name"], "mw"]),
                      "lat": lat, "lon": lon, "scot": is_scotland(lat, lon, off)})
    index = {f["name"]: i for i, f in enumerate(farms)}
    n = len(farms)

    cols = ["metered_mwh", "curtailed_mwh", "turned_up_mwh", "potential_mwh"]
    nh = 48 * len(DAYS)
    days = np.zeros((n, nh, 4)); months = np.zeros((n, 11, 4))
    for js in sorted((run / "lines_2026-01-01_2026-11-30").glob("*.json")):
        i = index[json.loads(js.read_text())["farm"]]
        df = pd.read_parquet(js.with_suffix(".parquet"), columns=cols)
        local = df.index.tz_convert("Europe/London")
        d = df[local.strftime("%Y-%m-%d").isin(DAYS)]
        if len(d) != nh:
            raise SystemExit(f"{farms[i]['name']}: {len(d)} half-hours in the replay days, not {nh}")
        days[i] = d[cols].to_numpy()
        months[i] = df.groupby(local.month)[cols].sum().reindex(range(1, 12)).fillna(0).to_numpy()

    xy = np.array([((f["lon"] + 2.0) * 111.32 * math.cos(math.radians(54.5)), (f["lat"] - 54.5) * 110.57) for f in farms])
    mw = np.array([f["mw"] for f in farms]); off = np.array([f["off"] for f in farms]); scot = np.array([f["scot"] for f in farms])
    out_days = np.clip(days[:, :, 3].sum(1), 0, None)
    out_year = np.clip(months[:, :, 3].sum(1), 0, None)

    def keeps(g):
        def share(v):
            t = v[g].sum()
            return t <= 0 or v[g].max() / t <= MAX_SHARE
        return len(g) >= MIN_FARMS and share(mw) and share(out_days) and share(out_year)

    def centre(g):
        return (xy[g] * mw[g, None]).sum(0) / mw[g].sum()

    def anchor(g):
        """Where the map draws a group: the capacity-weighted geometric median of its farms (Weiszfeld),
        which stays with the bulk of a group that has one far member, rounded to 0.05 deg."""
        p = centre(g)
        for _ in range(200):
            d = np.maximum(np.hypot(*(xy[g] - p).T), 1e-6)
            w = mw[g] / d
            q = (xy[g] * w[:, None]).sum(0) / w.sum()
            if np.hypot(*(q - p)) < 1e-3:
                break
            p = q
        lon = p[0] / (111.32 * math.cos(math.radians(54.5))) - 2.0
        lat = p[1] / 110.57 + 54.5
        return round(lat * 20) / 20, round(lon * 20) / 20

    groups = [[i] for i in range(n)]
    while True:
        bad = [g for g in groups if not keeps(g)]
        if not bad:
            break
        g = min(bad, key=lambda g: mw[g].sum())
        c, kind = centre(g), off[g].mean() >= 0.5
        def dist(h):
            d = float(np.hypot(*(centre(h) - c)))
            return d if (off[h].mean() >= 0.5) == kind else d * 1.6
        h = min((h for h in groups if h is not g), key=dist)
        groups.remove(g); groups.remove(h); groups.append(sorted(g + h))

    res = {"days": DAYS, "start_utc": "2026-10-10T23:00:00Z", "step_minutes": 30,
           "rule": {"min_farms": MIN_FARMS, "max_share": MAX_SHARE}, "groups": []}
    for g in sorted(groups, key=lambda g: -mw[g].sum()):
        lat, lon = anchor(g)
        d = days[g].sum(0)
        res["groups"].append({
            "n": len(g), "mw": round(float(mw[g].sum()), 1),
            "offshore_share": round(float(mw[g][off[g]].sum() / mw[g].sum()), 2),
            "scotland_share": round(float(mw[g][scot[g]].sum() / mw[g].sum()), 2),
            "lat": lat, "lon": lon,
            "met_mw": [int(round(v * 2)) for v in d[:, 0]], "cur_mw": [int(round(v * 2)) for v in d[:, 1]]})
    t = months.sum(0) / 1000
    s = months[scot].sum(0) / 1000
    res["fleet"] = {
        "farms": n, "mw": round(float(mw.sum()), 1), "period": ["2026-01-01", "2026-11-30"], "half_hours": 16032,
        "metered_gwh": round(float(t[:, 0].sum()), 1), "curtailed_gwh": round(float(t[:, 1].sum()), 1),
        "turned_up_gwh": round(float(t[:, 2].sum()), 1), "potential_gwh": round(float(t[:, 3].sum()), 1),
        "scotland": {"farms": int(scot.sum()), "mw": round(float(mw[scot].sum()), 1),
                     "metered_gwh": round(float(s[:, 0].sum()), 1), "curtailed_gwh": round(float(s[:, 1].sum()), 1)},
        "months": {"metered_gwh": [round(float(v), 1) for v in t[:, 0]], "curtailed_gwh": [round(float(v), 1) for v in t[:, 1]],
                   "scotland_curtailed_gwh": [round(float(v), 1) for v in s[:, 1]]},
        "replay": {"met_mw": [int(round(float(v) * 2)) for v in days[:, :, 0].sum(0)],
                   "cur_mw": [int(round(float(v) * 2)) for v in days[:, :, 1].sum(0)]}}
    a.out.write_text(json.dumps(res, separators=(",", ":")) + "\n")
    G = res["groups"]
    print(f"{len(G)} groups of {sorted(x['n'] for x in G)} farms; {res['fleet']['mw']} MW; written {a.out}")


if __name__ == "__main__":
    main()
