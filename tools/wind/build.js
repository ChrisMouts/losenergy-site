// Builds the home page's wind section from groups.json (written by groups.py where the private
// record lives). It writes ../../assets/wind.json, the data the replay map animates, and puts the
// section's static parts into ../../index.html between <!-- wind:start --> and <!-- wind:end -->:
// the year's numbers, Scotland's part, the month-by-month chart, the map's base and the replay's
// timeline. Everything it writes is about groups of at least three farms or the whole fleet.
//
// Country shapes: Natural Earth 1:10m (public domain), via world-atlas.
const fs = require("fs");
const pathMod = require("path");
const here = f => pathMod.join(__dirname, f);
const d3 = require("d3-geo");
const topojson = require("topojson-client");
const simplify = require("topojson-simplify");

const G = JSON.parse(fs.readFileSync(here("groups.json"), "utf8"));
const F = G.fleet;
const raw = require("world-atlas/countries-10m.json");
const world = simplify.simplify(simplify.presimplify(raw), 4e-5);

// ---------- the map's frame: Great Britain from the Scillies to Orkney, Dogger Bank in the east ----------
const W = 560, PAD = 6;
const LON0 = -8.3, LON1 = 3.2, LAT0 = 49.85, LAT1 = 59.4;
const edge = [];
for (let k = 0; k <= 24; k++) {
  const t = k / 24, lo = LON0 + (LON1 - LON0) * t, la = LAT0 + (LAT1 - LAT0) * t;
  edge.push([lo, LAT0], [lo, LAT1], [LON0, la], [LON1, la]);
}
const frame = { type: "MultiPoint", coordinates: edge };
const proj = d3.geoTransverseMercator().rotate([2, -54.5]);
proj.fitWidth(W - 2 * PAD, frame);
const fb = d3.geoPath(proj).bounds(frame);
const H = Math.ceil(fb[1][1] - fb[0][1] + 2 * PAD);
proj.fitExtent([[PAD, PAD], [W - PAD, H - PAD]], frame).clipExtent([[0, 0], [W, H]]);
const geoPath = d3.geoPath(proj).digits(1);

// Land: Great Britain apart (Northern Ireland belongs to the island of Ireland's market, not GB's)
const KEEP = new Set(["826", "372", "833", "250", "056", "528", "831", "832"]);
const gbPolys = [], otherPolys = [];
for (const f of topojson.feature(world, world.objects.countries).features) {
  const id = String(f.id).padStart(3, "0");
  if (!KEEP.has(id) || !f.geometry) continue;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    const g = { type: "Polygon", coordinates: poly };
    if (d3.geoArea(g) < 1e-6) continue;                 // islands under about 40 km2
    const [lo, la] = d3.geoCentroid(g);
    if (lo > LON1 + 6 || lo < LON0 - 6 || la < LAT0 - 4 || la > LAT1 + 3) continue;
    const ni = id === "826" && lo < -5.4 && la > 53.9 && la < 55.35;
    (id === "826" && !ni ? gbPolys : otherPolys).push(poly);
  }
}
const gb = { type: "MultiPolygon", coordinates: gbPolys };
const other = { type: "MultiPolygon", coordinates: otherPolys };

// planar point-in-polygon on the projected rings (even-odd, so holes count)
function rings(mp) {
  const out = [];
  for (const poly of mp.coordinates) for (const ring of poly) {
    const r = ring.map(c => proj(c)).filter(Boolean);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    out.push({ r, x0, x1, y0, y1 });
  }
  return out;
}
function inside(rs, x, y) {
  let c = false;
  for (const R of rs) {
    if (x < R.x0 || x > R.x1 || y < R.y0 || y > R.y1) continue;
    const r = R.r;
    for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
      const ya = r[a][1], yb = r[b][1];
      if ((ya > y) !== (yb > y) && x < (r[b][0] - r[a][0]) * (y - ya) / (yb - ya) + r[a][0]) c = !c;
    }
  }
  return c;
}
const gbR = rings(gb), otherR = rings(other);

// ---------- the dot lattice: every point of land is a faint dot; each group lights its own ----------
const S = 6.2, DY = S * Math.sqrt(3) / 2, DOT_MW = 20;
const pts = [];
for (let j = 0; ; j++) {
  const y = S / 2 + j * DY;
  if (y > H) break;
  for (let i = 0; ; i++) {
    const x = S / 2 + i * S + (j % 2 ? S / 2 : 0);
    if (x > W) break;
    pts.push({ i, j, x, y, land: inside(gbR, x, y) ? "gb" : inside(otherR, x, y) ? "other" : null, owner: null });
  }
}

const LABELS = [ // geographic names only, never a farm's name; each group takes the nearest of its kind
  ["Hornsea and the Wash", 53.6, 1.2, "off"], ["Dogger Bank", 54.95, 1.9, "off"],
  ["Firth of Forth and the Angus coast", 56.4, -2.2, "off"], ["Moray Firth", 58.1, -3.0, "off"],
  ["Liverpool Bay", 53.5, -3.6, "off"], ["East Anglia", 52.0, 2.1, "off"],
  ["Thames Estuary and the Sussex coast", 51.5, 1.3, "off"], ["Morecambe Bay and the Solway", 54.2, -3.7, "off"],
  ["Humber and the Lincolnshire coast", 53.25, 0.45, "off"],
  ["South Lanarkshire", 55.6, -3.95, "on"], ["Caithness and Sutherland, with Shetland", 58.5, -3.7, "on"],
  ["Upper Clydesdale and Dumfriesshire", 55.45, -3.55, "on"], ["East Ayrshire", 55.3, -4.3, "on"],
  ["Carrick and Galloway", 55.05, -4.8, "on"], ["Monadhliath and Perthshire", 57.1, -4.4, "on"],
  ["Lanarkshire and West Lothian", 55.75, -3.75, "on"], ["Moray and Aberdeenshire", 57.35, -3.15, "on"],
  ["Great Glen and Skye", 57.15, -4.9, "on"], ["Galloway Hills", 55.3, -4.2, "on"],
  ["Easter Ross", 57.65, -4.75, "on"], ["Argyll", 56.15, -5.3, "on"], ["South of Inverness", 57.35, -4.1, "on"],
  ["Eskdale and the Borders", 55.15, -3.15, "on"], ["Kintyre", 55.7, -5.5, "on"],
];
const cellA = S * DY;
const groups = G.groups.map((g, k) => {
  const [x, y] = proj([g.lon, g.lat]);
  const q = Math.max(3, Math.round(g.mw / DOT_MW));
  const kind = g.offshore_share >= 0.5 ? "off" : "on";
  let best = null, bd = Infinity;
  for (const [name, la, lo, kd] of LABELS) {
    if (kd !== kind) continue;
    const [lx, ly] = proj([lo, la]);
    const d = Math.hypot(lx - x, ly - y);
    if (d < bd) { bd = d; best = name; }
  }
  return { k, x, y, q, r: Math.sqrt(q * cellA / Math.PI), off: g.offshore_share, label: best, src: g, dots: [] };
});
const used = new Set();
for (const g of groups) {
  if (used.has(g.label)) throw new Error(`two groups both nearest to "${g.label}": add a label`);
  used.add(g.label);
}
// offshore groups light the sea, onshore groups Great Britain's land, mixed groups either
const allowed = (g, p) => g.off >= 0.75 ? p.land === null : g.off <= 0.25 ? p.land === "gb" : p.land !== "other";
function pass(mult) {
  const pairs = [];
  for (const g of groups) {
    if (g.dots.length >= g.q) continue;
    const R = g.r * mult;
    for (const p of pts) {
      if (p.owner !== null || !allowed(g, p)) continue;
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      if (d <= R) pairs.push([d / Math.sqrt(g.q), g, p, d]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0]);
  for (const [, g, p] of pairs) {
    if (p.owner !== null || g.dots.length >= g.q) continue;
    p.owner = g.k; g.dots.push(p);
  }
}
pass(2.2); pass(4); pass(9);
for (const g of groups) {
  if (g.dots.length < g.q) throw new Error(`${g.label}: ${g.dots.length} of ${g.q} dots`);
  g.dots.sort((a, b) => (Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(b.x - g.x, b.y - g.y)) ||
    (Math.atan2(a.y - g.y, a.x - g.x) - Math.atan2(b.y - g.y, b.x - g.x)));
}
function runs(cls) { // background land dots as [row, first column, count]
  const out = [];
  let cur = null;
  for (const p of pts) {
    const on = p.land === cls && p.owner === null;
    if (on && cur && cur[0] === p.j && cur[1] + cur[2] === p.i) cur[2]++;
    else if (on) { cur = [p.j, p.i, 1]; out.push(cur); }
  }
  return out;
}

const rnd = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const wind = {
  note: "Groups of at least three wind farms; no farm is more than 60% of its group's capacity or output. Built by tools/wind/build.js from tools/wind/groups.json.",
  w: W, h: H, s: S, dot_mw: DOT_MW,
  start_utc: G.start_utc, step_minutes: G.step_minutes,
  land_gb: runs("gb"), land_other: runs("other"),
  groups: groups.map(g => ({
    label: g.label, n: g.src.n, mw: Math.round(g.src.mw), x: rnd(g.x), y: rnd(g.y),
    dots: g.dots.map(p => [p.i, p.j]), met: g.src.met_mw, cur: g.src.cur_mw,
  })),
  fleet: { met: F.replay.met_mw, cur: F.replay.cur_mw },
};
fs.writeFileSync(here("../../assets/wind.json"), JSON.stringify(wind) + "\n");

// ---------- the static parts of the section ----------
const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const pct = (a, b, d = 0) => (100 * a / b).toFixed(d);
const twh = g => (g / 1000).toFixed(1);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November"];
const M = F.months;
const days = G.days.map(s => new Date(s + "T12:00:00Z"));
const dayName = d => d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" });
const dayShort = d => d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/London" });
const dateLong = d => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });
const t0 = Date.parse(G.start_utc), step = G.step_minutes * 60000;
const when = k => {
  const d = new Date(t0 + k * step);
  return `${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}`;
};
const rm = F.replay.met_mw, rc = F.replay.cur_mw, NH = rm.length;
let kPeak = 0, kCalm = 0;
for (let k = 0; k < NH; k++) { if (rc[k] > rc[kPeak]) kPeak = k; if (rm[k] + rc[k] < rm[kCalm] + rc[kCalm]) kCalm = k; }
const sc = F.scotland;

// the year's four numbers
const numbers = `
    <dl class="yr-n">
      <div><dt><i class="key-dot met" aria-hidden="true"></i>Metered</dt><dd class="yn"><span data-count="${twh(F.metered_gwh)}" data-dec="1">${twh(F.metered_gwh)}</span><small>TWh</small></dd><dd class="yu">by all ${F.farms} farms, 1 January to 30 November 2026</dd></div>
      <div><dt><i class="key-dot cur" aria-hidden="true"></i>Paid to turn down</dt><dd class="yn"><span data-count="${twh(F.curtailed_gwh)}" data-dec="1">${twh(F.curtailed_gwh)}</span><small>TWh</small></dd><dd class="yu">${pct(F.curtailed_gwh, F.potential_gwh, 1)}% of what the farms could have metered</dd></div>
      <div><dt>Of it in Scotland</dt><dd class="yn"><span data-count="${pct(sc.curtailed_gwh, F.curtailed_gwh)}">${pct(sc.curtailed_gwh, F.curtailed_gwh)}</span><small class="pc">%</small></dd><dd class="yu">Scotland has ${pct(sc.mw, F.mw)}% of the capacity</dd></div>
      <div><dt>Farm half-hours read</dt><dd class="yn"><span data-count="${rnd(F.farms * F.half_hours / 1e6, 1)}" data-dec="1">${rnd(F.farms * F.half_hours / 1e6, 1)}</span><small>million</small></dd><dd class="yu">${F.farms} farms, ${fmt(F.half_hours)} half-hours each</dd></div>
    </dl>`;

// Scotland's part: one bar per measure, the share that is Scotland's
const scRows = [
  ["Wind farms", sc.farms / F.farms, `${sc.farms} of ${F.farms}`],
  ["Capacity", sc.mw / F.mw, `${pct(sc.mw, F.mw)}%`],
  ["Metered output", sc.metered_gwh / F.metered_gwh, `${pct(sc.metered_gwh, F.metered_gwh)}%`],
  ["Output paid to turn down", sc.curtailed_gwh / F.curtailed_gwh, `${pct(sc.curtailed_gwh, F.curtailed_gwh)}%`],
];
const scot = `
      <figure class="sc" data-reveal>
        <figcaption class="fig-h">Scotland’s part of the whole</figcaption>
        ${scRows.map(([l, s, v], i) => `<div class="sc-row${i === 3 ? " hot" : ""}"><span class="sc-l">${l}</span><span class="sc-t" aria-hidden="true"><i style="--w:${(100 * s).toFixed(1)}%"></i></span><span class="sc-v num">${v}</span></div>`).join("\n        ")}
        <p class="fig-note">Turn-downs are counted in the Balancing Mechanism; those arranged outside it are not seen.</p>
      </figure>`;

// month by month: stacked bars, metered below, turned down above, a surface gap between
const CW = 640, CH = 300, cl = 44, cr = 10, ct = 16, cb = 30;
const top = 10000, yS = v => ct + (CH - ct - cb) * (1 - v / top);
const bw = (CW - cl - cr) / 11, barW = Math.min(30, bw * 0.56);
const bars = M.metered_gwh.map((met, i) => {
  const cur = M.curtailed_gwh[i], x = cl + bw * i + (bw - barW) / 2;
  const y0 = yS(0), y1 = yS(met), y2 = yS(met + cur);
  return `<g class="mb" data-m="${i}" style="--i:${i}"><rect class="mb-met" x="${rnd(x)}" y="${rnd(y1)}" width="${rnd(barW)}" height="${rnd(y0 - y1)}"/>` +
    `<path class="mb-cur" d="M${rnd(x)},${rnd(y1 - 2)}V${rnd(y2 + 2)}q0,-2 2,-2h${rnd(barW - 4)}q2,0 2,2V${rnd(y1 - 2)}Z"/>` +
    `<rect class="mb-hit" x="${rnd(cl + bw * i)}" y="${ct}" width="${rnd(bw)}" height="${CH - ct - cb}"/></g>`;
}).join("");
const grid = [0, 2000, 4000, 6000, 8000, 10000].map(v =>
  `<line class="mc-grid" x1="${cl}" x2="${CW - cr}" y1="${rnd(yS(v))}" y2="${rnd(yS(v))}"/><text class="mc-y" x="${cl - 8}" y="${rnd(yS(v))}">${v / 1000}</text>`).join("");
const xl = MONTHS.map((m, i) => `<text class="mc-x" x="${rnd(cl + bw * i + bw / 2)}" y="${CH - 10}">${m.slice(0, 3)}</text>`).join("");
const mPeak = M.curtailed_gwh.indexOf(Math.max(...M.curtailed_gwh));
const months = `
      <figure class="mc" data-months>
        <figcaption class="fig-h">Month by month, TWh</figcaption>
        <ul class="key" aria-hidden="true"><li><i class="key-dot met"></i>Metered</li><li><i class="key-dot cur"></i>Paid to turn down</li></ul>
        <div class="mc-box">
          <svg class="mc-svg" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="Metered output and output paid to turn down by month, January to November 2026. Turn-downs were largest in ${MONTHS[mPeak]}, ${twh(M.curtailed_gwh[mPeak])} TWh, ${pct(M.curtailed_gwh[mPeak], M.curtailed_gwh[mPeak] + M.metered_gwh[mPeak])}% of what the farms could have metered that month.">${grid}${bars}${xl}</svg>
          <div class="mc-tip" hidden></div>
        </div>
        <div class="sr-only"><table><caption>Metered and turned down, GWh</caption><thead><tr><th>Month</th><th>Metered</th><th>Paid to turn down</th><th>Of it in Scotland</th></tr></thead><tbody>
          ${MONTHS.map((m, i) => `<tr><td>${m}</td><td>${fmt(Math.round(M.metered_gwh[i]))}</td><td>${fmt(Math.round(M.curtailed_gwh[i]))}</td><td>${fmt(Math.round(M.scotland_curtailed_gwh[i]))}</td></tr>`).join("")}
        </tbody></table></div>
        <script type="application/json" id="months-data">${JSON.stringify({ names: MONTHS, met: M.metered_gwh, cur: M.curtailed_gwh, scot: M.scotland_curtailed_gwh })}</script>
      </figure>`;

// the replay's timeline: fleet metered and turned down over the four days, stacked
const TW = 400, TH = 112, tt = 8, tb = 22, tScale = 22000;
const tx = k => rnd(TW * k / (NH - 1), 2), ty = v => rnd(tt + (TH - tt - tb) * (1 - v / tScale), 2);
const area = (lo, hi) => {
  let d = `M${tx(0)},${ty(lo(0))}`;
  for (let k = 0; k < NH; k++) d += `L${tx(k)},${ty(hi(k))}`;
  for (let k = NH - 1; k >= 0; k--) d += `L${tx(k)},${ty(lo(k))}`;
  return d + "Z";
};
const dayLines = G.days.map((_, i) => i ? `<line class="tl2-day" x1="${tx(i * 48)}" x2="${tx(i * 48)}" y1="${tt}" y2="${TH - tb}"/>` : "").join("");
const timeline = `<svg class="tl2" viewBox="0 0 ${TW} ${TH}" preserveAspectRatio="none" aria-hidden="true">
            <line class="tl2-grid" x1="0" x2="${TW}" y1="${ty(10000)}" y2="${ty(10000)}"/><line class="tl2-grid" x1="0" x2="${TW}" y1="${ty(20000)}" y2="${ty(20000)}"/>
            <path class="tl2-met" d="${area(() => 0, k => rm[k])}"/><path class="tl2-cur" d="${area(k => rm[k], k => rm[k] + rc[k])}"/>
            <path class="tl2-sep" d="M${rm.map((v, k) => `${tx(k)},${ty(v)}`).join("L")}"/>
            ${dayLines}<line class="tl2-head" x1="0" x2="0" y1="2" y2="${TH - tb}" data-wm-head/>
          </svg>
          <div class="tl2-labels" aria-hidden="true">${days.map((d, i) => `<span style="--x:${(100 * (i * 48 + 24) / (NH - 1)).toFixed(2)}%">${dayShort(d)} ${d.getUTCDate()}</span>`).join("")}</div>
          <div class="tl2-y" aria-hidden="true"><span style="--y:${(100 * (ty(20000) / TH)).toFixed(1)}%">20 GW</span><span style="--y:${(100 * (ty(10000) / TH)).toFixed(1)}%">10</span></div>`;

const place = (name, la, lo) => { const [x, y] = proj([lo, la]); return `<text class="wm-place" x="${rnd(x)}" y="${rnd(y)}">${name}</text>`; };
const base = `<svg class="wm-base" viewBox="0 0 ${W} ${H}" aria-hidden="true">
            <path class="wm-other" d="${geoPath(other)}"/>
            <path class="wm-gb" d="${geoPath(gb)}"/>
            ${place("Scotland", 57.95, -4.95)}${place("England", 52.75, -1.45)}${place("Wales", 52.35, -3.8)}${place("North Sea", 56.2, 1.1)}
          </svg>`;

const sum = `Over the four days the farms metered ${fmt(Math.round(rm.reduce((a, b) => a + b, 0) / 2000))} GWh and were paid to turn down ${fmt(Math.round(rc.reduce((a, b) => a + b, 0) / 2000))} GWh more. At ${when(kCalm)} they metered ${(rm[kCalm] / 1000).toFixed(1)} GW; at ${when(kPeak)}, ${(rc[kPeak] / 1000).toFixed(1)} GW was being turned down at once.`;
const replay = `
      <div class="wm" data-wind>
        <div class="wm-head">
          <h3>Four days in October</h3>
          <p>From a still ${dayName(days[0])} afternoon into a storm, ${days[0].getUTCDate()} to ${dateLong(days[days.length - 1])}, half-hour by half-hour. Each patch of light is a group of farms; one dot is ${DOT_MW}&nbsp;MW of capacity.</p>
        </div>
        <div class="wm-map" style="--ar:${(W / H).toFixed(4)}">
          ${base}
          <canvas class="wm-dots" aria-hidden="true"></canvas>
          <div class="wm-tip" role="status" hidden></div>
        </div>
        <div class="wm-side">
          <p class="wm-when"><span data-wm-day>${dayName(days[0])}</span> <span class="num" data-wm-clock>00:00</span></p>
          <dl class="wm-read">
            <div><dt><i class="key-dot met" aria-hidden="true"></i>Metered</dt><dd class="num" data-wm-met>–</dd></div>
            <div><dt><i class="key-dot cur" aria-hidden="true"></i>Paid to turn down</dt><dd class="num" data-wm-cur>–</dd></div>
          </dl>
          <div class="tl2-box" data-wm-scrub>
          ${timeline}
          </div>
          <div class="wm-ctl">
            <button type="button" class="wm-play" data-wm-play aria-pressed="false">Play</button>
            <span class="wm-hint">Drag along the line to move through the days.</span>
          </div>
          <ul class="key wm-key" aria-hidden="true"><li><i class="key-dot met"></i>Metered</li><li><i class="key-dot cur"></i>Paid to turn down</li><li><i class="key-dot idle"></i>Capacity not producing</li></ul>
          <p class="wm-sum">${sum}</p>
        </div>
      </div>`;

const block = `<!-- wind:start -->${numbers}
    <div class="yr-grid">${months}${scot}
    </div>${replay}
    <!-- wind:end -->`;
const index = here("../../index.html");
const html = fs.readFileSync(index, "utf8");
const a = html.indexOf("<!-- wind:start -->"), b = html.indexOf("<!-- wind:end -->");
if (a < 0 || b < 0) throw new Error("index.html has no <!-- wind:start --> ... <!-- wind:end --> markers");
fs.writeFileSync(index, html.slice(0, a) + block + html.slice(b + "<!-- wind:end -->".length));

const dots = groups.reduce((n, g) => n + g.dots.length, 0);
console.log(`map ${W}x${H}; ${groups.length} groups, ${dots} dots; land dots ${pts.filter(p => p.land && p.owner === null).length}`);
console.log(groups.map(g => `${g.label}: ${g.src.n} farms, ${Math.round(g.src.mw)} MW`).join("\n"));
console.log(`wind.json ${fs.statSync(here("../../assets/wind.json")).size} bytes; base path ${geoPath(gb).length + geoPath(other).length} chars`);
console.log(sum);
