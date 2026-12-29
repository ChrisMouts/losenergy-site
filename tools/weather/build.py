#!/usr/bin/env python3
"""
The home page's section "What the wind allowed": weather model v1's expected output against what the farms made,
month by month, across every farm with a v1 curve. Written between <!-- weather:start --> and <!-- weather:end --> in
index.html, from the private record's sealed preview (models/weather_v1/preview_2026.json in the power-nowcast
repository), as fleet totals only: no single farm is shown or can be worked out.

    python3 tools/weather/build.py --preview ~/Desktop/power-nowcast/models/weather_v1/preview_2026.json \\
        --leave-out "<farm>; <farm>; ..."

--leave-out names the farms whose outage notices we read from a source we may not publish from yet, ORSTED_ON_NORDPOOL in
the record's scripts/gb_fleet.py: the expected output here is on the capacity declared available, so at those farms it
rests on the notices. Once the source has agreed in writing, pass "none".

It also writes tools/weather/months.json, the fleet totals it drew, for the record.
"""
from __future__ import annotations

import argparse
import html
import json
import re
from collections import defaultdict
from pathlib import Path

SITE = Path(__file__).resolve().parents[2]
START, END = "<!-- weather:start -->", "<!-- weather:end -->"
NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
         "November", "December"]
X0, X1, Y0, Y1, TOP = 44.0, 630.0, 270.0, 16.0, 10.0      # the month chart's frame: TWh from 0 to 10


def months(preview: Path, leave_out: set) -> list:
    """Fleet totals by month: what v1 expected on the capacity the operators declared available, and what the
    farms made counting the output they were paid to turn down, over the half-hours with full data."""
    d = json.loads(preview.read_text(encoding="utf-8"))
    acc = defaultdict(lambda: {"farms": set(), "expected": 0.0, "metered": 0.0, "paid": 0.0, "up": 0.0})
    unknown = leave_out - {r["farm"] for r in d["whole_months"]}
    if unknown:
        raise SystemExit(f"not in the preview: {', '.join(sorted(unknown))}")
    for r in d["whole_months"]:
        if r["farm"] in leave_out:
            continue
        a = acc[r["month"]]
        a["farms"].add(r["farm"])
        a["expected"] += r["expected_mwh"]
        a["metered"] += r["metered_mwh"]
        a["paid"] += r["paid_down_mwh"]
        a["up"] += r["turned_up_mwh"]
    out = []
    for m in sorted(acc):
        a = acc[m]
        made = a["metered"] + a["paid"] - a["up"]
        out.append({"month": m, "farms": len(a["farms"]), "expected_twh": a["expected"] / 1e6,
                    "metered_twh": (a["metered"] - a["up"]) / 1e6, "paid_twh": a["paid"] / 1e6,
                    "made_twh": made / 1e6, "diff_pct": 100.0 * (made / a["expected"] - 1.0)})
    return out


def pct(x: float) -> str:
    return f"{'+' if x > 0.05 else ('−' if x < -0.05 else '±')}{abs(x):.1f}%"


def chart(rows: list) -> str:
    n = len(rows)
    step = (X1 - X0) / n
    bw = step * 0.56
    y = lambda v: Y0 - (Y0 - Y1) * v / TOP                                  # noqa: E731
    g = []
    for t in range(0, 11, 2):
        g.append(f'<line class="wa-grid" x1="{X0:g}" x2="{X1:g}" y1="{y(t):.1f}" y2="{y(t):.1f}"/>'
                 f'<text class="wa-y" x="36" y="{y(t):.1f}">{t}</text>')
    pts = []
    for i, r in enumerate(rows):
        x = X0 + i * step + (step - bw) / 2
        ym, yp, ye = y(r["metered_twh"]), y(r["metered_twh"] + r["paid_twh"]), y(r["expected_twh"])
        name = NAMES[int(r["month"][5:]) - 1]
        tip = (f'{name}: the wind allowed {r["expected_twh"]:.2f} TWh; the farms made {r["made_twh"]:.2f} TWh '
               f'({r["metered_twh"]:.2f} metered, {r["paid_twh"]:.2f} paid to turn down), {pct(r["diff_pct"])}')
        top = min(yp, ye)
        g.append(f'<g class="wa-m" style="--i:{i}"><title>{html.escape(tip)}</title>'
                 f'<rect class="wa-met" x="{x:.1f}" y="{ym:.1f}" width="{bw:.1f}" height="{Y0 - ym:.1f}"/>'
                 f'<rect class="wa-cur" x="{x:.1f}" y="{yp:.1f}" width="{bw:.1f}" height="{max(ym - yp - 1.5, 0):.1f}"/>'
                 f'<line class="wa-exp" x1="{x - 5:.1f}" x2="{x + bw + 5:.1f}" y1="{ye:.1f}" y2="{ye:.1f}"/>'
                 f'<text class="wa-d" x="{x + bw / 2:.1f}" y="{top - 9:.1f}">{pct(r["diff_pct"])}</text>'
                 f'<text class="wa-x" x="{x + bw / 2:.1f}" y="290">{name[:3]}</text></g>')
        pts.append(f"{x + bw / 2:.1f},{ye:.1f}")
    g.insert(6, f'<polyline class="wa-line" points="{" ".join(pts)}"/>')
    label = ("What the farms made, counting the output they were paid to turn down, against what weather model v1 "
             "expected, month by month, January to November 2026: within " +
             f"{max(abs(r['diff_pct']) for r in rows):.1f}% in every month and {abs(total(rows)):.1f}% over the eleven months.")
    return f'<svg class="wa-svg" viewBox="0 0 640 300" role="img" aria-label="{html.escape(label)}">{"".join(g)}</svg>'


def total(rows: list) -> float:
    return 100.0 * (sum(r["made_twh"] for r in rows) / sum(r["expected_twh"] for r in rows) - 1.0)


def block(rows: list, left_out: int) -> str:
    within2 = sum(1 for r in rows if abs(r["diff_pct"]) <= 2.0)
    farms = max(r["farms"] for r in rows)
    first, last = NAMES[int(rows[0]["month"][5:]) - 1], NAMES[int(rows[-1]["month"][5:]) - 1]
    trs = "".join(f'<tr><td>{NAMES[int(r["month"][5:]) - 1]}</td><td>{r["expected_twh"]:.2f}</td><td>{r["metered_twh"]:.2f}</td>'
                  f'<td>{r["paid_twh"]:.2f}</td><td>{pct(r["diff_pct"])}</td></tr>' for r in rows)
    apart = (f" The chart leaves out {left_out} offshore farms whose outage notices come from Nord Pool, until we have its written "
             "permission to publish from them; it was corrected for this on 28 December 2026." if left_out else "")
    return f"""{START}
    <div class="yr-grid wa">
      <figure class="mc">
        <figcaption class="fig-h">Month by month, TWh, {farms} farms with a weather curve</figcaption>
        <ul class="key" aria-hidden="true"><li><i class="key-dot met"></i>Metered</li><li><i class="key-dot cur"></i>Paid to turn down</li><li><i class="key-line"></i>What the wind allowed</li></ul>
        <div class="mc-box">{chart(rows)}</div>
        <div class="sr-only"><table><caption>What the wind allowed and what the farms made, TWh</caption><thead><tr><th>Month</th><th>What the wind allowed</th><th>Metered</th><th>Paid to turn down</th><th>Difference</th></tr></thead><tbody>{trs}</tbody></table></div>
      </figure>
      <div class="sc wa-side">
        <p class="wa-big num">{pct(total(rows))}</p>
        <p class="wa-cap">What the farms made, counting the output they were paid to turn down, against what the wind allowed on the capacity they had available, {first} to {last} 2026.</p>
        <div class="sc-row"><span class="sc-l">Months within 2%</span><span class="sc-v num">{within2} of {len(rows)}</span></div>
        <div class="sc-row"><span class="sc-l">Farms in this chart</span><span class="sc-v num">{farms} of {farms + left_out}</span></div>
        <div class="sc-row"><span class="sc-l">Model frozen and sealed</span><span class="sc-v num">16 Dec 2026</span></div>
        <div class="sc-row"><span class="sc-l">First check, then the test</span><span class="sc-v num">Feb, Aug 2027</span></div>
        <p class="fig-note">A preview: the model was sealed before any 2026 figure was computed; its check is scored on 15 February 2027 and its test on January to June 2027. At a single farm the monthly error is larger: the marks it is held to are on the <a href="data/#weather-v1">data page</a>.{apart}</p>
      </div>
    </div>
    {END}"""


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--preview", required=True, type=Path)
    ap.add_argument("--leave-out", required=True, help='farm names separated by ";", or "none"')
    a = ap.parse_args(argv)
    leave_out = set() if a.leave_out.strip() == "none" else {f.strip() for f in a.leave_out.split(";") if f.strip()}
    rows = months(a.preview, leave_out)
    page = SITE / "index.html"
    s = page.read_text(encoding="utf-8")
    if s.count(START) != 1 or s.count(END) != 1:
        raise SystemExit(f"index.html needs one {START} and one {END}")
    s = re.sub(re.escape(START) + ".*?" + re.escape(END), lambda _: block(rows, len(leave_out)), s, flags=re.S)
    page.write_text(s, encoding="utf-8")
    (Path(__file__).parent / "months.json").write_text(json.dumps(
        {"source": "models/weather_v1/preview_2026.json (sealed 17 December 2026)", "farms_left_out": len(leave_out), "months": rows}, indent=1) + "\n",
        encoding="utf-8")
    print(f"{len(rows)} months, {pct(total(rows))} over them; written between the markers in index.html")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
