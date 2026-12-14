/* LosEnergy home page: the wind section. The month chart's tooltips and reveal, Scotland's bars,
   and the four-day replay map. Nothing here is needed to read the section: without it the numbers,
   the chart and the map's base all show, and the replay's summary is written under it. */
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canObserve = "IntersectionObserver" in window;
  function onceVisible(el, threshold, fn) {
    if (!canObserve) { fn(); return; }
    var io = new IntersectionObserver(function (es) {
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { io.disconnect(); fn(); return; }
    }, { threshold: threshold });
    io.observe(el);
  }
  function revealOnce(el, threshold, ms) {
    if (!el || reduce || !canObserve) return;
    el.classList.add("pre");
    onceVisible(el, threshold, function () {
      requestAnimationFrame(function () {
        el.classList.remove("pre"); el.classList.add("reveal");
        setTimeout(function () { el.classList.remove("reveal"); }, ms);
      });
    });
  }
  var nf1 = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };
  var grp = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };

  /* ---------- month by month: a tooltip per month, bars rise once ---------- */
  (function () {
    var fig = document.querySelector("[data-months]");
    var src = document.getElementById("months-data");
    if (!fig || !src) return;
    var d = JSON.parse(src.textContent);
    var tip = fig.querySelector(".mc-tip"), box = fig.querySelector(".mc-box"), svg = fig.querySelector("svg");
    var bars = fig.querySelectorAll(".mb"), pinned = null;
    function show(i, bar) {
      var met = d.met[i], cur = d.cur[i];
      tip.innerHTML = "<b>" + d.names[i] + " 2026</b>" +
        "<span><i class=\"key-dot met\"></i>Metered " + nf1(met / 1000) + " TWh</span>" +
        "<span><i class=\"key-dot cur\"></i>Paid to turn down " + nf1(cur / 1000) + " TWh, " + nf1(100 * cur / (met + cur)) + "% of what the farms could have metered</span>" +
        "<span class=\"t-soft\">" + grp(d.scot[i]) + " GWh of the turn-downs were in Scotland</span>";
      tip.hidden = false;
      svg.classList.add("has-sel");
      for (var k = 0; k < bars.length; k++) bars[k].classList.toggle("is-on", k === i);
      // beside the month, never over it: to its right on the left half of the chart, to its left on the right half
      var seg = bar.querySelector(".mb-cur").getBoundingClientRect(), b = box.getBoundingClientRect();
      var w = tip.offsetWidth, h = tip.offsetHeight, mid = seg.left - b.left + seg.width / 2;
      var left = mid < b.width / 2 ? seg.right - b.left + 14 : seg.left - b.left - w - 14;
      tip.style.left = Math.max(0, Math.min(b.width - w, left)) + "px";
      tip.style.top = Math.max(0, Math.min(b.height - h, seg.top - b.top - 6)) + "px";
    }
    function hide() {
      if (pinned !== null) return;
      tip.hidden = true; svg.classList.remove("has-sel");
      for (var k = 0; k < bars.length; k++) bars[k].classList.remove("is-on");
    }
    Array.prototype.forEach.call(bars, function (bar) {
      var i = Number(bar.getAttribute("data-m"));
      bar.addEventListener("mouseenter", function () { show(i, bar); });
      bar.addEventListener("mouseleave", hide);
      bar.addEventListener("click", function () { pinned = pinned === i ? null : i; if (pinned === null) hide(); else show(i, bar); });
    });
    document.addEventListener("click", function (e) { if (pinned !== null && !fig.contains(e.target)) { pinned = null; hide(); } });
    revealOnce(fig, 0.35, 2200);
    revealOnce(document.querySelector(".sc[data-reveal]"), 0.4, 2000);
  })();

  /* ---------- the replay map ---------- */
  var root = document.querySelector("[data-wind]");
  if (!root || !window.fetch || !document.createElement("canvas").getContext) return;
  var mapBox = root.querySelector(".wm-map"), cv = root.querySelector(".wm-dots");
  var tipEl = root.querySelector(".wm-tip");
  var elDay = root.querySelector("[data-wm-day]"), elClock = root.querySelector("[data-wm-clock]");
  var elMet = root.querySelector("[data-wm-met]"), elCur = root.querySelector("[data-wm-cur]");
  var head = root.querySelector("[data-wm-head]"), scrub = root.querySelector("[data-wm-scrub]");
  var btn = root.querySelector("[data-wm-play]");
  var JADE = [63, 181, 137], JADE_HI = [182, 245, 216], EMBER = [239, 107, 75], EMBER_HI = [255, 214, 199];

  fetch("assets/wind.json").then(function (r) { return r.json(); }).then(start).catch(function () {});

  function start(D) {
    var N = D.fleet.met.length, S = D.s, DY = S * Math.sqrt(3) / 2;
    var px = function (i, j) { return S / 2 + i * S + (j % 2 ? S / 2 : 0); };
    var py = function (j) { return S / 2 + j * DY; };
    var t0 = Date.parse(D.start_utc), step = D.step_minutes * 60000;
    var dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
    var clockFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
    var owner = {}; // "i,j" -> group index, for pointing at a group
    D.groups.forEach(function (g, k) { g.dots.forEach(function (p) { owner[p[0] + "," + p[1]] = k; }); });

    var ctx = cv.getContext("2d"), base = document.createElement("canvas"), bctx = base.getContext("2d");
    var scale = 1, dpr = 1, sprites = null;

    function sprite(rgbHi, rgb, r, glow) {
      var size = Math.ceil((r * glow * 2 + 2) * scale * dpr), c = document.createElement("canvas");
      c.width = c.height = size;
      var g = c.getContext("2d"), m = size / 2, R = r * scale * dpr;
      var halo = g.createRadialGradient(m, m, 0, m, m, m);
      halo.addColorStop(0, "rgba(" + rgb + ",0.55)"); halo.addColorStop(0.35, "rgba(" + rgb + ",0.18)"); halo.addColorStop(1, "rgba(" + rgb + ",0)");
      g.fillStyle = halo; g.fillRect(0, 0, size, size);
      var core = g.createRadialGradient(m, m, 0, m, m, R);
      core.addColorStop(0, "rgb(" + rgbHi + ")"); core.addColorStop(0.7, "rgb(" + rgb + ")"); core.addColorStop(1, "rgba(" + rgb + ",0.9)");
      g.fillStyle = core; g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.fill();
      return c;
    }
    function layout() {
      var w = mapBox.clientWidth;
      if (!w) return;
      scale = w / D.w; dpr = Math.min(window.devicePixelRatio || 1, 2);
      var h = D.h * scale;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      cv.width = base.width = Math.round(w * dpr); cv.height = base.height = Math.round(h * dpr);
      bctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      bctx.clearRect(0, 0, D.w, D.h);
      var land = function (runs, color, r) {
        bctx.fillStyle = color; bctx.beginPath();
        runs.forEach(function (run) {
          for (var i = run[1]; i < run[1] + run[2]; i++) { var x = px(i, run[0]), y = py(run[0]); bctx.moveTo(x + r, y); bctx.arc(x, y, r, 0, Math.PI * 2); }
        });
        bctx.fill();
      };
      land(D.land_other, "#0f1613", 0.75);
      land(D.land_gb, "#18221e", 0.85);
      bctx.fillStyle = "#3a4943"; bctx.beginPath();        // every group's capacity, dim, under the light
      D.groups.forEach(function (g) { g.dots.forEach(function (p) { var x = px(p[0], p[1]), y = py(p[1]); bctx.moveTo(x + 1.45, y); bctx.arc(x, y, 1.45, 0, Math.PI * 2); }); });
      bctx.fill();
      sprites = { met: sprite(JADE_HI.join(","), JADE.join(","), 1.75, 2.6), cur: sprite(EMBER_HI.join(","), EMBER.join(","), 1.75, 2.8) };
      draw(t);
    }

    var t = 0, last = null, playing = false, visible = false, held = 0;
    var STEPS_PER_S = 9;
    function val(arr, x) { var k = Math.floor(x), f = x - k; return k >= N - 1 ? arr[N - 1] : arr[k] * (1 - f) + arr[k + 1] * f; }
    var shown = { day: "", clock: "", met: "", cur: "" };
    function text(el, key, v) { if (shown[key] !== v) { el.textContent = v; shown[key] = v; } }
    function draw(x) {
      if (!sprites) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(base, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      var sm = sprites.met, sc = sprites.cur, hm = sm.width / 2, hc = sc.width / 2, k = dpr * scale;
      for (var gi = 0; gi < D.groups.length; gi++) {
        var g = D.groups[gi], q = g.dots.length;
        var L = Math.min(q, val(g.met, x) / D.dot_mw), E = Math.min(q - L, Math.max(0, val(g.cur, x) / D.dot_mw));
        var lim = Math.min(q, Math.ceil(L + E));
        for (var d = 0; d < lim; d++) {
          var p = g.dots[d], X = px(p[0], p[1]) * k, Y = py(p[1]) * k;
          var a = Math.max(0, Math.min(1, L - d)), b = Math.max(0, Math.min(1, L + E - d)) - a;
          if (a > 0.01) { ctx.globalAlpha = a; ctx.drawImage(sm, X - hm, Y - hm); }
          if (b > 0.01) { ctx.globalAlpha = b; ctx.drawImage(sc, X - hc, Y - hc); }
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      var when = new Date(t0 + Math.round(x) * step);
      text(elDay, "day", dayFmt.format(when));
      text(elClock, "clock", clockFmt.format(when));
      text(elMet, "met", nf1(val(D.fleet.met, x) / 1000) + " GW");
      text(elCur, "cur", nf1(val(D.fleet.cur, x) / 1000) + " GW");
      if (head) { var hx = (400 * x / (N - 1)).toFixed(2); head.setAttribute("x1", hx); head.setAttribute("x2", hx); }
      if (tipFor !== null) tipText(tipFor, x);
    }
    var running = false;
    function kick() { if (!running && playing && visible) { running = true; last = null; requestAnimationFrame(frame); } }
    function frame(ts) {
      if (!playing || !visible) { running = false; return; }
      if (last === null) last = ts;
      var dt = Math.min(0.1, (ts - last) / 1000); last = ts;
      if (held > 0) { held -= dt; if (held <= 0) t = 0; }
      else { t += dt * STEPS_PER_S; if (t >= N - 1) { t = N - 1; held = 2.2; } }
      draw(t);
      requestAnimationFrame(frame);
    }
    function play(on) {
      playing = on;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.textContent = on ? "Pause" : "Play";
      if (on) { if (t >= N - 1) t = 0; held = 0; kick(); }
    }
    btn.addEventListener("click", function () { play(!playing); });

    // dragging along the timeline moves through the days
    function seek(e) {
      var r = scrub.getBoundingClientRect();
      t = Math.max(0, Math.min(N - 1, (e.clientX - r.left) / r.width * (N - 1)));
      held = 0; draw(t);
    }
    var dragging = false;
    scrub.addEventListener("pointerdown", function (e) { dragging = true; play(false); scrub.setPointerCapture && scrub.setPointerCapture(e.pointerId); seek(e); });
    scrub.addEventListener("pointermove", function (e) { if (dragging) seek(e); });
    scrub.addEventListener("pointerup", function () { dragging = false; });
    scrub.addEventListener("pointercancel", function () { dragging = false; });
    scrub.setAttribute("role", "slider");
    scrub.setAttribute("tabindex", "0");
    scrub.setAttribute("aria-label", "Time in the four days");
    scrub.setAttribute("aria-valuemin", "0"); scrub.setAttribute("aria-valuemax", String(N - 1));
    scrub.addEventListener("keydown", function (e) {
      var dk = { ArrowRight: 1, ArrowLeft: -1, PageUp: 12, PageDown: -12 }[e.key];
      if (e.key === "Home") { t = 0; } else if (e.key === "End") { t = N - 1; } else if (dk) { t = Math.max(0, Math.min(N - 1, Math.round(t) + dk)); } else return;
      e.preventDefault(); play(false); draw(t);
      scrub.setAttribute("aria-valuenow", String(Math.round(t)));
      scrub.setAttribute("aria-valuetext", shown.day + " " + shown.clock + ": metered " + shown.met + ", turned down " + shown.cur);
    });

    // pointing at a group
    var tipFor = null;
    function tipText(gi, x) {
      var g = D.groups[gi];
      tipEl.innerHTML = "<b>" + g.label + "</b><span class=\"t-soft\">" + g.n + " farms, " + grp(g.mw) + " MW</span>" +
        "<span><i class=\"key-dot met\"></i>Metered " + grp(val(g.met, x)) + " MW</span>" +
        "<span><i class=\"key-dot cur\"></i>Paid to turn down " + grp(val(g.cur, x)) + " MW</span>";
    }
    function pick(e) {
      var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
      var j0 = Math.round((y - S / 2) / DY), best = null, bd = 9 * 9;
      for (var j = j0 - 1; j <= j0 + 1; j++) {
        var i0 = Math.round((x - S / 2 - (j % 2 ? S / 2 : 0)) / S);
        for (var i = i0 - 1; i <= i0 + 1; i++) {
          var k = owner[i + "," + j];
          if (k === undefined) continue;
          var dd = Math.pow(px(i, j) - x, 2) + Math.pow(py(j) - y, 2);
          if (dd < bd) { bd = dd; best = k; }
        }
      }
      if (best === null) { tipFor = null; tipEl.hidden = true; return; }
      tipFor = best; tipText(best, t); tipEl.hidden = false;
      var bx = e.clientX - r.left, by = e.clientY - r.top, w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      tipEl.style.left = Math.max(4, Math.min(r.width - w - 4, bx + 14)) + "px";
      tipEl.style.top = Math.max(4, Math.min(r.height - h - 4, by - h - 12)) + "px";
    }
    cv.addEventListener("pointermove", pick);
    cv.addEventListener("pointerdown", pick);
    cv.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { tipFor = null; tipEl.hidden = true; } });

    window.addEventListener("resize", function () { layout(); });
    layout();
    root.classList.add("is-live");

    // without motion: the moment of the largest turn-down, still; with motion, play while in view
    var peak = 0;
    for (var k2 = 0; k2 < N; k2++) if (D.fleet.cur[k2] > D.fleet.cur[peak]) peak = k2;
    t = reduce ? peak : 0; draw(t);
    if (!canObserve) { visible = true; if (!reduce) play(true); return; }
    var started = reduce;
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible && !started) { started = true; play(true); }
      kick();
    }, { threshold: 0.35 }).observe(mapBox);
  }
})();
