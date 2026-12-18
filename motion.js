/* Motion for the portfolio. Every film is a pure function of time, so it can be paused, replayed or entered at any chapter. */
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out = t => 1 - Math.pow(1 - t, 4);
  const seg = (u, a, b, f = ease) => f(clamp((u - a) / (b - a)));
  const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  const C = { ice: '156,196,255', blue: '62,122,214', dim: '96,122,148', amber: '255,145,71', green: '79,208,160', violet: '181,140,240', gold: '238,191,85', text: '241,246,251' }, FONT = '"Funnel Sans","Segoe UI",system-ui,sans-serif';
  const rgba = (c, a) => `rgba(${c},${clamp(a)})`;
  const mix = (a, b, t) => { const x = a.split(','), y = b.split(','); return x.map((v, i) => Math.round(lerp(+v, +y[i], t))).join(); };
  const seen = (el, fn, th = .3) => { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: th }); io.observe(el); };

  /* ---------- player ---------- */
  function film(root, chapters, draw) {
    let T = 0, amb = 0, playing = false, stopAt = Infinity, last = 0, raf = 0, shown = -1, visible = true, touched = false, ch = chapters();
    const deck = document.createElement('div'); deck.className = 'deck';
    deck.innerHTML = '<button type="button" class="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button><div class="segs" role="group" aria-label="Chapters"></div>';
    const say = $('.say', root); say.before(deck);
    const btn = $('.play', deck), icon = $('path', btn), segs = $('.segs', deck);
    const D = k => ch[k].d || 3.8, start = k => ch.slice(0, k).reduce((s, _, j) => s + D(j), 0), total = () => start(ch.length);
    const locate = t => { let k = 0, s = 0; while (k < ch.length - 1 && t >= s + D(k)) s += D(k++); return [k, clamp((t - s) / D(k))]; };
    const build = () => {
      segs.innerHTML = ch.map((c, k) => `<button type="button" aria-label="Chapter ${k + 1} of ${ch.length}${c.name ? ': ' + c.name : ''}"><i></i></button>`).join('');
      $$('button', segs).forEach((b, k) => b.onclick = () => { touched = true; go(k); });
    };
    const face = () => { const end = T >= total() - .01; icon.setAttribute('d', playing ? 'M7 5h4v14H7zM13 5h4v14h-4z' : end ? 'M12 5V1L6.5 6.5 12 12V8a5 5 0 1 1-5 5H4a8 8 0 1 0 8-8z' : 'M8 5v14l11-7z'); btn.setAttribute('aria-label', playing ? 'Pause' : end ? 'Replay' : 'Play'); };
    const render = () => {
      let [i, u] = locate(T); if (calm) u = 1;
      draw({ i, u, T: calm ? start(i) + D(i) - .001 : T, amb, locate, ch });
      $$('i', segs).forEach((b, k) => b.style.transform = `scaleX(${k < i ? 1 : k > i ? 0 : u})`);
      if (i !== shown) { shown = i; say.textContent = ch[i].say; $$('button', segs).forEach((b, k) => b.toggleAttribute('aria-current', k === i)); if (!calm) say.animate([{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    };
    const frame = now => {
      raf = 0; if (!playing) return;
      if (visible) { const dt = Math.min(.05, (now - last) / 1000); T += dt; amb += dt; const end = Math.min(total(), stopAt); if (T >= end) { T = end - .001; halt(); } render(); }
      last = now; if (playing) raf = requestAnimationFrame(frame);
    };
    const halt = () => { playing = false; cancelAnimationFrame(raf); raf = 0; say.setAttribute('aria-live', 'polite'); if (T >= total() - .01) T = total() - .001; face(); };
    const run = (until = Infinity) => {
      stopAt = until;
      if (calm) { render(); face(); return; }
      if (T >= total() - .01) T = 0; playing = true; last = performance.now(); say.setAttribute('aria-live', until === Infinity ? 'off' : 'polite'); face(); if (!raf) raf = requestAnimationFrame(frame);
    };
    const go = k => { T = start(k); run(start(k) + D(k)); };
    btn.onclick = () => {
      touched = true;
      if (calm) { const [i] = locate(T); T = start((i + 1) % ch.length); return run(); }
      if (playing) return halt(); if (stopAt < Infinity && T < total() - .01) T += .002; run();
    };
    new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; last = performance.now(); }).observe(root);
    build(); face(); render();
    seen(root, () => { if (!touched && !calm) run(); }, .35);
    const api = { render, go(k) { touched = true; go(k); }, reset() { touched = true; halt(); ch = chapters(); build(); shown = -1; T = 0; amb = 0; run(); }, seek(t) { touched = true; halt(); T = Math.min(t, total() - .001); amb = t; render(); face(); } };
    root.film = api; return api;
  }

  /* ---------- canvas stage ---------- */
  function stage(root, height) {
    const cv = $('canvas', root), g = cv.getContext('2d'), s = { cv, g, w: 0, h: 0 };
    let again = () => {};
    const fit = () => { const w = cv.clientWidth; if (!w || w === s.w) return; s.w = w; s.h = height(w); const r = Math.min(2, devicePixelRatio || 1); cv.width = w * r; cv.height = s.h * r; cv.style.height = s.h + 'px'; g.setTransform(r, 0, 0, r, 0, 0); again(); };
    new ResizeObserver(fit).observe(cv); fit(); s.onfit = f => { again = f; if (document.fonts) document.fonts.ready.then(f); };
    s.clear = () => {
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; if (s.plain) return g.clearRect(0, 0, s.w, s.h);
      const b = g.createLinearGradient(0, 0, 0, s.h); b.addColorStop(0, '#12253a'); b.addColorStop(1, '#091625'); g.fillStyle = b; g.fillRect(0, 0, s.w, s.h);
      const v = g.createRadialGradient(s.w / 2, s.h * .35, 0, s.w / 2, s.h * .35, s.w * .6); v.addColorStop(0, 'rgba(62,122,214,.20)'); v.addColorStop(1, 'rgba(62,122,214,0)'); g.fillStyle = v; g.fillRect(0, 0, s.w, s.h);
    };
    s.text = (t, x, y, a = 1, o = {}) => { g.font = `${o.weight || 500} ${o.size || 13}px ${FONT}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.fillStyle = rgba(o.color || C.text, a); if (o.back) { g.save(); g.shadowColor = '#081320'; g.shadowBlur = 8; g.fillText(t, x, y); g.restore(); } g.fillText(t, x, y); };
    s.glow = (x, y, r, c, a = 1) => { if (a <= 0 || r <= 0) return; g.save(); g.globalCompositeOperation = 'lighter'; const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, rgba(c, .9 * a)); b.addColorStop(.25, rgba(c, .32 * a)); b.addColorStop(1, rgba(c, 0)); g.fillStyle = b; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore(); };
    s.dot = (x, y, r, c, a = 1) => { g.fillStyle = rgba(c, a); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    /* A moving light with a tapering tail along any path function f(0..1). */
    s.comet = (f, p, c, o = {}) => {
      const n = 22, len = o.len || .3, w = o.w || 2.6; g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < n; k++) { const a = clamp(p - len * (1 - k / n)), b = clamp(p - len * (1 - (k + 1) / n)); if (b <= a) continue; const A = f(a), B = f(b); g.strokeStyle = rgba(c, (k / n) ** 2 * (o.a ?? 1)); g.lineWidth = w * (k / n); g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.stroke(); }
      g.restore(); const [x, y] = f(clamp(p)); s.glow(x, y, w * 7, c, o.a ?? 1); s.dot(x, y, w * .95, '255,255,255', o.a ?? 1);
    };
    return s;
  }


  /* ---------- a small 3D kit ---------- */
  function world(s) {
    const g = s.g; let yaw = -.35, pt = .55, sc = 60, ox = 0, oy = 0, items = [];
    const k = {
      cam(o) { yaw = o.yaw; pt = o.pitch; sc = o.sc; ox = o.x; oy = o.y; k.sc = sc; },
      P(x, y, z) { const X = x * Math.cos(yaw) - z * Math.sin(yaw), Z = x * Math.sin(yaw) + z * Math.cos(yaw); return [ox + X * sc, oy + Z * Math.sin(pt) * sc - y * Math.cos(pt) * sc]; },
      poly(pts, fill, stroke, w = 1) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } },
      box(x, z, w, d, h, y0, c, a = 1, lit = 0) {
        const q = (i, j, y) => k.P(x + i * w / 2, y, z + j * d / 2), t = y0 + h, side = Math.sin(yaw) < 0 ? -1 : 1, e = rgba(mix(c, '255,255,255', .25), a * (.5 + .5 * lit)), f = (m, al) => rgba(mix('10,24,38', c, m), al * a);
        k.poly([q(side, -1, y0), q(side, 1, y0), q(side, 1, t), q(side, -1, t)], f(.2 + .3 * lit, .97), e); k.poly([q(-1, 1, y0), q(1, 1, y0), q(1, 1, t), q(-1, 1, t)], f(.32 + .34 * lit, .97), e); k.poly([q(-1, -1, t), q(1, -1, t), q(1, 1, t), q(-1, 1, t)], f(.5 + .4 * lit, .98), e);
      },
      ring(x, y, z, r, c, a, w = 1.5, a0 = 0, a1 = TAU) { if (a <= 0) return; g.strokeStyle = rgba(c, a); g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 48; i++) { const t = lerp(a0, a1, i / 48), p = k.P(x + r * Math.cos(t), y, z + r * Math.sin(t)); i ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); },
      way(pts) { const L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2])), T = L.reduce((a, b) => a + b, 0); return t => { let d = clamp(t) * T, i = 0; while (i < L.length - 1 && d > L[i]) d -= L[i++]; const m = L[i] ? d / L[i] : 0, A = pts[i], B = pts[i + 1]; return k.P(lerp(A[0], B[0], m), lerp(A[1], B[1], m), lerp(A[2], B[2], m)); }; },
      arc(A, B, lift) { return t => { const m = clamp(t); return k.P(lerp(A[0], B[0], m), lerp(A[1], B[1], m) + Math.sin(Math.PI * m) * lift, lerp(A[2], B[2], m)); }; },
      trail(f, c, a, w = 1.4, to = 1, dash) { if (a <= 0 || to <= 0) return; g.strokeStyle = rgba(c, a); g.lineWidth = w; if (dash) g.setLineDash(dash); g.beginPath(); for (let i = 0; i <= 60; i++) { const p = f(i / 60 * to); i ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); g.setLineDash([]); },
      flow(f, c, a, amb, n = 3, speed = .22, seed = 0) { if (a <= .02) return; for (let i = 0; i < n; i++) { const p = (amb * speed + i / n + seed) % 1, [x, y] = f(p), v = a * Math.sin(Math.PI * p) ** .4; s.glow(x, y, 9, c, .6 * v); s.dot(x, y, 1.7, '255,255,255', .95 * v); } },
      floor(x0, x1, z0, z1) { g.lineWidth = 1; g.strokeStyle = rgba(C.blue, .10); for (let x = x0; x <= x1; x++) { g.beginPath(); g.moveTo(...k.P(x, 0, z0)); g.lineTo(...k.P(x, 0, z1)); g.stroke(); } for (let z = z0; z <= z1; z++) { g.beginPath(); g.moveTo(...k.P(x0, 0, z)); g.lineTo(...k.P(x1, 0, z)); g.stroke(); } },
      add(x, z, f) { items.push([x * Math.sin(yaw) + z * Math.cos(yaw), f]); }, flush() { items.sort((a, b) => a[0] - b[0]).forEach(i => i[1]()); items = []; },
      tag(t, [x, y], c, a, o = {}) { if (a <= .02) return; const z = o.size || 14; g.font = `600 ${z}px ${FONT}`; const w = Math.max(g.measureText(t).width, o.sub ? g.measureText(o.sub).width * .86 : 0) + z * 1.5, h = o.sub ? z * 2.9 : z * 1.95, X = clamp(x, w / 2 + 6, s.w - w / 2 - 6); g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(9,22,35,.92)'; g.strokeStyle = rgba(c, .85); g.lineWidth = 1.2; g.shadowColor = rgba(c, .5 * (o.on || 0)); g.shadowBlur = 20 * (o.on || 0); g.beginPath(); g.roundRect(X - w / 2, y - h / 2, w, h, 7); g.fill(); g.shadowBlur = 0; g.stroke(); g.restore(); s.text(t, X, y - (o.sub ? z * .62 : 0), a, { size: z, weight: 600 }); if (o.sub) s.text(o.sub, X, y + z * .68, a * .8, { size: z * .86 }); }
    };
    k.tower = (x, z, c, a, bad, amb) => { const b = k.P(x, 0, z), t = k.P(x, 1.05, z); g.strokeStyle = rgba(c, .85 * a); g.lineWidth = 2; g.beginPath(); g.moveTo(...b); g.lineTo(...t); g.stroke(); g.lineWidth = 1; [-.2, .2].forEach(d => { g.beginPath(); g.moveTo(...k.P(x + d, 0, z + d / 2)); g.lineTo(...k.P(x, .72, z)); g.stroke(); }); s.glow(...t, 15 + 10 * bad, c, (.75 + .25 * Math.sin(amb * 5) * bad) * a); s.dot(...t, 2.6, '255,255,255', a); };
    return k;
  }

  /* ---------- Autonet Arena ---------- */
  const ar = $('#arena');
  if (ar) {
    const s = stage(ar, w => w < 600 ? 385 : Math.min(560, w * .5)), g = s.g, k = world(s);
    const core = [2.7, 0], cran = [[0, -1.7], [.2, .25], [0, 2.1]], gnb = [[-2.5, -2.6], [-3.1, -1.1], [-3.3, .45], [-2.8, 1.95], [-1.8, 3.2]], up = [0, 0, 1, 2, 2], bad = 2, key = [5.5, 1.7], eng = [-5.7, .9], ai = [.1, 3.45, -.4];
    const ch = [
      { name: 'A live network', say: 'A 5G network runs in Docker: a core, radio sites and simulated devices, all passing traffic.', d: 4.4 },
      { name: 'Break it', say: 'The fault engine breaks something on purpose. What it did is sealed in an answer key the AI never sees.', d: 5 },
      { name: 'Detect', say: 'Only live telemetry can raise the alarm. Detectors spot the change and open an incident.', d: 4.6 },
      { name: 'Diagnose', say: 'An AI harness investigates with ten read-only tools. It can look, but it cannot change anything.', d: 5.2 },
      { name: 'Fix', say: 'The proposed fix waits for approval, or runs automatically, depending on the autonomy level.', d: 4.8 },
      { name: 'Verify', say: 'Live telemetry confirms whether the network really recovered.', d: 4.2 },
      { name: 'Score', say: 'The answer key opens, and the harness is scored on detecting, diagnosing and fixing the fault.', d: 5 }];
    const f = film(ar, () => ch, ({ i, u, amb }) => {
      s.clear(); const sm = s.w < 600, z = sm ? 12 : 14.5, H = i === 0 ? 1 : i === 1 ? 1 - seg(u, .42, .5) : i < 4 ? 0 : i === 4 ? seg(u, .74, .92) : 1, gone = 1 - seg(u, .92, 1);
      k.cam({ yaw: -.30 + .09 * Math.sin(amb * .15), pitch: sm ? .72 : .52, sc: s.w / (sm ? 13.2 : 14.6), x: s.w * .5, y: s.h * (sm ? .63 : .64) }); k.floor(-7, 7, -4, 4);
      const G = gnb.map(p => [p[0], 1.05, p[1]]), path = n => k.way([[gnb[n][0], .06, gnb[n][1]], [cran[up[n]][0], .06, cran[up[n]][1]], [core[0], .06, core[1]]]), A = k.P(...ai), badTop = k.P(...G[bad]), badFoot = k.P(gnb[bad][0], 0, gnb[bad][1]);
      gnb.forEach((p, n) => { const h = n === bad ? H : 1, c = n === bad ? mix(C.amber, C.ice, H) : C.ice; k.trail(path(n), c, .18 + .22 * h); k.ring(p[0], .02, p[1], .62, c, .5 + .4 * (1 - h)); k.flow(path(n), C.ice, h, amb, 3, .17, hash(n)); });
      for (let q = 0; q < 32; q++) { const n = q % 5, a = hash(q) * TAU + amb * (.08 + hash(q * 3) * .1), r = .34 + .7 * hash(q * 7), h = n === bad ? H : 1, p = k.P(gnb[n][0] + r * Math.cos(a), .05, gnb[n][1] + r * Math.sin(a)); s.dot(p[0], p[1], 1.9, mix(C.amber, C.green, h), .35 + .55 * h); }
      /* sealed key: travels round the front of the network, away from the harness */
      const seal = k.way([[eng[0], .06, eng[1]], [eng[0] + .9, .06, 3.75], [key[0], .06, 3.1], [key[0], .06, key[1]]]), sealed = i > 1 ? 1 : i === 1 ? seg(u, .5, .88) : 0, open = i === 6 ? seg(u, .12, .34) : 0; k.trail(seal, C.amber, .45, 1.4, sealed, [5, 5]); if (i === 1 && sealed > 0 && sealed < 1) s.comet(seal, sealed, C.amber, { w: 3.2, len: .16 });
      gnb.forEach((p, n) => k.add(p[0], p[1], () => k.tower(p[0], p[1], n === bad ? mix(C.amber, C.ice, H) : C.ice, 1, n === bad ? 1 - H : 0, amb)));
      cran.forEach((p, n) => k.add(p[0], p[1], () => k.box(p[0], p[1], .85, .62, .36, 0, C.blue, 1, n === 1 ? .2 + .3 * H : .5)));
      k.add(...core, () => { for (let q = 0; q < 3; q++) k.box(core[0], core[1], 1.5, 1.25, .3, q * .46, mix(C.blue, C.ice, .35), 1, .35 + .2 * Math.sin(amb * 1.6 + q)); });
      k.add(...eng, () => { const on = i === 1 ? 1 - seg(u, .5, .7) : 0; k.box(eng[0], eng[1], .9, .7, .5, 0, C.amber, .55 + .45 * (i <= 1 ? 1 : .2), .25 + .6 * on); });
      k.add(...key, () => { k.box(key[0], key[1], 1, .75, .5, 0, C.amber, .5 + .5 * sealed, .2 + .5 * open); if (sealed > .95 || i > 1) k.box(key[0], key[1] - .5 * open, 1.06, .8, .12, .5 + .55 * open, C.amber, 1, .5); }); k.flush();
      if (H < 1) for (let q = 0; q < 2; q++) { const p = (amb * .5 + q / 2) % 1; k.ring(gnb[bad][0], .03, gnb[bad][1], .4 + p * 1.5, C.amber, (1 - p) * .8 * (1 - H)); }
      if (i === 1) { const b = k.arc([eng[0], .5, eng[1]], G[bad], 2.1), p = seg(u, .14, .42); if (p > 0 && p < 1) s.comet(b, p, C.amber, { w: 4.4, len: .6 }); const e = seg(u, .4, .62, out); if (e > 0 && e < 1) s.glow(...badTop, 120 * e, C.amber, 1 - e); }
      /* the harness, always above the network */
      const aw = i < 2 ? .28 : i === 2 ? lerp(.28, 1, seg(u, .55, .8)) : 1; { const r = sm ? 17 : 27; s.glow(...A, r * 3.4, C.ice, .42 * aw); for (let q = 0; q < 3; q++) { g.strokeStyle = rgba(C.ice, (.75 - q * .18) * aw); g.lineWidth = 1.5; g.beginPath(); g.ellipse(A[0], A[1], r, r * (.36 + .2 * q), amb * (.5 + q * .23) * (q % 2 ? -1 : 1), 0, TAU); g.stroke(); } s.dot(...A, 4.2, '255,255,255', aw); }
      if (i === 2) { gnb.concat([core]).forEach((p, n) => { const F = k.arc([p[0], n === 5 ? 1.3 : 1.05, p[1]], [ai[0], ai[1] - .25, ai[2]], .35), c = n === bad ? C.amber : C.ice; k.trail(F, c, .3 * seg(u, .08, .3) * gone, 1); k.flow(F, c, seg(u, .12, .35) * gone, amb, n === bad ? 5 : 3, .32, hash(n * 5)); }); k.tag('Incident opened', [A[0], A[1] - (sm ? 46 : 60)], C.amber, seg(u, .62, .78), { size: z, on: 1 }); }
      if (i === 3) {
        const N = 10, T = seg(u, .08, .74, x => x) * N, spots = [core, cran[0], gnb[1], cran[2], gnb[3], cran[1], gnb[4], gnb[bad], cran[1], gnb[bad]]; for (let q = 0; q < N; q++) { const a = -Math.PI / 2 + q / N * TAU, rr = sm ? 33 : 48, x = A[0] + rr * Math.cos(a), y = A[1] + rr * .8 * Math.sin(a), on = clamp(T - q); s.dot(x, y, 3 + 1.5 * on * (1 - clamp(T - q - 1)), on ? C.ice : C.dim, .5 + .5 * on); if (on && on < 1) s.glow(x, y, 16, C.ice, Math.sin(Math.PI * on)); }
        const q = Math.min(N - 1, Math.floor(T)), v = clamp(T - q), sp = spots[q]; if (T < N) { const F = k.arc([ai[0], ai[1] - .2, ai[2]], [sp[0], .7, sp[1]], .15), hot = sp === gnb[bad] ? C.amber : C.ice; k.trail(F, hot, .6 * Math.sin(Math.PI * v), 1.5); s.comet(F, ease(clamp(v * 1.7)), hot, { w: 2.6, len: .4, a: 1 - seg(v, .75, 1) }); k.ring(sp[0], .05, sp[1], .5 + .4 * v, hot, 1 - v, 2); }
        const d = seg(u, .74, .88); if (d) { k.trail(k.arc([ai[0], ai[1] - .2, ai[2]], G[bad], .2), C.amber, .9 * d * gone, 2, d); k.tag('Likely cause found', [badTop[0] + (sm ? 8 : 0), badTop[1] - 34], C.amber, d * gone, { size: z, on: 1 }); }
      }
      if (i === 4) { const ok = seg(u, .3, .46), F = k.arc([ai[0], ai[1] - .2, ai[2]], G[bad], .35), mid = F(.42), r = sm ? 18 : 24; k.trail(F, C.ice, .4 * gone, 1.2); const p = u < .46 ? seg(u, .04, .26) * .42 : lerp(.42, 1, seg(u, .48, .72)); s.comet(F, p, u > .46 ? C.green : C.ice, { w: 3.6, len: .34, a: 1 - seg(u, .72, .8) }); for (let q = 0; q < 4; q++) { const gap = .5 * (1 - ok), a0 = q * TAU / 4 + (1 - ok) * 2.2 + gap / 2; g.strokeStyle = rgba(mix(C.amber, C.green, ok), gone); g.lineWidth = 3; g.beginPath(); g.arc(mid[0], mid[1], r, a0, a0 + TAU / 4 - gap); g.stroke(); } k.tag(ok > .6 ? 'Fix allowed' : 'Approval or autonomy level', [mid[0] - (sm ? 60 : 120), mid[1] + (sm ? 40 : -42)], mix(C.amber, C.green, ok), seg(u, .1, .24) * gone, { size: z }); const e = seg(u, .7, .95, out); if (e > 0 && e < 1) s.glow(...badFoot, 130 * e, C.green, 1 - e); }
      if (i === 5) { gnb.concat([core]).forEach((p, n) => { const F = k.arc([p[0], 1, p[1]], [ai[0], ai[1] - .25, ai[2]], .35); k.trail(F, C.green, .28 * seg(u, .05, .3) * gone, 1); k.flow(F, C.green, seg(u, .1, .35) * gone, amb, 3, .34, hash(n * 5)); }); const e = seg(u, .45, .9, out); k.ring(-.5, .04, .3, 5.2 * e, C.green, .8 * (1 - e), 2.5); k.tag('Recovery confirmed', [A[0], A[1] - (sm ? 46 : 60)], C.green, seg(u, .5, .68) * gone, { size: z, on: 1 }); }
      if (i === 6) {
        const W = sm ? 148 : 200, X = sm ? s.w - W - 10 : s.w * .80 - W / 2, Y = sm ? 16 : 44, row = sm ? 25 : 32, e = seg(u, .2, .42, out), K = k.P(key[0], 1.1, key[1]), T2 = [X + W / 2, Y + row * 4 + 14], line = (a, b, b2) => p => [lerp(a[0], b[0], p), lerp(a[1], b[1], p) - Math.sin(Math.PI * p) * b2];
        s.comet(line(K, T2, 0), seg(u, .28, .5), C.amber, { w: 3.4, len: .5, a: 1 - seg(u, .5, .58) }); s.comet(line(A, [X, Y + row * 2], 22), seg(u, .28, .5), C.ice, { w: 3.4, len: .5, a: 1 - seg(u, .5, .58) });
        g.save(); g.globalAlpha = e; g.fillStyle = 'rgba(9,22,35,.95)'; g.strokeStyle = rgba(C.ice, .7); g.beginPath(); g.roundRect(X, Y + 14 * (1 - e), W, row * 4 + 12, 9); g.fill(); g.stroke(); g.restore(); s.text('Scorecard', X + 16, Y + row * .62, e, { align: 'left', size: z, weight: 600 });
        ['Detect', 'Diagnose', 'Fix'].forEach((t, q) => { const y = Y + row * (1.62 + q), v = seg(u, .5 + q * .1, .6 + q * .1, out), x = X + W - 24; s.text(t, X + 16, y, e, { align: 'left', size: z }); g.strokeStyle = rgba(C.green, v); g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 7, y); if (v > .4) g.lineTo(x - 2, y + 5); if (v > .7) g.lineTo(x + 8, y - 6); g.stroke(); s.glow(x, y, 22, C.green, Math.sin(Math.PI * v)); }); g.lineCap = 'butt';
      }
      const L = (t, p, a = .9, c) => s.text(t, p[0], p[1], a, { size: z, weight: 600, back: 1, color: c });
      L('Fault engine', k.P(eng[0] + (sm ? .6 : 0), 0, eng[1] + .85).map((v, q) => q ? v + 12 : Math.max(v, sm ? 42 : 0)), i <= 1 ? 1 : .6); L(sm ? 'Answer key' : i > 5 ? 'Answer key' : 'Sealed answer key', k.P(key[0] - (sm ? .4 : 0), 0, key[1] + .85).map((v, q) => q ? v + 12 : Math.min(v, s.w - (sm ? 40 : 70))), i >= 1 ? 1 : .6); L('AI harness', [A[0] + (sm ? 68 : 102), A[1]], .4 + .6 * aw); L('5G core', k.P(core[0], 1.65, core[1]).map((v, q) => q ? v - 12 : v), .9);
    }); s.onfit(f.render);
  }

  /* ---------- RunLedger ---------- */
  const rl = $('#ledger');
  if (rl) {
    const s = stage(rl, w => w < 600 ? 385 : Math.min(540, w * .48)), g = s.g, k = world(s);
    const ag = [[-5.1, -2], [-5.1, -.5], [-5.1, 1]], solo = [-3.6, 3.3], gx = -1, gz = -.5, host = [4.9, -1.9], loc = [4.9, .5], led = [1.7, 2.9];
    const ch = [
      { name: 'One gateway', say: 'Agents send their model calls through one OpenAI-compatible gateway.', d: 4.4 },
      { name: 'Route', say: 'The gateway routes each call to a hosted or a local model.', d: 4.2 },
      { name: 'Record', say: 'Every call leaves a record: what it cost, who owns it and how it ended.', d: 5 },
      { name: 'Enforce', say: 'A call that breaks a budget or policy is stopped at the gateway, and that is recorded too.', d: 4.8 },
      { name: 'Or stand beside', say: 'It can also sit beside an agent, collecting telemetry without touching live traffic.', d: 4.8 },
      { name: 'Answers', say: 'Then you can ask what it cost, who owns it, whether it was allowed and whether it worked.', d: 5 }];
    const cols = [[-1.75, .9], [-.55, .75], [.55, .6], [1.5, .55]], cc = [C.ice, C.violet, C.gold, C.green];
    const f = film(rl, () => ch, ({ i, u, amb }) => {
      s.clear(); const sm = s.w < 600, z = sm ? 12 : 14.5, on = n => i === n ? seg(u, 0, .25) : i > n ? 1 : 0, gone = 1 - seg(u, .93, 1);
      k.cam({ yaw: -.26 + .08 * Math.sin(amb * .17), pitch: sm ? .74 : .56, sc: s.w / (sm ? 13 : 14.4), x: s.w * .5, y: s.h * (sm ? .5 : .50) }); k.floor(-7, 7, -4, 5);
      const inn = ag.map(p => k.way([[p[0], .35, p[1]], [-2.7, .5, p[1]], [gx, .7, gz]])), outw = [host, loc].map(p => k.way([[gx, .7, gz], [2, .5, p[1]], [p[0], .35, p[1]]])), drop = k.way([[gx, .7, gz], [gx, .1, 1.6], [led[0] - 1.9, .2, led[1]]]), tele = k.way([[solo[0], .35, solo[1]], [led[0] - 2, .25, led[1] + .4]]), own = k.arc([solo[0], .4, solo[1]], [host[0], .7, host[1]], 3);
      const focus = i === 5 ? .45 : 1;
      inn.forEach((F, n) => { k.trail(F, C.ice, .28 * focus); k.flow(F, C.ice, focus, amb, 4, .3, hash(n + 2)); }); outw.forEach((F, n) => { k.trail(F, n ? C.green : C.ice, (.12 + .22 * on(1)) * focus); k.flow(F, n ? C.green : C.ice, on(1) * focus, amb, 4, .28, hash(n + 8)); });
      k.trail(drop, C.violet, .4 * on(2) * focus, 1.5, on(2)); k.flow(drop, C.violet, on(2) * focus, amb, 4, .34);
      const a4 = on(4); k.trail(tele, C.gold, .7 * a4 * focus, 1.5, a4, [5, 5]); k.flow(tele, C.gold, a4 * focus, amb, 4, .3); if (i === 4) { k.trail(own, C.dim, .55 * a4 * gone, 1.2); k.flow(own, C.ice, a4 * gone, amb, 4, .24); }
      const rows = i < 2 ? 0 : i === 2 ? seg(u, .25, .92, x => x) * 5 : i === 3 ? 5 + seg(u, .68, .84) : 6 + (i === 4 ? seg(u, .5, .7) : 1), rise = i === 5 ? seg(u, .14, .55, out) : 0;
      ag.forEach((p, n) => k.add(p[0], p[1], () => k.box(p[0], p[1], .8, .7, .5, 0, C.ice, focus, .25 + .2 * Math.sin(amb * 2 + n))));
      k.add(...solo, () => k.box(solo[0], solo[1], .8, .7, .5, 0, C.gold, .3 + .7 * a4 * focus, .5 * a4));
      k.add(...host, () => { for (let q = 0; q < 3; q++) k.box(host[0], host[1], 1.4, 1, .26, q * .4, C.blue, focus, .25 + .35 * on(1)); }); k.add(...loc, () => { k.box(loc[0], loc[1], 1.4, 1, .3, 0, C.green, focus, .2 + .4 * on(1)); });
      k.add(led[0], led[1], () => {
        k.box(led[0], led[1], 4.6, 2.1, .18, 0, C.violet, .4 + .6 * on(2), .12 + .1 * rise);
        for (let r = 0; r < 7; r++) { const e = clamp(rows - r); if (!e) continue; const zz = led[1] - .78 + r * .26, blocked = r === 5; cols.forEach(([x, w], c) => { const q = (a, b) => k.P(led[0] + x + a * w, .2, zz + b), v = clamp(e * 4 - c); k.poly([q(0, -.07), q(v, -.07), q(v, .07), q(0, .07)], rgba(blocked && c >= 2 ? C.amber : cc[c], (.5 + .4 * (1 - rise)) * (e < 1 ? 1 : .85))); }); if (e < 1) s.glow(...k.P(led[0], .2, zz), 40, C.violet, .5 * Math.sin(Math.PI * e)); }
        if (rise) cols.forEach(([x, w], c) => k.box(led[0] + x + w / 2, led[1], .62, .62, (1.1 + (c % 2) * .55) * rise, .2, cc[c], .95, .45));
      });
      k.add(gx, gz, () => { for (let q = 0; q < 2; q++) { const r = 1.12 + q * .16; g.strokeStyle = rgba(q ? C.blue : C.ice, q ? .6 : .95); g.lineWidth = q ? 1.5 : 3; g.beginPath(); for (let a = 0; a <= 60; a++) { const t = a / 60 * TAU, p = k.P(gx, .95 + r * Math.cos(t), gz + r * Math.sin(t)); a ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); } const t = amb * 1.2; s.glow(...k.P(gx, .95 + 1.12 * Math.cos(t), gz + 1.12 * Math.sin(t)), 20, C.ice, .9); s.glow(...k.P(gx, .95, gz), 60, C.blue, .35); }); k.flush();
      if (i === 3) { const F = inn[0], p = seg(u, .06, .36) * .97, hit = seg(u, .36, .5, out), back = t => F(lerp(.97, .62, t)); if (u < .38) s.comet(F, p, C.amber, { w: 4.4, len: .4 }); else { s.comet(back, seg(u, .38, .62, out), C.amber, { w: 3.4, len: .5, a: 1 - seg(u, .56, .68) }); } const c = k.P(gx, .95, gz); if (hit > 0 && hit < 1) s.glow(...c, 110 * hit, C.amber, 1 - hit); g.strokeStyle = rgba(C.amber, seg(u, .36, .42) * (1 - seg(u, .7, .85))); g.lineWidth = 4; g.beginPath(); for (let a = 0; a <= 60; a++) { const t = a / 60 * TAU, q = k.P(gx, .95 + 1.12 * Math.cos(t), gz + 1.12 * Math.sin(t)); a ? g.lineTo(...q) : g.moveTo(...q); } g.stroke(); s.comet(drop, seg(u, .5, .72), C.amber, { w: 3, len: .4, a: 1 - seg(u, .72, .8) }); k.tag('Not allowed', [c[0], c[1] - (sm ? 52 : 104)], C.amber, seg(u, .38, .46) * (1 - seg(u, .84, .95)), { size: z, on: 1 }); }
      const L = (t, p, a = .9) => s.text(t, p[0], p[1], a, { size: z, weight: 600, back: 1 }), below = (x, zz, d = 13) => { const p = k.P(x, 0, zz); return [p[0], p[1] + d]; };
      L('AI agents', below(ag[2][0] + (sm ? .5 : 0), ag[2][1] + .7), focus); L('Gateway', (p => [p[0], p[1] - 14])(k.P(gx, 2.25, gz)), i === 3 && u > .36 && u < .95 ? 0 : focus); L(sm ? 'Hosted' : 'Hosted models', (p => [p[0] - (sm ? 6 : 0), p[1] - 20])(k.P(host[0], 1.1, host[1] - .5)), (.5 + .5 * on(1)) * focus); L(sm ? 'Local' : 'Local models', below(loc[0], loc[1] + .75), (.5 + .5 * on(1)) * focus);
      L(sm ? 'Ledger' : 'Control plane', below(led[0] + (sm ? 0 : .3), led[1] + 1.25), .45 + .55 * on(2)); L(sm ? 'Own path' : 'Agent on its own path', below(solo[0] + (sm ? .6 : 0), solo[1] + .75), (.2 + .8 * a4) * focus);
      if (rise) ['What it cost', 'Who owns it', 'Was it allowed', 'Did it work'].forEach((t, c) => { const [x, w] = cols[c], p = k.P(led[0] + x + w / 2, .2 + (1.1 + (c % 2) * .55) * rise, led[1]); k.tag(sm ? ['Cost', 'Owner', 'Allowed', 'Worked'][c] : t, [p[0] + (sm ? (c - 1.5) * 8 : (c - 1.5) * 22), p[1] - (sm ? 20 : 26) - (c % 2 ? (sm ? 14 : 22) : 0)], cc[c], seg(u, .3 + c * .07, .5 + c * .07), { size: z }); });
    }); s.onfit(f.render);
  }

  /* ---------- homelab: the two machines ---------- */
  const lab = $('#lab3d');
  if (lab) {
    const s = stage(lab, w => w < 560 ? 330 : Math.min(460, w * .74)), g = s.g, k = world(s); s.plain = true;
    const ch = [
      { name: 'Laptop', say: 'The laptop runs the agents and creative tools, and holds the GPU.', d: 4.4 },
      { name: 'Server', say: 'An always-on server runs the gateway and collects telemetry.', d: 4.2 },
      { name: 'Models', say: 'Calls go out to hosted models, or back to the laptop GPU.', d: 4.8 },
      { name: 'Ledger', say: 'The gateway records tokens and cost for every call it handles.', d: 4.6 }], LP = [-2.2, .9], SV = [2.3, .9], CL = [.5, 2.35, -2.2];
    const f = film(lab, () => ch, ({ i, u, amb }) => {
      s.clear(); const sm = s.w < 560, z = sm ? 12.5 : 14.5, on = n => i === n ? seg(u, 0, .3) : i > n ? 1 : 0, hot = n => i === n ? seg(u, 0, .3) : i === n + 1 ? 1 - seg(u, 0, .3) : 0;
      k.cam({ yaw: -.42 + .13 * Math.sin(amb * .2), pitch: .5, sc: s.w / 9.4, x: s.w * .5, y: s.h * .67 }); s.glow(...k.P(0, 0, 0), s.w * .52, C.blue, .26); for (const r of [1.6, 3, 4.4]) k.ring(0, 0, .4, r, C.blue, .22 - r * .03, 1);
      const call = k.arc([LP[0] + .9, .35, LP[1] - .2], [SV[0] - .6, 1.15, SV[1]], .55), tel = k.arc([LP[0] + .9, .15, LP[1] + .6], [SV[0] - .6, .35, SV[1] + .3], .05), upw = k.arc([SV[0], 1.9, SV[1]], CL, .25), back = k.way([[SV[0] - .2, .06, SV[1] + .8], [SV[0] - .2, .06, 2.7], [LP[0], .06, 2.7], [LP[0], .1, LP[1] + .7]]);
      k.trail(call, C.green, .5 * on(1), 1.6, on(1)); k.flow(call, C.green, on(1), amb, 4, .3); k.trail(tel, C.violet, .55 * on(1), 1.4, on(1), [5, 5]); k.flow(tel, C.violet, on(1), amb, 3, .26, .4); k.trail(upw, C.green, .5 * on(2), 1.6, on(2)); k.flow(upw, C.green, on(2), amb, 4, .34); k.trail(back, C.green, .5 * on(2), 1.6, on(2)); k.flow(back, C.green, on(2), amb, 5, .22);
      k.add(...LP, () => {
        const [x, zz] = LP, q = (a, y, b) => k.P(x + a, y, zz + b); k.box(x, zz, 2.5, 1.65, .12, 0, C.blue, 1, .25 + .25 * hot(0));
        for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) k.poly([q(-1 + c * .2, .125, -.45 + r * .17), q(-.85 + c * .2, .125, -.45 + r * .17), q(-.85 + c * .2, .125, -.33 + r * .17), q(-1 + c * .2, .125, -.33 + r * .17)], rgba(C.ice, .16 + .22 * Math.max(0, Math.sin(amb * 1.6 + c * .7 + r * 1.9)) * (.4 + .6 * on(0))));
        const sc = (a, v) => q(a, .12 + v * 1.62, -.82 - v * .34); k.poly([sc(-1.25, 0), sc(1.25, 0), sc(1.25, 1), sc(-1.25, 1)], 'rgba(13,34,56,.98)', rgba(C.ice, .85), 1.5);
        for (let r = 0; r < 5; r++) { const y = .84 - r * .16, w = [1.5, 1.05, 1.75, .8, 1.3][r] * clamp((amb * .9 - r * .35) % 5.5); k.poly([sc(-1.05, y), sc(-1.05 + w, y), sc(-1.05 + w, y - .05), sc(-1.05, y - .05)], rgba([C.green, C.ice, C.ice, C.gold, C.violet][r], .85)); }
        const gp = .5 + .5 * Math.sin(amb * 2.4), G = Math.max(hot(0), hot(2)); k.box(x + .75, zz + .5, .5, .42, .1, .12, C.green, 1, .4 + .5 * G); s.glow(...q(.75, .25, .5), 22 + 30 * G, C.green, (.35 + .4 * gp) * (.4 + .6 * G));
      });
      k.add(...SV, () => { for (let r = 0; r < 4; r++) { k.box(SV[0], SV[1], 1.3, 1.1, .38, r * .46, C.blue, 1, .22 + .4 * hot(1) + (r === 2 ? .3 * hot(3) : 0)); for (let l = 0; l < 4; l++) { const p = k.P(SV[0] - .45 + l * .16, r * .46 + .2, SV[1] + .56); s.dot(p[0], p[1], 1.7, l === 0 ? C.green : C.ice, .35 + .65 * Math.max(0, Math.sin(amb * (2 + l) + r * 2 + l))); } } }); k.flush();
      for (let r = 0; r < 3; r++) { const y = CL[1] + r * .3, a = (.35 + .65 * on(2)), q = (a1, b) => k.P(CL[0] + a1 * (1.15 - r * .16), y, CL[2] + b * (.75 - r * .1)); k.poly([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], rgba(mix('13,34,56', C.ice, .18 + .16 * hot(2)), .8 * a), rgba(C.ice, .7 * a), 1.2); }
      s.glow(...k.P(CL[0], CL[1] + .3, CL[2]), 70, C.ice, .35 * on(2));
      if (i === 3) { for (let r = 0; r < 4; r++) { const e = seg(u, .12 + r * .13, .3 + r * .13, out), b = k.P(SV[0], 1.25, SV[1] + .6), w = sm ? 100 : 132, x = Math.min(b[0] + (sm ? 8 : 26), s.w - w - 8), y = b[1] - 8 + r * 25 - 60 + 18 * (1 - e); g.save(); g.globalAlpha = e; g.fillStyle = 'rgba(9,22,35,.95)'; g.strokeStyle = rgba(C.ice, .5); g.beginPath(); g.roundRect(x, y, w, 20, 5); g.fill(); g.stroke(); [[10, .22, C.violet], [w * .38, .25, C.ice], [w * .74, .16, C.gold]].forEach(([dx, ww, c]) => { g.fillStyle = rgba(c, .9); g.beginPath(); g.roundRect(x + dx, y + 7, w * ww, 6, 3); g.fill(); }); g.restore(); } }
      const L = (t, p, a) => s.text(t, p[0], p[1], a, { size: z, weight: 600, back: 1 }), bl = (x, zz) => { const p = k.P(x, 0, zz); return [p[0], p[1] + 16]; }; L('Laptop and GPU', bl(LP[0] - .3, LP[1] + 1), .6 + .4 * hot(0)); L('Always-on server', bl(SV[0] + .1, SV[1] + .9), .6 + .4 * Math.max(hot(1), hot(3))); L('Hosted models', (p => [p[0], p[1] - 22])(k.P(CL[0], CL[1] + .75, CL[2])), .4 + .6 * on(2));
    }); s.onfit(f.render);
  }

  /* ---------- homelab: play each path on the diagram ---------- */
  const wi = $('#wiring');
  if (wi) {
    const svg = $('svg.arch', wi), NS = 'http://www.w3.org/2000/svg', cards = $$('g.card', svg), R = cards.map(c => { const r = $('rect', c); return ['x', 'y', 'width', 'height'].map(a => +r.getAttribute(a)); });
    const join = y => `M286 ${y}H326Q336 ${y} 336 ${y < 258 ? y + 10 : y - 10}V${y < 258 ? 248 : 268}Q336 258 346 258H394`, loc = 'M884 273H932Q942 273 942 283V449Q942 459 952 459H994';
    const paths = [
      { name: 'The whole lab', cls: null, on: cards.map((c, n) => n), d: 4.2, say: 'The whole lab. Press a chapter to follow one kind of traffic.', r: [['M286 258H394', 'call', .1, .4], ['M884 246H994', 'call', .4, .7], ['M776 293V451', 'meter', .4, .7], ['M286 480H394', 'otel', .2, .5], ['M612 480H666', 'otel', .5, .7], ['M286 542H666', 'mcp', .25, .7], ['M286 646H994', 'host', .3, .85]] },
      { name: 'Model calls', cls: 'call', on: [0, 1, 2, 3, 4, 8, 9, 12, 14, 15], d: 7, say: 'Model calls: five clients on the laptop, plus Open WebUI, call LiteLLM. The gateway then sends each call to a hosted or a local model.', r: [[join(134), 'call', .04, .34], [join(196), 'call', .08, .36], ['M286 258H394', 'call', .12, .37], [join(320), 'call', .08, .36], [join(382), 'call', .04, .34], ['M504 181V221', 'call', .2, .36], ['M612 258H666', 'call', .4, .52], ['M884 246H994', 'call', .58, .78], [loc, 'call', .6, .9]] },
      { name: 'Usage records', cls: 'meter', on: [12, 13], d: 4.8, say: 'Usage records: the gateway writes tokens and cost for every call it handles. Local calls are priced at what the laptop costs to run.', r: [['M776 293V451', 'meter', .2, .5], ['M776 293V451', 'meter', .35, .65], ['M776 293V451', 'meter', .5, .8]] },
      { name: 'OpenTelemetry', cls: 'otel', on: [5, 10, 11, 13], d: 5.4, say: 'OpenTelemetry: Claude Code and OpenClaw reach Claude on their own. They report to a collector, which forwards to RunLedger.', r: [['M286 480H394', 'otel', .12, .45], ['M504 425V451', 'otel', .25, .45], ['M612 480H666', 'otel', .55, .78]] },
      { name: 'MCP', cls: 'mcp', on: [6, 13], d: 4.8, say: 'MCP: Claude Desktop reports straight to the RunLedger API.', r: [['M286 542H666', 'mcp', .15, .6], ['M286 542H666', 'mcp', .35, .8]] },
      { name: 'Local GPU work', cls: 'host', on: [7, 15, 16], d: 5, say: 'Local GPU work: ComfyUI and Ollama share the same laptop GPU and its 16 GB of memory.', r: [['M286 646H994', 'host', .12, .65], ['M1120 494V609', 'host', .4, .65]] }];
    const col = { call: '#4fd0a0', meter: '#74aefc', otel: '#bd93f5', mcp: '#eebf55', host: '#b9c9d8' }, mk = (n, a) => { const e = document.createElementNS(NS, n); for (const q in a) e.setAttribute(q, a[q]); svg.append(e); return e; };
    paths.forEach(p => p.r = p.r.map(([d, c, a, b]) => { const l = mk('path', { d, fill: 'none', stroke: col[c], 'stroke-width': 5, 'stroke-linecap': 'round' }), len = l.getTotalLength(); return { l, len, a, b, h: mk('circle', { r: 17, fill: col[c], opacity: 0 }), o: mk('circle', { r: 6.5, fill: '#fff', opacity: 0 }) }; }));
    const others = $$('.ln,.lb', svg), full = { x: 640, y: 373, w: 1280 }, fit = (p, sm) => { if (!p.cls) return sm ? { ...full } : full; const b = p.on.map(n => R[n]), x0 = Math.min(...b.map(r => r[0])), x1 = Math.max(...b.map(r => r[0] + r[2])), y0 = Math.min(...b.map(r => r[1])), y1 = Math.max(...b.map(r => r[1] + r[3])), ar = sm ? 1.02 : 1280 / 746; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.min(1280, Math.max(sm ? 600 : 780, (x1 - x0) * 1.12, (y1 - y0) * 1.16 * ar)), x0, x1 }; };
    const f = film(wi, () => paths, ({ i, u }) => {
      const sm = wi.clientWidth < 600, ar = sm ? 1.02 : 1280 / 746, A = i ? fit(paths[i - 1], sm) : full, B = fit(paths[i], sm), p = seg(u, 0, .2), tight = (q, at) => { if (!sm || q.x0 === undefined || q.w <= 600) return q; return { w: 600, y: q.y, x: lerp(q.x0 + 280, q.x1 - 280, at) }; }, a = tight(A, 1), b = tight(B, seg(u, .25, .75)), back = i === paths.length - 1 ? seg(u, .86, 1) : 0; let c = { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p) }; c = { x: lerp(c.x, full.x, back), y: lerp(c.y, full.y, back), w: lerp(c.w, full.w, back) };
      const h = c.w / ar, keep = (v, half, hi) => half * 2 >= hi ? hi / 2 : clamp(v, half, hi - half), x = keep(c.x, c.w / 2, 1280), y = keep(c.y, h / 2, 746); svg.setAttribute('viewBox', `${x - c.w / 2} ${y - h / 2} ${c.w} ${h}`);
      const cur = paths[i], was = paths[Math.max(0, i - 1)], P = (q, n) => q.on.includes(n) ? 1 : .22; cards.forEach((g, n) => { g.style.opacity = lerp(lerp(P(was, n), P(cur, n), p), 1, back); }); const V = (q, e) => !q.cls || e.classList.contains(q.cls) ? 1 : .14; others.forEach(e => e.style.opacity = lerp(lerp(V(was, e), V(cur, e), p), 1, back));
      paths.forEach((q, n) => q.r.forEach(r => { const v = n === i ? seg(u, r.a, r.b) : 0, go = v > 0 && v < 1, tail = Math.min(r.len * v, 130); r.l.style.strokeDasharray = `${tail} ${r.len + 200}`; r.l.style.strokeDashoffset = -(r.len * v - tail); r.l.style.opacity = go ? .85 : 0; r.o.style.opacity = go ? 1 : 0; r.h.style.opacity = go ? .32 : 0; if (go) { const z = r.l.getPointAtLength(r.len * v); for (const e of [r.h, r.o]) { e.setAttribute('cx', z.x); e.setAttribute('cy', z.y); } } }));
      $$('.paths li').forEach((l, n) => l.classList.toggle('playing', n + 1 === i));
    });
    addEventListener('resize', f.render); $$('[data-path]').forEach(b => b.addEventListener('click', () => { wi.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); f.go(+b.dataset.path); }));
    addEventListener('beforeprint', () => { svg.setAttribute('viewBox', '0 0 1280 746'); [...cards, ...others].forEach(e => e.style.opacity = 1); });
  }

  /* ---------- small scenes for the other apps ---------- */
  const small = {
    pdf(s, g, t, k) { /* a page that is read, cleaned and redacted without leaving its frame */
      const cx = s.w / 2, cy = s.h / 2, W = 92, H = 120, scan = seg(t, .12, .52, x => x), e = seg(t, 0, .14, out); g.setLineDash([4, 6]); g.strokeStyle = rgba(C.ice, .4); g.lineWidth = 1.2; g.beginPath(); g.roundRect(cx - 128, cy - 74, 256, 148, 14); g.stroke(); g.setLineDash([]);
      [-1, 1].forEach(d => { const f = seg(t, .6, .82, out) * 72 * d; g.save(); g.translate(cx + f, cy); g.rotate(d * .05 * seg(t, .6, .82)); g.fillStyle = 'rgba(190,212,235,.22)'; g.strokeStyle = rgba(C.ice, .5); g.beginPath(); g.roundRect(-W / 2, -H / 2, W, H, 5); g.fill(); g.stroke(); g.restore(); });
      g.save(); g.globalAlpha = e; g.fillStyle = '#eaf1f8'; g.shadowColor = rgba(C.ice, .5); g.shadowBlur = 22; g.beginPath(); g.roundRect(cx - W / 2, cy - H / 2, W, H, 5); g.fill(); g.shadowBlur = 0; for (let r = 0; r < 8; r++) { const y = cy - 46 + r * 12.5, w = [66, 72, 58, 70, 64, 72, 50, 38][r], done = scan * 8 > r + .5; g.strokeStyle = g.fillStyle = done ? '#34516e' : '#a9bccd'; if (done) g.fillRect(cx - 36, y, w, 4.5); else { g.lineWidth = 1.6; g.beginPath(); for (let x = 0; x <= w; x += 3) g[x ? 'lineTo' : 'moveTo'](cx - 36 + x, y + 2 + Math.sin(x * .9 + r) * 2); g.stroke(); } if (r === 2 || r === 5) { const v = seg(t, .56 + r * .02, .7 + r * .02); g.fillStyle = '#0c1a2a'; g.fillRect(cx - 14, y - 2.5, 40 * v, 9.5); } } g.restore();
      if (scan > 0 && scan < 1) { const y = cy - H / 2 + H * scan; g.fillStyle = rgba(C.green, .9); g.fillRect(cx - W / 2 - 6, y, W + 12, 2); s.glow(cx, y, 60, C.green, .5); } },
    model(s, g, t, k) { /* layers open, and the KV cache fills as tokens arrive */
      k.cam({ yaw: -.55 + .15 * t, pitch: .5, sc: s.h / 5.6, x: s.w * .40, y: s.h * .6 }); const o = seg(t, .04, .34), n = 7; for (let j = 0; j < n; j++) { const pulse = Math.exp(-(((seg(t, .34, .92, x => x) * (n + 1) - j - .5) / .6) ** 2)), y = (j - 3) * lerp(.16, .52, o) + .1; k.box(0, 0, 3, 2, .1, y, j % 2 ? C.blue : C.ice, .55 + .4 * pulse, .15 + .8 * pulse); for (let q = 0; q < 8; q++) { const p = k.P(-1.15 + q * .33, y + .12, 1.0); s.dot(p[0], p[1], 1.6 + pulse, '255,255,255', .25 + .75 * pulse * hash(q + j)); } }
      const x = s.w * .74, W = Math.min(22, s.w * .06), H = s.h * .62, y = s.h * .19, v = seg(t, .34, .94, x => x); g.strokeStyle = rgba(C.ice, .6); g.lineWidth = 1.2; g.beginPath(); g.roundRect(x, y, W, H, 4); g.stroke(); for (let q = 0; q < 12; q++) if (v * 12 > q) { g.fillStyle = rgba(mix(C.green, C.amber, q / 14), .9); g.fillRect(x + 4, y + H - 5 - (q + 1) * (H - 8) / 12 + 2, W - 8, (H - 8) / 12 - 3); } s.text('KV cache', x + W + 10, y + H / 2, .95, { align: 'left', size: 13 }); },
    candles(s, g, t) { const n = 26, w = (s.w - 48) / n; let p = .42, pts = []; for (let q = 0; q < n; q++) { const o = p, c = clamp(p + (hash(q * 2.3 + 4) - .5) * .24 + (.5 + .2 * Math.sin(q * .55) - p) * .22, .12, .88); p = c; const e = seg(t, q / n * .72, q / n * .72 + .12, out), Y = v => s.h * (.86 - v * .72), x = 24 + q * w, up = c >= o, col = up ? C.green : C.amber, hi = Math.max(o, c) + hash(q) * .07, lo = Math.min(o, c) - hash(q * 3) * .07; pts.push([x + w / 2, Y((o + c) / 2)]); if (!e) continue; g.globalAlpha = e; g.strokeStyle = rgba(col, .8); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x + w / 2, Y(lerp(o, hi, e))); g.lineTo(x + w / 2, Y(lerp(o, lo, e))); g.stroke(); g.fillStyle = rgba(col, .85); const a = Y(o), b = Y(lerp(o, c, e)); g.fillRect(x + 2, Math.min(a, b), w - 4, Math.max(2, Math.abs(a - b))); g.globalAlpha = 1; } const m = pts.map((_, q) => { const r = pts.slice(Math.max(0, q - 4), q + 1); return [pts[q][0], r.reduce((a, b) => a + b[1], 0) / r.length]; }), F = v => { const q = clamp(v) * (n - 1), a = Math.floor(q), b = Math.min(n - 1, a + 1); return [lerp(m[a][0], m[b][0], q - a), lerp(m[a][1], m[b][1], q - a)]; }, v = seg(t, .2, .95, x => x); g.strokeStyle = rgba(C.ice, .9); g.lineWidth = 2; g.beginPath(); for (let q = 0; q <= 80; q++) { const z = F(q / 80 * v); q ? g.lineTo(...z) : g.moveTo(...z); } g.stroke(); if (v < 1) { s.glow(...F(v), 20, C.ice); } s.dot(...F(v), 3, '255,255,255'); },
    plots(s, g, t, k) { k.cam({ yaw: -.62 + .2 * t, pitch: .58, sc: s.h / 5.1, x: s.w / 2, y: s.h * .58 }); for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) { const n = (a + 2) * 3 + b + 1, e = seg(t, .04 + n * .035, .2 + n * .035, out), q = (x, z) => k.P(a * 1.2 + x * .54 * e, 0, b * 1.2 + z * .54 * e); k.poly([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], rgba(C.blue, .13 * e), rgba(C.ice, .45 * e)); const fl = [2, 0, 3, 1, 4, 0, 5, 2, 1, 0, 3, 2, 1, 4, 0][n]; k.add(a * 1.2, b * 1.2, () => { for (let h = 0; h < fl; h++) { const v = seg(t, .3 + n * .02 + h * .07, .44 + n * .02 + h * .07, out); if (v) k.box(a * 1.2, b * 1.2, .68, .68, .25 * v, h * .28, h === fl - 1 && fl > 2 ? C.amber : C.ice, v, .3); } }); } k.flush(); },
    tv(s, g, t) { const cols = 5, rows = 3, w = Math.min(62, (s.w - 50) / cols - 8), h = w * .58, ox = s.w / 2 - (cols * (w + 8) - 8) / 2, oy = s.h / 2 - (rows * (h + 8) - 8) / 2, zoom = seg(t, .52, .8); for (let q = 0; q < 15; q++) { const c = q % cols, r = Math.floor(q / cols), e = seg(t, .02 + (c + r) * .05, .18 + (c + r) * .05, out), hero = q === 7; let x = ox + c * (w + 8), y = oy + r * (h + 8), W = w, H = h; if (hero) continue; g.globalAlpha = e * (1 - .78 * zoom); const b = g.createLinearGradient(x, y, x + W, y + H), k1 = [C.blue, C.violet, C.green, C.amber, C.ice][Math.floor(hash(q) * 5)]; b.addColorStop(0, rgba(k1, .75)); b.addColorStop(1, rgba(mix(k1, '10,24,38', .75), .95)); g.fillStyle = b; g.beginPath(); g.roundRect(x, y, W, H, 5); g.fill(); g.globalAlpha = 1; } const W = lerp(w, Math.min(230, s.w * .7), zoom), H = W * .58, x = s.w / 2 - W / 2, y = s.h / 2 - H / 2; g.save(); g.shadowColor = rgba(C.ice, .6); g.shadowBlur = 24 * zoom + 8; const b = g.createLinearGradient(x, y, x + W, y + H); b.addColorStop(0, '#3a78e0'); b.addColorStop(1, '#14264a'); g.fillStyle = b; g.beginPath(); g.roundRect(x, y, W, H, 7); g.fill(); g.restore(); const z = H * .16; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s.w / 2 - z * .7, s.h / 2 - z); g.lineTo(s.w / 2 + z, s.h / 2); g.lineTo(s.w / 2 - z * .7, s.h / 2 + z); g.fill(); if (zoom > .5) { g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 14, y + H - 14, W - 28, 3); g.fillStyle = '#fff'; g.fillRect(x + 14, y + H - 14, (W - 28) * seg(t, .78, 1, q => q) * .6, 3); } }
  };
  $$('[data-mini]').forEach(root => {
    const s = stage(root, () => 176), k = world(s), draw = small[root.dataset.mini]; let raf = 0, T = calm ? 1 : 0; const render = () => { s.clear(); draw(s, s.g, T, k); }; s.onfit(render);
    const play = () => { if (calm || raf) return; let last = performance.now(); T = 0; const tick = n => { T = Math.min(1, T + Math.min(.05, (n - last) / 1000) / 5); last = n; render(); raf = T < 1 ? requestAnimationFrame(tick) : 0; }; raf = requestAnimationFrame(tick); };
    render(); seen(root, play, .5); root.closest('article').addEventListener('pointerenter', () => { if (T >= 1) play(); }); root.mini = t => { cancelAnimationFrame(raf); raf = 0; T = t; render(); };
  });
})();
