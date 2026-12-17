/* Motion for the guide. Every film is a pure function of time, so it can be paused, replayed or entered at any chapter. */
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out = t => 1 - Math.pow(1 - t, 4);
  const seg = (u, a, b, f = ease) => f(clamp((u - a) / (b - a)));
  const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  const C = { ice: '156,216,245', blue: '74,154,200', dim: '92,134,160', amber: '255,178,92', green: '126,224,164', text: '232,242,248' };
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
    const api = { render, reset() { touched = true; halt(); ch = chapters(); build(); shown = -1; T = 0; amb = 0; run(); }, seek(t) { touched = true; halt(); T = Math.min(t, total() - .001); amb = t; render(); face(); } };
    root.film = api; return api;
  }

  /* ---------- canvas stage ---------- */
  function stage(root, height) {
    const cv = $('canvas', root), g = cv.getContext('2d'), s = { cv, g, w: 0, h: 0 };
    let again = () => {};
    const fit = () => { const w = cv.clientWidth; if (!w || w === s.w) return; s.w = w; s.h = height(w); const r = Math.min(2, devicePixelRatio || 1); cv.width = w * r; cv.height = s.h * r; cv.style.height = s.h + 'px'; g.setTransform(r, 0, 0, r, 0, 0); again(); };
    new ResizeObserver(fit).observe(cv); fit(); s.onfit = f => { again = f; };
    s.clear = () => {
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      const b = g.createLinearGradient(0, 0, 0, s.h); b.addColorStop(0, '#0c2a3d'); b.addColorStop(1, '#061722'); g.fillStyle = b; g.fillRect(0, 0, s.w, s.h);
      const v = g.createRadialGradient(s.w / 2, s.h * .35, 0, s.w / 2, s.h * .35, s.w * .6); v.addColorStop(0, 'rgba(60,130,170,.20)'); v.addColorStop(1, 'rgba(60,130,170,0)'); g.fillStyle = v; g.fillRect(0, 0, s.w, s.h);
    };
    s.text = (t, x, y, a = 1, o = {}) => { g.font = `${o.weight || 500} ${o.size || 13}px "Segoe UI",system-ui,sans-serif`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.fillStyle = rgba(o.color || C.text, a); if (o.back) { g.save(); g.shadowColor = '#061722'; g.shadowBlur = 8; g.fillText(t, x, y); g.restore(); } g.fillText(t, x, y); };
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

  /* ---------- the network in three dimensions ---------- */
  function network(s) {
    const g = s.g, hex = (x, z) => ({ x, z }), cells = [hex(-4.1, 0)];
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + TAU / 12; cells.push(hex(-4.1 + 1.62 * Math.cos(a), 1.62 * Math.sin(a))); }
    const R = { a: [-1, -.5], b: [1.1, -1.75], c: [1.2, .55], olt: [-.3, 2.35] }, core = [4.2, -.5], homes = [[-2.5, 2.9], [-1.9, 2.35], [-1.75, 3.2]];
    let yaw = -.32, pitch = .56, sc = 50, ox = 0, oy = 0;
    const P = (x, y, z) => { const X = x * Math.cos(yaw) - z * Math.sin(yaw), Z = x * Math.sin(yaw) + z * Math.cos(yaw); return [ox + X * sc, oy + Z * Math.sin(pitch) * sc - y * Math.cos(pitch) * sc]; };
    const depth = (x, z) => x * Math.sin(yaw) + z * Math.cos(yaw);
    const poly = (pts, fill, stroke, w = 1) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
    const box = (cx, cz, w, d, h, y0, c, a, lit = 0) => {
      const q = (i, j, y) => P(cx + i * w / 2, y, cz + j * d / 2), e = rgba(mix(c, '255,255,255', .25), a * (.5 + .5 * lit)), side = Math.sin(yaw) < 0 ? -1 : 1, t = y0 + h;
      const shade = (k, al) => rgba(mix('9,34,50', c, k), al * a);
      poly([q(side, -1, y0), q(side, 1, y0), q(side, 1, t), q(side, -1, t)], shade(.22 + .3 * lit, .96), e);
      poly([q(-1, 1, y0), q(1, 1, y0), q(1, 1, t), q(-1, 1, t)], shade(.34 + .35 * lit, .96), e);
      poly([q(-1, -1, t), q(1, -1, t), q(1, 1, t), q(-1, 1, t)], shade(.55 + .4 * lit, .97), e);
    };
    const line = (A, B, c, a, w = 1.2) => { g.strokeStyle = rgba(c, a); g.lineWidth = w; g.beginPath(); g.moveTo(...P(A[0], .06, A[1])); g.lineTo(...P(B[0], .06, B[1])); g.stroke(); };
    const along = pts => { const L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), tot = L.reduce((a, b) => a + b); return t => { let d = clamp(t) * tot, i = 0; while (i < L.length - 1 && d > L[i]) d -= L[i++]; const k = L[i] ? d / L[i] : 0; return P(lerp(pts[i][0], pts[i + 1][0], k), .1, lerp(pts[i][1], pts[i + 1][1], k)); }; };
    const flows = cells.map((c, i) => ({ cell: i, pts: [[c.x, c.z], R.a, i % 2 ? R.b : R.c, core] })).concat(homes.map(h => ({ home: 1, pts: [h, R.olt, R.c, core] })));
    const api = { P, cells, R, core, homes, line, along };
    api.camera = (amb, o = {}) => { const small = s.w < 560; yaw = -.34 + .10 * Math.sin(amb * .16) + (o.yaw || 0); pitch = small ? .74 : .56; sc = s.w / (small ? 12.6 : 13.8); ox = s.w / 2 + (o.x || 0); oy = o.y ?? s.h * .7; api.sc = sc; };
    api.draw = ({ amb, health = 1, hl = {}, sick = 0 }) => {
      const H = k => hl[k] ?? 1;
      g.lineWidth = 1; for (let k = -7; k <= 7; k++) { g.strokeStyle = rgba(C.blue, .10); g.beginPath(); g.moveTo(...P(k, 0, -4)); g.lineTo(...P(k, 0, 4)); g.stroke(); if (Math.abs(k) <= 4) { g.beginPath(); g.moveTo(...P(-7, 0, k)); g.lineTo(...P(7, 0, k)); g.stroke(); } }
      cells.forEach((c, i) => {
        const bad = i === 0 ? 1 - health : 0, col = mix(C.blue, C.amber, bad), pts = []; for (let k = 0; k < 6; k++) { const a = k * TAU / 6; pts.push(P(c.x + .86 * Math.cos(a), .02, c.z + .86 * Math.sin(a))); }
        poly(pts, rgba(col, (.10 + .10 * (i === 0 ? 1 : 0)) * H('radio')), rgba(col, (.42 + .4 * bad) * H('radio')), 1.2);
        line([c.x, c.z], R.a, col, .30 * H('radio') * (i === 0 ? .35 + .65 * health : 1));
      });
      homes.forEach(h => line(h, R.olt, C.green, .4 * H('access'))); line(R.olt, R.c, C.green, .35 * H('access'));
      [[R.a, R.b], [R.a, R.c], [R.b, R.c], [R.b, core], [R.c, core]].forEach(([a, b]) => line(a, b, C.ice, .5 * H('transport'), 1.8));
      flows.forEach((f, n) => {
        const path = along(f.pts), v = f.home ? H('access') : H('radio'), a = Math.max(.25, v) * (f.cell === 0 ? health : 1); if (a < .03) return;
        for (let k = 0; k < 3; k++) { const p = (amb * .15 + k / 3 + hash(n) * .33) % 1, [x, y] = path(p), fade = Math.sin(Math.PI * p) ** .4; s.glow(x, y, 8, f.home ? C.green : C.ice, .55 * a * fade); s.dot(x, y, 1.5, '255,255,255', .9 * a * fade); }
      });
      const items = [];
      cells.forEach((c, i) => items.push([depth(c.x, c.z), () => {
        const bad = i === 0 ? 1 - health : 0, col = mix(C.ice, C.amber, bad), a = H('radio'), base = P(c.x, 0, c.z), top = P(c.x, 1.05, c.z);
        g.strokeStyle = rgba(col, .85 * a); g.lineWidth = 2; g.beginPath(); g.moveTo(...base); g.lineTo(...top); g.stroke(); g.lineWidth = 1; [-.2, .2].forEach(d => { g.beginPath(); g.moveTo(...P(c.x + d, 0, c.z + d / 2)); g.lineTo(...P(c.x, .72, c.z)); g.stroke(); });
        s.glow(...top, 15 + 9 * bad, col, (.75 + .25 * Math.sin(amb * 5) * bad) * a); s.dot(...top, 2.6, '255,255,255', a);
        if (bad > .02) for (let k = 0; k < 2; k++) { const p = (amb * .55 + k / 2) % 1; g.strokeStyle = rgba(C.amber, (1 - p) * .8 * bad); g.lineWidth = 1.5; g.beginPath(); for (let q = 0; q <= 40; q++) { const t = q / 40 * TAU, r = .3 + p * 1.3, pt = P(c.x + r * Math.cos(t), .03, c.z + r * Math.sin(t)); q ? g.lineTo(...pt) : g.moveTo(...pt); } g.stroke(); }
      }]));
      homes.forEach(h => items.push([depth(...h), () => box(h[0], h[1], .34, .34, .28, 0, C.green, .35 + .65 * H('access'), H('access') * .4)]));
      items.push([depth(...R.olt), () => box(...R.olt, .62, .5, .42, 0, C.green, .35 + .65 * H('access'), H('access') * .6)]);
      ['a', 'b', 'c'].forEach(k => items.push([depth(...R[k]), () => box(...R[k], .8, .6, .34, 0, C.blue, .35 + .65 * H('transport'), H('transport') * .5)]));
      items.push([depth(...core), () => { for (let k = 0; k < 3; k++) box(...core, 1.5, 1.2, .3, k * .46, mix(C.blue, C.ice, .4), .35 + .65 * H('core'), H('core') * (.35 + .25 * Math.sin(amb * 1.7 + k))); }]);
      items.sort((a, b) => a[0] - b[0]).forEach(i => i[1]());
    };
    return api;
  }

  /* ---------- guide: incident C-204 ---------- */
  const ring = $('#ring');
  if (ring) {
    const s = stage(ring, w => w < 560 ? 450 : Math.min(580, w * .66)), n = network(s), g = s.g, names = ['Observe', 'Understand', 'Decide', 'Authorize', 'Act', 'Verify'];
    const t = ['The alarm for cell C-204 arrives. The system collects the incident and the current state.', 'Nearby alarms, topology and recent changes are checked. This looks like a fault in one cell.', 'The fault pattern is known, so the approved recovery action is proposed.', 'A separate policy check allows it: no protected site, no competing change, within limits.', 'The resource is locked and the controller runs the action once, with a change ID.', 'Cell health and service stay recovered for the agreed period.'];
    const st = k => ({ k, say: t[k], name: names[k], d: k ? 4.2 : 5 }), hand = say => ({ k: -1, say, name: 'Hand over', d: 4.4 });
    const runs = {
      ok: [0, 1, 2, 3, 4, 5].map(st).concat({ k: 5, closed: 1, say: 'Verified recovery. The incident closes without a person.', name: 'Closed', d: 4 }),
      stale: [st(0), { ...st(1), bad: 1, say: 'The topology record is out of date, so the cause cannot be trusted.' }, hand('The case goes to an engineer with the evidence collected so far. Nothing was changed.')],
      blocked: [st(0), st(1), st(2), { ...st(3), bad: 1, say: 'Policy finds that this is a protected site. The action is not permitted.' }, hand('A named person takes over. The request never reached the controller.')],
      failed: [0, 1, 2, 3, 4].map(st).concat({ ...st(5), bad: 1, say: 'The controller reported success, but service has not recovered.' }, hand('The loop stops and hands over the full trail. It does not keep resetting the cell.'))
    };
    let key = 'ok';
    const health = (c, u) => c.k === 0 ? 1 - seg(u, .1, .2) : c.k === 4 ? (key === 'failed' ? .45 * Math.sin(Math.PI * seg(u, .62, 1, x => x)) : seg(u, .66, .95)) : c.k === 5 && key === 'ok' ? 1 : 0;
    const f = film(ring, () => runs[key], ({ i, u, T, amb, ch, locate }) => {
      const c = ch[i], prev = ch[i - 1], small = s.w < 560, Y = small ? 8.2 : 4.15, rx = small ? 4.3 : 4.7, rz = small ? 2.7 : 2.25, H = health(c, u);
      s.clear(); n.camera(amb, { y: s.h - (small ? 150 : 165) });
      const node = k => { if (k < 0) return n.P(0, Y, 0); const a = (k * 60 - 90) * Math.PI / 180; return n.P(rx * Math.cos(a), Y, rz * Math.sin(a)); };
      const arc = (a, b) => p => { if (b < 0) { const A = node(a), B = node(-1); return [lerp(A[0], B[0], p), lerp(A[1], B[1], p) - Math.sin(Math.PI * p) * 18]; } const w = (lerp(a, b, p) * 60 - 90) * Math.PI / 180; return n.P(rx * Math.cos(w), Y, rz * Math.sin(w)); };
      n.draw({ amb, health: H });
      const cell = n.P(-4.1, 1.05, 0), foot = n.P(-4.1, 0, 0), act = seg(u, .34, .5), gone = 1 - seg(u, .9, 1);
      /* topology trace while the cause is worked out */
      if (c.k === 1) { [0, 1, 2, 3].forEach((q, j) => { const cc = n.cells[q + (q ? 1 : 0)]; s.comet(n.along([[cc.x, cc.z], n.R.a, q % 2 ? n.R.b : n.R.c, n.core]), seg(u, .34 + j * .07, .8 + j * .05), c.bad ? C.amber : C.ice, { w: 2.2, a: gone, len: .5 }); }); const r = seg(u, .3, .75, out) * 3.2; g.strokeStyle = rgba(C.ice, .55 * (1 - seg(u, .5, .85))); g.lineWidth = 1.5; g.beginPath(); for (let q = 0; q <= 60; q++) { const a = q / 60 * TAU, p = n.P(-4.1 + r * Math.cos(a), .04, r * Math.sin(a)); q ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); }
      /* curtain of light joining the two planes */
      const beam = (k, dir, col, a) => {
        const A = dir > 0 ? cell : node(k), B = dir > 0 ? node(k) : cell, q = p => { const e = p; return [lerp(A[0], B[0], e) + Math.sin(Math.PI * e) * (k === 0 ? -46 : -24), lerp(A[1], B[1], e)]; };
        g.save(); g.globalCompositeOperation = 'lighter'; g.lineWidth = 9; g.strokeStyle = rgba(col, .07 * a); for (const w of [9, 3, 1]) { g.lineWidth = w; g.strokeStyle = rgba(col, (w === 1 ? .6 : .09) * a); g.beginPath(); for (let j = 0; j <= 30; j++) { const p = q(j / 30); j ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); } g.restore();
        for (let j = 0; j < 5; j++) { const p = (amb * .5 + j / 5) % 1, [x, y] = q(p); s.glow(x, y, 9, col, a * Math.sin(Math.PI * p)); s.dot(x, y, 1.6, '255,255,255', a * Math.sin(Math.PI * p)); }
      };
      if (c.k === 0) beam(0, 1, C.amber, act * gone); if (c.k === 4) { beam(4, -1, C.ice, act * gone); const p = seg(u, .55, .72, out); if (p > 0 && p < 1) s.glow(...foot, 80 * p, C.ice, (1 - p)); } if (c.k === 5 && !c.closed) beam(5, 1, c.bad ? C.amber : C.green, act * gone);
      /* loop plane */
      const closing = c.closed ? seg(u, .05, .6) : 0, dimLoop = c.k < 0 ? .45 : 1;
      const path = () => { g.beginPath(); for (let q = 0; q <= 90; q++) { const a = q / 90 * TAU, p = n.P(rx * Math.cos(a), Y, rz * Math.sin(a)); q ? g.lineTo(...p) : g.moveTo(...p); } };
      path(); g.fillStyle = 'rgba(80,160,205,.055)'; g.fill(); g.strokeStyle = rgba(closing ? mix(C.dim, C.green, closing) : C.dim, .65 * dimLoop); g.lineWidth = 1.5; g.stroke();
      const from = prev ? prev.k : 0, at = c.closed ? 5 : c.k, mv = prev && !c.closed ? seg(u, 0, .3) : 1;
      /* travelled part of the loop */
      const reach = c.k < 0 ? from : lerp(from, at, mv); if (reach > 0) { g.strokeStyle = rgba(closing ? C.green : C.ice, .8 * dimLoop); g.lineWidth = 2; g.beginPath(); for (let q = 0; q <= 60; q++) { const p = arc(0, reach)(q / 60); q ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); }
      if (closing) s.comet(arc(5, 11), seg(u, .05, .65), C.green, { len: .5, w: 3.4 });
      /* decision: three options, one chosen */
      if (c.k === 2) { const [x, y] = node(2), o = seg(u, .32, .55, out), pick = seg(u, .6, .74); [-1, 0, 1].forEach(j => { const ex = x - 86 * o * (small ? .7 : 1), ey = y + j * 30 * o - 4, a = (j === 0 ? 1 : 1 - pick * .85) * gone; g.strokeStyle = rgba(j === 0 && pick ? C.green : C.ice, .6 * a * o); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 34, y, ex + 34, ey, ex, ey); g.stroke(); s.glow(ex, ey, j === 0 ? 13 + 9 * pick : 10, j === 0 && pick ? C.green : C.ice, a * o); s.dot(ex, ey, 2.4, '255,255,255', a * o); }); }
      /* policy gate: segments lock into a full ring, or stay open */
      if (c.k === 3) { const [x, y] = node(3), o = seg(u, .28, .45), lock = seg(u, .5, .74), col = c.bad ? C.amber : mix(C.ice, C.green, lock); for (let q = 0; q < 4; q++) { const gap = c.bad ? .5 : .5 * (1 - lock), a0 = q * TAU / 4 + (1 - lock) * 2.4 + gap / 2; g.strokeStyle = rgba(col, o * gone); g.lineWidth = 3; g.beginPath(); g.arc(x, y, 30 + 10 * (1 - o), a0, a0 + TAU / 4 - gap); g.stroke(); } }
      names.forEach((nm, k) => {
        const [x, y] = node(k), on = k === at && c.k >= 0 ? mv : 0, done = k < reach - .01 || closing ? 1 : 0, col = closing ? mix(C.ice, C.green, closing) : on && c.bad ? mix(C.ice, C.amber, seg(u, .45, .6)) : C.ice, r = 7 + 4 * on;
        if (on || done) s.glow(x, y, 20 + 16 * on, col, (.35 + .5 * on) * dimLoop);
        g.fillStyle = '#0a2433'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = rgba(on || done ? col : C.dim, dimLoop); g.lineWidth = 2; g.stroke(); if (done || on) s.dot(x, y, r - 4, col, (done ? .8 : on) * dimLoop);
        const below = k === 2 || k === 3 || k === 4; s.text(nm, x, y + (below ? 27 : -25) + (k === 3 && c.k === 3 ? 18 : 0), (on || done ? 1 : .68) * (c.k < 0 ? .7 : 1), { size: small ? 12.5 : 14, weight: on > .5 ? 700 : 500, back: 1 });
      });
      /* the person */
      { const [x, y] = node(-1), on = c.k < 0 ? seg(u, .2, .5) : 0, col = on ? C.amber : C.dim, w = small ? 104 : 124; if (on) s.glow(x, y, 85, C.amber, .4 * on); g.fillStyle = on ? `rgba(74,46,18,${.6 + .4 * on})` : 'rgba(10,36,51,.9)'; g.strokeStyle = rgba(col, .6 + .4 * on); g.lineWidth = 1 + on; g.beginPath(); g.roundRect(x - w / 2, y - 17, w, 34, 17); g.fill(); g.stroke(); s.text('Named person', x, y, .7 + .3 * on, { size: small ? 12.5 : 14, weight: on > .5 ? 700 : 500 }); }
      if (mv < 1 && (c.k >= 0 || mv < .95)) s.comet(arc(from, c.k < 0 ? -1 : at), mv, c.k < 0 ? C.amber : C.ice, { w: 3.8, len: .55 });
      s.text('C-204', foot[0], foot[1] + 23, .95, { size: 13, weight: 700, back: 1, color: H < .5 ? C.amber : C.text });
      /* service trace */
      { const x0 = small ? 18 : 28, x1 = s.w - x0, y0 = s.h - 46, h = 28, tot = ch.reduce((a, q) => a + (q.d || 3.8), 0), X = q => lerp(x0, x1, q / tot), val = q => { const [a, b] = locate(q); return health(ch[a], b); };
        s.text('Service at C-204', x0, y0 - 18, .75, { size: 12.5, align: 'left' }); g.strokeStyle = rgba(C.dim, .35); g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x1, y0 + h); g.stroke();
        const N = Math.max(2, Math.ceil(T / tot * 220)); const pts = []; for (let q = 0; q <= N; q++) { const tt = T * q / N, v = val(tt); pts.push([X(tt), y0 + h - 4 - v * (h - 6) + Math.sin(tt * 9) * 1.1 * v]); }
        const col = H > .5 ? C.green : C.amber; g.beginPath(); pts.forEach((p, q) => q ? g.lineTo(...p) : g.moveTo(...p)); g.strokeStyle = rgba(col, .95); g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.lineTo(pts[N][0], y0 + h); g.lineTo(x0, y0 + h); const b = g.createLinearGradient(0, y0, 0, y0 + h); b.addColorStop(0, rgba(col, .25)); b.addColorStop(1, rgba(col, 0)); g.fillStyle = b; g.fill(); s.glow(...pts[N], 13, col); s.dot(...pts[N], 2.6, '255,255,255'); }
    });
    s.onfit(f.render); $$('input[name=run]', ring).forEach(r => r.addEventListener('change', () => { key = r.value; f.reset(); }));
  }

  /* ---------- playbook: domains ---------- */
  const dom = $('#domains');
  if (dom) {
    const s = stage(dom, w => w < 560 ? 270 : Math.min(400, w * .46)), n = network(s), keys = ['radio', 'access', 'transport', 'core'], tag = ['Radio', 'Fiber access', 'Transport', 'Core'], cards = $$('[data-d]', dom);
    const ch = JSON.parse(dom.dataset.ch), f = film(dom, () => ch, ({ i, u, amb }) => {
      s.clear(); n.camera(amb, { y: s.h * .52 }); const w = k => i === 4 ? 1 : k === i ? 1 : .24, hl = {}; keys.forEach((k, j) => { const was = i ? (j === i - 1 ? 1 : .24) : 1; hl[k] = lerp(was, w(j), seg(u, 0, .3)); });
      n.draw({ amb, hl });
      if (i === 4) [0, 1, 2].forEach(j => s.comet(n.along(j === 1 ? [n.homes[0], n.R.olt, n.R.c, n.core] : [[n.cells[j + 1].x, n.cells[j + 1].z], n.R.a, j ? n.R.b : n.R.c, n.core]), seg(u, .15 + j * .12, .75 + j * .1), j === 1 ? C.green : C.ice, { w: 4, len: .5, a: 1 - seg(u, .93, 1) }));
      [n.P(-4.3, 0, 2.85), n.P(-1.5, 0, 4.25), n.P(1.15, .9, -1.9), n.P(4.2, 1.9, -.5)].forEach(([x, y], j) => s.text(tag[j], x, y, .35 + .65 * hl[keys[j]], { size: s.w < 560 ? 12.5 : 15, weight: 650, back: 1 }));
      cards.forEach(c => c.classList.toggle('on', +c.dataset.d === i || (i === 4 && +c.dataset.d === 4)));
    }); s.onfit(f.render);
  }

  /* ---------- guide: alarms gather into one incident ---------- */
  const al = $('#alarms');
  if (al) {
    const s = stage(al, w => w < 560 ? 250 : 320), g = s.g, ch = JSON.parse(al.dataset.ch), N = 11;
    const f = film(al, () => ch, ({ i, u, amb }) => {
      s.clear(); const cx = s.w / 2, cy = s.h / 2 + 4, r = s.w < 560 ? 26 : 34, q3 = Math.sqrt(3);
      const G = i === 2 ? seg(u, .05, .5) : 0, L = i === 0 ? 0 : i === 1 ? 1 : 1 - seg(u, .45, .7);
      for (let a = -14; a <= 14; a++) for (let b = -5; b <= 5; b++) { const x = cx + r * 1.5 * a, y = cy + r * q3 * (b + (a & 1) / 2); if (x < -r || x > s.w + r || y < -r || y > s.h + r) continue; const d = Math.hypot(x - cx, y - cy), w = Math.exp(-(((d - (i === 2 ? seg(u, .45, 1, out) * s.w * .6 : -99)) / 40) ** 2)); g.strokeStyle = rgba(C.blue, .13 + .6 * w); g.lineWidth = 1; g.beginPath(); for (let k = 0; k <= 6; k++) { const t = k * TAU / 6; g[k ? 'lineTo' : 'moveTo'](x + (r - 2.5) * Math.cos(t), y + (r - 2.5) * Math.sin(t)); } g.stroke(); }
      for (let k = 0; k < N; k++) {
        const ang = k * 2.4 + .5, rad = .28 + .72 * Math.sqrt((k + .5) / N), hx = cx + Math.cos(ang) * rad * Math.min(s.w * .42, 330), hy = cy + Math.sin(ang) * rad * (s.h * .40), born = .04 + k * .07, a = i ? 1 : seg(u, born, born + .08, out);
        const ga = i === 2 ? seg(u, .04 + k * .018, .34 + k * .018) : 0, sw = ga * 1.5, px = hx - cx, py = hy - cy, x = cx + (px * Math.cos(sw) - py * Math.sin(sw)) * (1 - ga), y = cy + (px * Math.sin(sw) + py * Math.cos(sw)) * (1 - ga);
        if (i === 1 || (i === 2 && ga < 1)) { const p = i === 1 ? seg(u, .06 + k * .05, .3 + k * .05) : 1, mx = (x + cx) / 2 - (y - cy) * .22, my = (y + cy) / 2 + (x - cx) * .22, q = t => [(1 - t) ** 2 * x + 2 * t * (1 - t) * mx + t * t * cx, (1 - t) ** 2 * y + 2 * t * (1 - t) * my + t * t * cy]; g.strokeStyle = rgba(C.ice, .5 * L * (1 - ga)); g.lineWidth = 1.3; g.beginPath(); for (let t = 0; t <= 24; t++) { const z = q(t / 24 * p); t ? g.lineTo(...z) : g.moveTo(...z); } g.stroke(); if (p > 0 && p < 1) s.comet(q, p, C.ice, { w: 2.2 }); }
        if (a <= 0 || ga >= 1) continue; const age = i === 0 ? (u - born) * 4 : 9; if (age < 1.4) { const z = clamp(age / 1.4); g.strokeStyle = rgba(C.amber, (1 - z) * .9); g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 6 + 34 * out(z), 0, TAU); g.stroke(); }
        s.glow(x, y, 18, C.amber, a * (.65 + .2 * Math.sin(amb * 3 + k))); s.dot(x, y, 3, '255,240,220', a);
      }
      const core = i === 0 ? 0 : i === 1 ? seg(u, .6, .95) * .45 : lerp(.45, 1, G); if (core) { s.glow(cx, cy, 26 + 62 * core, mix(C.ice, C.amber, i === 2 ? G : 0), core * .8); s.dot(cx, cy, 4 + 6 * core, '255,246,232', core); if (i === 2) { const e = seg(u, .42, .7, out); g.strokeStyle = rgba(C.amber, e); g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 24 + 8 * (1 - e), -Math.PI / 2, -Math.PI / 2 + TAU * e); g.stroke(); s.text('One incident', cx, cy + 50, e, { size: 16, weight: 650, back: 1 }); } else s.text('Shared cause', cx, cy + 34, core * 2.2, { size: 14, weight: 600, back: 1 }); }
    }); s.onfit(f.render);
  }

  /* ---------- playbook: cases through the contract ---------- */
  const fl = $('#contract');
  if (fl) {
    const s = stage(fl, w => w < 560 ? 600 : 330), g = s.g, ch = JSON.parse(fl.dataset.ch), gates = ch.map(c => c.name), A = k => (k + .55) / 8.6;
    const f = film(fl, () => ch, ({ i, u, amb }) => {
      s.clear(); const tall = s.w < 560, mid = tall ? s.w * .42 : 158, L = tall ? { person: 112, comp: 54, retry: -20 } : { person: 112, comp: 56, retry: -66 };
      const M = (a, c) => tall ? [mid + c, 26 + a * (s.h - 112)] : [26 + a * (s.w - 168), mid + c];
      const pos = (p, fate) => { if (p <= fate.a) return M(p, 0); const z = (p - fate.a) / (1 - fate.a); if (fate.lane === 'retry') return M(lerp(A(7), A(5), z), L.retry * Math.sin(Math.PI * z)); return M(p, (L[fate.lane] || 0) * ease(clamp(z * 1.0 / Math.min(1, .16 / (1 - fate.a) + .0001)))); };
      const trace = (fate, c, a, w = 1.4, to = 1) => { g.strokeStyle = rgba(c, a); g.lineWidth = w; g.beginPath(); for (let q = 0; q <= 80; q++) { const p = pos(lerp(fate.a, to, q / 80), fate); q ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); };
      g.strokeStyle = rgba(C.blue, .16); g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(...M(0, 0)); g.lineTo(...M(1, 0)); g.stroke(); g.lineCap = 'butt';
      for (let k = 1; k < 8; k++) trace({ a: A(k) + .012, lane: 'person' }, C.amber, k === i ? .55 : .16, k === i ? 1.8 : 1); trace({ a: A(7), lane: 'comp' }, C.ice, .35); trace({ a: A(7), lane: 'retry' }, C.ice, .4);
      for (let k = 0; k < 110; k++) {
        const raw = amb * .062 + hash(k) + 1, p = raw % 1, cyc = Math.floor(raw), r = hash(k * 7.3 + cyc * 3.1), r2 = hash(k * 3.7 + cyc), fate = r < .4 ? { a: A(1 + Math.floor(r2 * 7)) + .012, lane: 'person' } : r < .5 ? { a: A(7), lane: 'comp' } : r < .62 ? { a: A(7), lane: 'retry' } : { a: 1, lane: 'ok' };
        const [x, y] = pos(p, fate), off = p > fate.a && fate.lane === 'person', col = off ? C.amber : p > A(7) && fate.lane === 'ok' ? C.green : C.ice, j = (hash(k * 1.9) - .5) * 9 * (p > fate.a ? .3 : 1), fade = clamp(p * 14) * clamp((1 - p) * 14); s.glow(x + (tall ? j : 0), y + (tall ? 0 : j), 8, col, .55 * fade); s.dot(x + (tall ? j : 0), y + (tall ? 0 : j), 1.5, '255,255,255', .85 * fade);
      }
      const mv = seg(u, 0, .42), head = lerp(i ? A(i - 1) : 0, A(i), mv);
      gates.forEach((nm, k) => { const a = A(k), on = k === i ? seg(u, .25, .5) : 0, done = k < i, [x, y] = M(a, 0), o = 15 + 7 * on; g.strokeStyle = rgba(on ? mix(C.ice, '255,255,255', on) : done ? C.ice : C.dim, .55 + .45 * on); g.lineWidth = 2 + on; g.beginPath(); if (tall) { g.moveTo(x - o, y); g.lineTo(x + o, y); } else { g.moveTo(x, y - o); g.lineTo(x, y + o); } g.stroke(); if (on) s.glow(x, y, 34, C.ice, .28 * on); tall ? s.text(nm, x - 30, y, .65 + .35 * on, { align: 'right', size: 13, weight: on > .5 ? 700 : 500, back: 1 }) : s.text(nm, x, 34 + (s.w < 900 && k % 2 ? 20 : 0), .65 + .35 * on, { size: 13.5, weight: on > .5 ? 700 : 500 }); });
      s.comet(p => M(p, 0), head, '200,232,250', { w: 3.4, len: .13 });
      const end = tall ? [['Success', 0, 0], ['Compensate', L.comp, 20], ['Person', L.person, 40]] : [['Success', 0], ['Compensate', L.comp], ['To a person', L.person]];
      end.forEach(([nm, c, dy], k) => { const [x, y] = M(1, c); tall ? s.text(nm, x, y + 18 + (k === 1 ? 18 : 0), 1, { size: 13, weight: 600, color: [C.green, C.text, C.amber][k] }) : s.text(nm, x + 12, y, 1, { align: 'left', size: 14, weight: 600, color: [C.green, C.text, C.amber][k] }); });
      if (!tall) { const [x, y] = M((A(5) + A(7)) / 2, L.retry - 13); s.text('Bounded retry', x, y, .9, { size: 13, back: 1 }); }
    }); s.onfit(f.render);
  }

  /* ---------- playbook: 1,000 incidents ---------- */
  const th = $('#thousand');
  if (th) {
    const s = stage(th, w => w < 560 ? 250 : 350), g = s.g, ch = JSON.parse(th.dataset.ch), N = 1000;
    const f = film(th, () => ch, ({ i, u, amb }) => {
      s.clear(); const cs = Math.min(10.5, s.w / 3 / 22), small = s.w < 560, base = small ? 215 : 292, sq = cs * .68;
      const grid = (j, cols, cx) => [cx + ((j % cols) - (cols - 1) / 2) * cs, base - Math.floor(j / cols) * cs];
      const X3 = [s.w * .175, s.w * .5, s.w * .825];
      for (let k = 0; k < N; k++) {
        const a = k * 2.39996 + amb * .22 * (1.4 - k / N), r = Math.sqrt(k / N), A = [s.w / 2 + Math.cos(a) * r * Math.min(s.w * .42, 330), s.h * .5 + Math.sin(a) * r * s.h * .37];
        const el = hash(k * 1.31) , order = k, isE = k < 600, isZ = k < 360, B = isE ? grid(k, 30, s.w * .31) : grid(k - 600, 20, s.w * .8), Z = isZ ? grid(k, 20, X3[0]) : isE ? grid(k - 360, 20, X3[1]) : grid(k - 600, 20, X3[2]);
        const d = el * .35, m1 = i === 0 ? 0 : i === 1 ? seg(u, .04 + d, .44 + d) : 1, m2 = i < 2 ? 0 : seg(u, .03 + d, .42 + d), birth = i ? 1 : seg(u, el * .4, el * .4 + .25, out);
        let x = lerp(A[0], B[0], m1), y = lerp(A[1], B[1], m1), cv = Math.sin(Math.PI * m1) * (el - .5) * 120; x += cv * .4; y += cv; if (m2) { x = lerp(x, Z[0], m2); y = lerp(y, Z[1], m2) - Math.sin(Math.PI * m2) * (24 + 60 * el); }
        const col = mix(mix(C.ice, isE ? C.ice : C.dim, m1), isZ ? C.green : isE ? C.amber : C.dim, m2), q = lerp(sq * .8, sq, m1) * birth; g.fillStyle = rgba(col, (.45 + .5 * Math.max(m1, hash(k))) * birth * (isE ? 1 : 1 - .25 * m1)); g.beginPath(); g.roundRect(x - q / 2, y - q / 2, q, q, q * lerp(.5, .22, m1)); g.fill();
      }
      const big = small ? 21 : 30, sm = small ? 12 : 14, lab = (n, t, x, top, a, c) => { s.text(Math.round(n).toLocaleString('en-US'), x, top - (small ? 25 : 34), a, { size: big, weight: 650, color: c, back: 1 }); s.text(t, x, top - 9, a * .85, { size: sm, back: 1 }); };
      const top = r => base - r * cs - cs; if (i === 0) s.text(Math.round(1000 * seg(u, .05, .7, out)).toLocaleString('en-US'), s.w / 2, s.h / 2, 1, { size: small ? 40 : 56, weight: 650, back: 1 });
      if (i === 1) { const a = seg(u, .55, .8); lab(600, 'eligible', s.w * .31, top(20), a); lab(400, 'not eligible', s.w * .8, top(20), a); }
      if (i === 2) { const a = seg(u, .5, .78); lab(360, small ? 'no person' : 'resolved without a person', X3[0], top(18), a, C.green); lab(240, small ? 'other eligible' : 'needed a person or unresolved', X3[1], top(12), a, C.amber); lab(400, 'not eligible', X3[2], top(20), a); }
    }); s.onfit(f.render);
  }

  /* ---------- architecture: a camera over each diagram ---------- */
  $$('[data-arch]').forEach(root => {
    const steps = JSON.parse(root.dataset.arch), svg = $('svg', root), NS = 'http://www.w3.org/2000/svg', full = { x: 785, y: 510, w: 1490 };
    let boxes = $$('g', svg).slice(0, 12); const R = boxes.map(b => b.getBBox()), first = boxes[0];
    const near = (p, r) => p.x > r.x - 16 && p.x < r.x + r.width + 16 && p.y > r.y - 16 && p.y < r.y + r.height + 16;
    const edges = $$('.edge', svg).map(e => { const len = e.getTotalLength(), a = e.getPointAtLength(0), b = e.getPointAtLength(len); return { e, len, a: R.findIndex(r => near(a, r)), b: R.findIndex(r => near(b, r)) }; }).filter(e => e.a >= 0 && e.b >= 0);
    edges.forEach(x => { x.lit = document.createElementNS(NS, 'path'); x.lit.setAttribute('d', x.e.getAttribute('d')); x.lit.setAttribute('class', 'lit'); x.lit.style.strokeDasharray = x.len; x.lit.style.strokeDashoffset = x.len; svg.insertBefore(x.lit, first); x.halo = document.createElementNS(NS, 'circle'); x.halo.setAttribute('class', 'halo'); x.halo.setAttribute('r', 15); x.dot = document.createElementNS(NS, 'circle'); x.dot.setAttribute('class', 'orb'); x.dot.setAttribute('r', 6); svg.append(x.halo, x.dot); });
    boxes.forEach((g, k) => { const b = document.createElementNS(NS, 'rect'), r = R[k]; for (const [a, v] of [['x', r.x], ['y', r.y], ['width', r.width], ['height', r.height], ['rx', 14], ['fill', '#fff']]) b.setAttribute(a, v); svg.insertBefore(b, first); });
    const ch = steps.map(([, say]) => ({ say, d: 4 }));
    const cam = (i, small) => { if (i < 0) return full; const r = steps[i][0].map(k => R[k]), x0 = Math.min(...r.map(q => q.x)), x1 = Math.max(...r.map(q => q.x + q.width)), y0 = Math.min(...r.map(q => q.y)), y1 = Math.max(...r.map(q => q.y + q.height)), ar = small ? 1.25 : 1490 / 630; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.min(1490, Math.max(small ? 480 : 900, (x1 - x0) * 1.2, (y1 - y0) * 1.35 * ar)) }; };
    const f = film(root, () => ch, ({ i, u }) => {
      const small = root.clientWidth < 560, ar = small ? 1.25 : 1490 / 630, p = seg(u, 0, .42), a = cam(i - 1, small), b = cam(i, small), dist = Math.hypot(a.x - b.x, a.y - b.y); let c = { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: Math.min(1490, lerp(a.w, b.w, p) + Math.sin(Math.PI * p) * dist * .3) };
      if (i === steps.length - 1) { const q = seg(u, .62, .98); c = { x: lerp(c.x, full.x, q), y: lerp(c.y, full.y, q), w: lerp(c.w, full.w, q) }; }
      const h = c.w / ar, keep = (v, half, lo, hi) => hi - lo <= half * 2 ? (lo + hi) / 2 : clamp(v, lo + half, hi - half), x = keep(c.x, c.w / 2, 40, 1530), y = keep(c.y, h / 2, 195, 825); svg.setAttribute('viewBox', `${x - c.w / 2} ${y - h / 2} ${c.w} ${h}`);
      const cur = steps[i][0], prev = i ? steps[i - 1][0] : [], past = new Set(steps.slice(0, i).flatMap(s => s[0])), end = i === steps.length - 1 ? seg(u, .62, .98) : 0;
      boxes.forEach((g, k) => { const on = cur.includes(k) ? seg(u, .18, .42) : 0, was = past.has(k) ? .62 : .26; g.style.opacity = lerp(lerp(prev.includes(k) ? lerp(1, .62, p) : was, 1, on), 1, end); g.classList.toggle('on', on > .5); });
      edges.forEach(x => { const hop = prev.includes(x.a) && cur.includes(x.b), within = cur.includes(x.a) && cur.includes(x.b), old = past.has(x.a) && past.has(x.b), q = hop ? seg(u, .04, .42) : within ? seg(u, .4, .72) : old ? 1 : 0; x.lit.style.strokeDashoffset = x.len * (1 - q); x.lit.style.opacity = q <= 0 ? 0 : hop || within ? 1 : .35; const go = (hop || within) && q > 0 && q < 1; x.dot.style.opacity = go ? 1 : 0; x.halo.style.opacity = go ? .3 : 0; if (go) { const z = x.e.getPointAtLength(x.len * q); for (const c of [x.dot, x.halo]) { c.setAttribute('cx', z.x); c.setAttribute('cy', z.y); } } });
    });
    addEventListener('resize', f.render);
    addEventListener('beforeprint', () => { svg.setAttribute('viewBox', '40 195 1490 630'); boxes.forEach(b => b.style.opacity = 1); });
  });

  /* ---------- message replay ---------- */
  $$('[data-seq]').forEach(root => {
    const ms = $$('g[data-say]', root), pan = $('.pan', root), parts = ms.map(m => { const l = $('path', m), t = $('.tip', m), n = l.getTotalLength(), b = t.getBBox(); m.insertAdjacentHTML('beforeend', '<circle class="halo" r="13"/><circle class="orb" r="5"/>'); return { m, l, t, n, text: $('text', m), o: $('.orb', m), h: $('.halo', m), alt: m.classList.contains('alt'), from: l.getPointAtLength(0), to: l.getPointAtLength(n) }; }), bars = $$('.active', root);
    const f = film(root, () => ms.map(m => ({ say: m.dataset.say, d: 3.4 })), ({ i, u }) => parts.forEach((p, k) => {
      const q = k < i ? 1 : k > i ? 0 : seg(u, .05, .5); if (!p.alt) { p.l.style.strokeDasharray = p.n; p.l.style.strokeDashoffset = p.n * (1 - q); } else p.l.style.clipPath = 'none';
      p.l.style.opacity = p.alt ? q : q > 0 ? 1 : 0; p.t.style.opacity = k < i ? 1 : seg(q, .9, 1); p.text.style.opacity = k < i ? .75 : k > i ? 0 : seg(u, .12, .4); p.text.style.fontWeight = k === i ? 650 : 400; const go = q > 0 && q < 1, x = lerp(p.from.x, p.to.x, q);
      p.o.style.opacity = go ? 1 : 0; p.h.style.opacity = go ? .3 : 0; for (const c of [p.o, p.h]) { c.setAttribute('cx', x); c.setAttribute('cy', p.from.y); } if (bars[k]) bars[k].style.transform = `scaleY(${k < i ? 1 : k > i ? 0 : seg(u, .42, .95)})`;
      if (go && pan.scrollWidth > pan.clientWidth) pan.scrollLeft = x / 815 * pan.scrollWidth - pan.clientWidth / 2;
    }));
  });

  /* ---------- solution packs: one pack, taken apart ---------- */
  const pk = $('#pack');
  if (pk) {
    const s = stage(pk, w => w < 560 ? 380 : 440), g = s.g, ch = JSON.parse(pk.dataset.ch), A = 2.6, B = 1.65;
    const f = film(pk, () => ch, ({ i, u, amb }) => {
      s.clear(); const small = s.w < 560, sc = s.w / (small ? 8 : 13.6), open = i === 0 ? seg(u, .08, .5) : i === 5 ? 1 - seg(u, .08, .5) : 1, gap = lerp(.2, small ? 1.28 : 1.08, open), yaw = -.5 + .12 * Math.sin(amb * .22) + (i === 5 ? seg(u, .1, .9) * .5 : 0), pt = .52;
      const ox = s.w * (small ? .5 : .42), oy = s.h * (small ? .54 : .5);
      const P = (x, y, z) => { const X = x * Math.cos(yaw) - z * Math.sin(yaw), Z = x * Math.sin(yaw) + z * Math.cos(yaw); return [ox + X * sc, oy + Z * Math.sin(pt) * sc - y * Math.cos(pt) * sc]; };
      const shape = (pts, fill, stroke, w = 1) => { g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
      const cur = i === 5 ? lerp(4, 2, seg(u, 0, .4)) : i ? lerp(i - 1, i, seg(u, 0, .36)) : 0, mid = i === 5 ? lerp(3.2, 2, seg(u, 0, .4)) : lerp(2, cur, .42 * (i ? 1 : open)), back = i === 5 ? seg(u, 0, .4) : 0;
      s.glow(ox, oy + 2.7 * sc, 4.2 * sc, C.blue, .22);
      for (let j = 4; j >= 0; j--) {
        const on = i === 5 ? 1 : j === i ? seg(u, i ? 0 : .35, i ? .34 : .6) : j === i - 1 ? 1 - seg(u, 0, .34) : 0, slide = (i === 5 ? 0 : on) * (small ? .35 : .8), above = clamp(cur - j) * (1 - back), y = (mid - j) * gap + above * (small ? .7 : .55), h = .17, Q = (x, z, up = 0) => P(x + slide, y + h + up, z), lo = (x, z) => P(x + slide, y, z), col = mix(C.blue, C.ice, on), a = .42 + .58 * on;
        const side = Math.sin(yaw) < 0 ? -1 : 1; g.globalAlpha = 1 - .88 * above;
        shape([lo(side * A, -B), lo(side * A, B), Q(side * A, B), Q(side * A, -B)], rgba(mix('9,34,50', col, .35), .95), rgba(col, .5 * a));
        shape([lo(-A, B), lo(A, B), Q(A, B), Q(-A, B)], rgba(mix('9,34,50', col, .5), .95), rgba(col, .5 * a));
        shape([Q(-A, -B), Q(A, -B), Q(A, B), Q(-A, B)], rgba(mix('11,40,58', col, .10 + .16 * on), .93), rgba(col, .75 * a), 1 + on);
        if (on > .02) s.glow(...Q(0, 0), 2.6 * sc, C.ice, .16 * on);
        const show = j === i ? seg(u, .3, .85, x => x) : j < i || i === 5 ? 1 : 0, ink = v => rgba(mix(C.dim, C.ice, on), v * (.35 + .65 * on)); g.lineJoin = 'round';
        if (j === 0) { /* a scenario: one cell picked out of a cluster */
          const r = .5; [[0, 0], ...Array.from({ length: 6 }, (_, k) => [Math.cos(k * TAU / 6 + TAU / 12) * r * 1.8, Math.sin(k * TAU / 6 + TAU / 12) * r * 1.8])].forEach(([x, z], k) => { const e = seg(show, k * .06, k * .06 + .35), p = []; for (let q = 0; q < 6; q++) p.push(Q(x + r * .94 * e * Math.cos(q * TAU / 6), z + r * .94 * e * Math.sin(q * TAU / 6))); shape(p, k ? null : rgba(C.amber, .3 * on * e), k ? ink(.8 * e) : rgba(C.amber, (.4 + .6 * on) * e), 1.5); });
          const z = (amb * .5) % 1, p = []; for (let q = 0; q < 36; q++) p.push(Q((.5 + z * 1.3) * Math.cos(q / 36 * TAU), (.5 + z * 1.0) * Math.sin(q / 36 * TAU))); shape(p, null, rgba(C.amber, (1 - z) * .7 * on), 1.5);
        }
        if (j === 1) [-1.55, 0, 1.55].forEach((x, k) => { /* objectives: gauges closing on a target */
          const e = seg(show, k * .14, k * .14 + .6, out), arc = (R, a0, a1, c, w) => { g.beginPath(); for (let q = 0; q <= 40; q++) { const t = lerp(a0, a1, q / 40), p = Q(x + R * Math.cos(t), R * Math.sin(t)); q ? g.lineTo(...p) : g.moveTo(...p); } g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
          arc(.62, 0, TAU, ink(.3), 1.5); arc(.62, -TAU / 4, -TAU / 4 + TAU * [.8, .65, .9][k] * e, rgba(k === 1 ? C.green : C.ice, .35 + .65 * on), 4); arc(.3, 0, TAU, ink(.5 * e), 1); const t = -TAU / 4 + TAU * [.8, .65, .9][k] * e; if (on > .1) s.glow(...Q(x + .62 * Math.cos(t), .62 * Math.sin(t)), 11, C.ice, on * e);
        });
        if (j === 2) for (let k = 0; k < 5; k++) { /* evolution: columns climbing to Level 4 */
          const e = seg(show, k * .12, k * .12 + .42, out), H = (.14 + k * .17) * e * (.35 + .65 * Math.max(on, 0)) * lerp(.3, 1, open), x = -1.8 + k * .9, w = .26, c = k === 4 ? C.green : C.ice, q = (dx, dz, v) => Q(x + dx * w, dz * w, v);
          shape([q(side, -1, 0), q(side, 1, 0), q(side, 1, H), q(side, -1, H)], rgba(mix('9,34,50', c, .4), .95 * e), null); shape([q(-1, 1, 0), q(1, 1, 0), q(1, 1, H), q(-1, 1, H)], rgba(mix('9,34,50', c, .58), .95 * e), null); shape([q(-1, -1, H), q(1, -1, H), q(1, 1, H), q(-1, 1, H)], rgba(c, (.45 + .5 * on) * e), null);
        }
        const N = [[-1.8, 0], [-.45, -.85], [-.45, .85], [.9, 0], [2, 0]], E = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]];
        if (j === 3 || j === 4) { /* architecture, then the same blocks exchanging messages */
          E.forEach(([a, b], k) => { const e = seg(show, .2 + k * .08, .5 + k * .08); g.strokeStyle = ink((j === 3 ? .9 : .4) * e); g.lineWidth = 1.5; g.beginPath(); g.moveTo(...Q(...N[a])); g.lineTo(...Q(lerp(N[a][0], N[b][0], e), lerp(N[a][1], N[b][1], e))); g.stroke(); });
          N.forEach(([x, z], k) => { const e = seg(show, k * .08, k * .08 + .3, out), w = (j === 3 ? .34 : .17) * e, d = j === 3 ? .26 * e : w; shape([Q(x - w, z - d), Q(x + w, z - d), Q(x + w, z + d), Q(x - w, z + d)], rgba(mix('9,34,50', C.ice, .25 + .4 * on), .98), ink(e), 1.3); });
          if (j === 4 && on > .05) [[0, 1, 3, 4], [4, 3, 2, 0]].forEach((r, k) => { const path = t => { const v = clamp(t) * 3, n = Math.min(2, Math.floor(v)), m = v - n; return Q(lerp(N[r[n]][0], N[r[n + 1]][0], m), lerp(N[r[n]][1], N[r[n + 1]][1], m)); }, p = (amb * .42 + k * .5) % 1; s.comet(path, p, k ? C.green : C.ice, { w: 3, len: .3, a: on * Math.sin(Math.PI * p) ** .4 }); });
        }
        g.globalAlpha = 1; if (!small) { const p = Q(A, 0), x = s.w * .735, yy = s.h * (.2 + j * .15), vis = open * (.45 + .55 * on) * (i === 5 ? open : 1); g.strokeStyle = rgba(col, .5 * vis); g.lineWidth = 1; g.beginPath(); g.moveTo(p[0] + 4, p[1]); g.bezierCurveTo(p[0] + 34, p[1], x - 44, yy, x - 10, yy); if (j === i || above < .5) g.stroke(); s.text(ch[j].name, x, yy, vis, { align: 'left', size: 15, weight: on > .5 ? 700 : 500, back: 1 }); }
      }
      if (i === 5) { const e = seg(u, .45, .8); s.text('One solution pack', s.w / 2, s.h - 44, e, { size: small ? 16 : 19, weight: 650, back: 1 }); } else if (small) s.text(ch[i].name, s.w / 2, 24, seg(u, .1, .35), { size: 15.5, weight: 650, back: 1 });
    }); s.onfit(f.render);
  }

  /* ---------- solution packs: where the thirteen act ---------- */
  const pf = $('#packfilm');
  if (pf) {
    const s = stage(pf, w => w < 560 ? 330 : 430), g = s.g, n = network(s), ch = JSON.parse(pf.dataset.ch), links = $$('#packmap a');
    const at = { IG1503A: [n.cells[0], 1.2], IG1503B: [n.homes[0], .75], IG1503D: [n.R.b, 1.9], IG1504A: [n.cells[0], 1.2], IG1521C: [n.R.olt, 1.6], IG1501: [[-1.7, 1], 4.4], IG1505A: [n.cells[4], 2.15], IG1523A: [n.cells[6], 1.2], IG1523B: [n.core, 1.1], IG1523D: [n.R.b, 1.5], IG1523E: [n.R.c, 1.2], IG1525E: [n.R.c, 1.7], IG1526A: [n.cells[0], 1.2] };
    const zone = { IG1503A: ['radio'], IG1503B: ['access'], IG1503D: ['transport', 'core'], IG1504A: ['radio'], IG1521C: ['access'], IG1501: ['radio', 'access', 'transport', 'core'], IG1523E: ['transport'], IG1525E: ['transport'], IG1526A: ['radio'] }, keys = ['radio', 'access', 'transport', 'core'], lit = (c, k) => c && c.packs.some(([id]) => (zone[id] || []).includes(k)) ? 1 : .28;
    const f = film(pf, () => ch, ({ i, u, amb }) => {
      const c = ch[i], small = s.w < 560, hl = {}; s.clear(); n.camera(amb, { y: s.h * (small ? .7 : .62) }); keys.forEach(k => hl[k] = lerp(i ? lit(ch[i - 1], k) : 1, lit(c, k), seg(u, 0, .3))); n.draw({ amb, hl });
      const leave = i < ch.length - 1 ? 1 - seg(u, .93, 1) : 1;
      c.packs.forEach(([id, nm], k) => {
        const [q, up0] = at[id], up = small ? ({ IG1501: 8.6, IG1505A: 4.1, IG1523A: .9, IG1523D: 3.6, IG1523E: 1.1, IG1503A: 2.6 })[id] ?? up0 : up0, [x, z] = Array.isArray(q) ? q : [q.x, q.z], tower = !Array.isArray(q), y0 = tower ? 1.1 : q === n.core ? 1.3 : .4, t0 = .14 + k * .07, e = seg(u, t0, t0 + .26, out) * leave; if (e <= 0) return;
        const A = n.P(x, id === 'IG1501' ? 0 : y0, z), B = n.P(x, (id === 'IG1501' ? 0 : y0) + up * e, z), col = id === 'IG1501' ? C.green : C.ice;
        const gr = g.createLinearGradient(...A, ...B); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(col, .9 * e)); g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.stroke(); s.glow(...A, 34 * e, col, .5 * e);
        const r = (u - t0) / .4; if (r > 0 && r < 1) { g.strokeStyle = rgba(col, (1 - r) * .8); g.lineWidth = 1.5; g.beginPath(); for (let a = 0; a <= 40; a++) { const p = n.P(x + r * 1.5 * Math.cos(a / 40 * TAU), .03, z + r * 1.5 * Math.sin(a / 40 * TAU)); a ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); }
        if (id === 'IG1501') [n.cells[0], n.R.olt, n.R.b, n.R.c, n.core].forEach((d, j) => { const [dx, dz] = Array.isArray(d) ? d : [d.x, d.z], T = n.P(dx, .5, dz), v = seg(u, .45 + j * .05, .75 + j * .05), fn = t => [lerp(B[0], T[0], t), lerp(B[1], T[1], t) - Math.sin(Math.PI * t) * 14]; g.strokeStyle = rgba(C.green, .3 * v * leave); g.lineWidth = 1; g.beginPath(); for (let a = 0; a <= 20; a++) { const p = fn(a / 20 * v); a ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); if (v > 0 && v < 1) s.comet(fn, v, C.green, { w: 2 }); });
        g.font = `650 ${small ? 12 : 14}px "Segoe UI",system-ui,sans-serif`; const w = Math.max(g.measureText(nm).width, small ? 46 : 56) + (small ? 14 : 24), h = small ? 34 : 42, bx = clamp(B[0], w / 2 + 6, s.w - w / 2 - 6), by = Math.max(h / 2 + 6, B[1] - h / 2);
        g.save(); g.globalAlpha = e; g.shadowColor = rgba(col, .55); g.shadowBlur = 18; g.fillStyle = 'rgba(8,34,50,.94)'; g.beginPath(); g.roundRect(bx - w / 2, by - h / 2, w, h, 8); g.fill(); g.shadowBlur = 0; g.strokeStyle = rgba(col, .9); g.lineWidth = 1.2; g.stroke(); g.restore();
        s.text(nm, bx, by - (small ? 7 : 8), e, { size: small ? 12 : 14, weight: 650 }); s.text(id, bx, by + (small ? 8 : 10), e * .8, { size: small ? 11 : 12 });
      });
      links.forEach(a => a.classList.toggle('now', c.packs.some(([id]) => a.hash === '#' + id) && u > .14));
    }); s.onfit(f.render);
  }

  /* ---------- a sheet of paper, used on the sources page ---------- */
  const sheet = (s, x, y, w, h, o) => {
    const g = s.g, a = o.a ?? 1, on = o.on || 0; if (a <= .01 || w < 2) return; g.save(); g.globalAlpha = a; g.translate(x, y); g.transform(1, o.skew || 0, 0, 1, 0, 0);
    g.shadowColor = rgba(o.color || C.ice, .25 + .55 * on); g.shadowBlur = 10 + 26 * on; const b = g.createLinearGradient(0, -h / 2, 0, h / 2); b.addColorStop(0, '#f7fbfd'); b.addColorStop(1, '#cfe0ea'); g.fillStyle = b; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, w * .04); g.fill(); g.shadowBlur = 0;
    g.fillStyle = `rgb(${o.color ? mix(o.color, '40,90,110', .12) : '106,176,214'})`; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h * .055, [w * .04, w * .04, 0, 0]); g.fill();
    const L = (t, yy, sz, wt, c) => { g.font = `${wt} ${sz}px "Segoe UI",system-ui,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, -w / 2 + w * .1, yy); };
    if (o.title) { L(o.code, -h * .33, w * .155, 700, '#0f3a54'); o.title.forEach((t, k) => L(t, -h * .18 + k * w * .115, w * .088, 500, '#3b5566')); const n = 6, y0 = -h * .18 + o.title.length * w * .115 + h * .02; for (let k = 0; k < n; k++) { const e = clamp((o.write ?? 1) * n - k); g.fillStyle = 'rgba(60,96,118,.30)'; g.fillRect(-w * .4, y0 + k * h * .072, w * .8 * [1, .92, .97, .6, .95, .72][k] * e, Math.max(1, h * .016)); } }
    else { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${o.size}px "Segoe UI",system-ui,sans-serif`; g.fillStyle = '#0f3a54'; g.fillText(o.code, 0, -h * .18); for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(60,96,118,.28)'; g.fillRect(-w * .36, h * (.06 + k * .13), w * [.72, .6, .4][k], 2); } }
    g.restore();
  };

  /* ---------- sources: a flight along the reading path ---------- */
  const rd = $('#reading');
  if (rd) {
    const s = stage(rd, w => w < 560 ? 370 : 440), g = s.g, ch = JSON.parse(rd.dataset.ch), docs = ch.filter(c => c.docs), Z = docs.length;
    const f = film(rd, () => ch, ({ i, u, amb }) => {
      s.clear(); const small = s.w < 560, over = i === Z ? seg(u, .02, .62) : 0, F = s.h * (small ? lerp(1.08, 1.25, over) : 1.42), gapZ = lerp(8, small ? 5.2 : 4.3, over), amp = lerp(1.7, small ? 2 : 4.1, over);
      const T = i === Z ? Z - 1 : i ? lerp(i - 1, i, seg(u, 0, .46)) : 0, sx = t => -Math.cos(t * Math.PI) * amp, cam = { x: lerp(sx(T) * (small ? .95 : .5) + .16 * Math.sin(amb * .5), 0, over), y: lerp(1.75 + .08 * Math.sin(amb * .7), small ? 17 : 12.5, over), z: lerp(T * 8 - 6.3 - (i ? 0 : 5 * (1 - seg(u, 0, .4, out))), small ? -10 : -11.5, over), p: lerp(.03, small ? .76 : .56, over) };
      const V = (x, y, z) => { const dy = y - cam.y, dz = z - cam.z, c = Math.cos(cam.p), q = Math.sin(cam.p), Y = dy * c + dz * q, D = -dy * q + dz * c; return [s.w / 2 + (x - cam.x) * F / D, s.h * .5 - Y * F / D, D]; };
      const seg3 = (a, b, c, al, w) => { if (a[2] < .6 || b[2] < .6) return; g.strokeStyle = rgba(c, al); g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
      for (let k = -8; k <= 8; k++) for (let z = Math.floor(cam.z) + 1; z < cam.z + 36; z += 3) { const a = V(k * 1.6, 0, z), fog = 1 - clamp((z - cam.z) / 36); seg3(a, V(k * 1.6, 0, z + 3), C.blue, .20 * fog, 1); }
      for (let z = Math.ceil(cam.z / 3) * 3; z < cam.z + 36; z += 3) seg3(V(-12.8, 0, z), V(12.8, 0, z), C.blue, .20 * (1 - clamp((z - cam.z) / 36)), 1);
      for (let k = 0; k < 70; k++) { const z = cam.z + 1 + ((hash(k) * 34 - cam.z) % 34 + 34) % 34, p = V((hash(k * 3.3) - .5) * 20, hash(k * 5.1) * 6, z); if (p[2] > 1) s.dot(p[0], p[1], Math.min(2, 9 / p[2]), C.ice, .35 * (1 - p[2] / 36)); }
      /* the path, lit as far as the reader has come */
      const road = t => V(sx(t), .02, t * gapZ), M = 150, done = i === Z ? Z - 1 : T; for (let k = 0; k < M; k++) { const t = -.8 + k / M * (Z - .2), a = road(t), b = road(t + (Z - .2) / M), past = t < done; if (t > Z - 1) break; const w = clamp(22 / a[2], 1, 9), fog = 1 - clamp(a[2] / 42); seg3(a, b, past ? C.ice : C.dim, (past ? .22 : .10) * fog, w * 2.6); seg3(a, b, past ? C.ice : C.dim, (past ? .95 : .45) * fog, past ? w * .5 : w * .25); }
      const order = docs.map((d, k) => k).reverse();
      const tags = []; order.forEach(k => {
        const d = docs[k], z = k * gapZ, on = i === Z ? .35 + .4 * over : k === i ? seg(u, i ? .3 : .15, .6) : k === i - 1 ? 1 - seg(u, 0, .2) : 0, base = V(sx(k), 0, z); if (base[2] < 1.2) return;
        const px = F / base[2], near = clamp((base[2] - 2.2) / 2.4), fog = clamp(1.25 - base[2] / 34, .12, 1) * (i < Z && k > i ? .62 : 1), a = near * fog, rise = i === 0 && k === 0 ? seg(u, 0, .45, out) : 1;
        s.glow(base[0], base[1], px * 1.5, C.ice, .35 * a * (on + .25)); d.docs.forEach((q, j) => { const off = d.docs.length > 1 ? (j ? 1.12 : -1.12) : 0, lift = 1.72 + .07 * Math.sin(amb * 1.1 + k + j * 1.7) + .12 * on, p = V(sx(k) + off, lift * rise, z + (j ? .1 : 0)); sheet(s, p[0], p[1], px * 2.02, px * 2.66 * Math.cos(cam.p), { a, on, code: q[0], title: q.slice(1), write: k === i ? seg(u, .3, .85, x => x) : k < i ? 1 : .0, skew: (sx(k) > 0 ? -1 : 1) * .045 * (1 - on) * (1 - over) + (d.docs.length > 1 ? (j ? -.02 : .02) : 0) }); });
        const lab = Math.max(small ? 12 : 13, Math.min(17, px * .3)); tags.push([`${k + 1}. ${d.name}`, base[0], base[1] + lab * .9 + 6, (i === Z ? over : k === i ? on : .45) * near * (i < Z && k > i ? 0 : 1), lab]);
      });
      tags.forEach(([t, x, y, a, z]) => { if (a < .02) return; g.font = `650 ${z}px "Segoe UI",system-ui,sans-serif`; const w = g.measureText(t).width + z * 1.3; g.fillStyle = rgba('6,26,38', .86 * a); g.beginPath(); g.roundRect(x - w / 2, y - z * .85, w, z * 1.7, z * .85); g.fill(); s.text(t, x, y, a, { size: z, weight: 650 }); });
      if (i && i < Z && u < .5) { const p = seg(u, 0, .46), lo = i - 1; s.comet(t => { const v = road(lerp(lo, i, t)); return v[2] < .8 ? road(lo + Math.max(t, .9)) : v; }, Math.max(p, .86), C.ice, { w: 3.6, len: .4, a: 1 - seg(u, .4, .5) }); }
      if (i === Z) { const p = seg(u, .55, .97); if (p > 0 && p < 1) s.comet(t => road(t * (Z - 1)), p, C.green, { w: 4, len: .25 }); }
    }); s.onfit(f.render);
  }

  /* ---------- sources: thirteen documents, sorted by status ---------- */
  const sh = $('#shelf');
  if (sh) {
    const s = stage(sh, w => w < 560 ? 360 : 330), g = s.g, ch = JSON.parse(sh.dataset.ch), prod = JSON.parse(sh.dataset.prod), pre = JSON.parse(sh.dataset.pre), all = prod.map(c => [c, 1]); [2, 6, 10].forEach((p, k) => all.splice(p, 0, [pre[k], 0]));
    const f = film(sh, () => ch, ({ i, u, amb }) => {
      s.clear(); const small = s.w < 560, W = small ? 56 : 68, H = small ? 64 : 88, st = W + (small ? 7 : 10), sz = small ? 12 : 14, cx = s.w / 2, N = all.length; let a = 0, b = 0;
      const L = small ? cx : s.w * .33, R = small ? cx : s.w * .82, y1 = small ? 74 : 112, y2 = y1 + H + 10, yp = small ? y2 + H + 46 : (y1 + y2) / 2, items = all.map(([code, ok], k) => {
        const t = k / N * TAU + amb * .34 + .4, z = Math.sin(t), cxx = cx + Math.cos(t) * Math.min(s.w * .40, 320), cyy = s.h * .5 + z * s.h * .17, sc = .72 + .28 * z, n = ok ? a++ : b++, tx = ok ? L + ((n % 5) - 2) * st : R + (n - 1) * st, ty = ok ? (n < 5 ? y1 : y2) : yp, d = k * .03, born = i ? 1 : seg(u, d, d + .22, out), m = i ? seg(u, .05 + d, .42 + d) : 0;
        return { code, ok, z: m > 0 ? 2 + m : z, x: lerp(cxx, tx, m), y: lerp(cyy, ty, m) - Math.sin(Math.PI * m) * 46 + (1 - born) * 60, sc: lerp(sc, 1, m) * lerp(.6, 1, born), a: born * lerp(.45 + .55 * (z + 1) / 2, 1, m), m };
      });
      if (i) { const e = seg(u, .1, .5), zone = (x, y, w, h, c) => { g.save(); g.globalAlpha = e; g.fillStyle = rgba(c, .07); g.strokeStyle = rgba(c, .45); g.lineWidth = 1.2; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 12); g.fill(); g.stroke(); g.restore(); }; zone(L, (y1 + y2) / 2, st * 5 + 12, H * 2 + 30, C.green); zone(R, yp, st * 3 + 12, H + 22, C.amber); const ty = small ? y1 - H / 2 - 24 : y1 - H / 2 - 28; s.text(`Production: ${Math.round(prod.length * seg(u, .2, .8, out))}`, L, ty, e, { size: small ? 14 : 17, weight: 650, color: C.green, back: 1 }); s.text(`Pre-production only: ${Math.round(pre.length * seg(u, .3, .8, out))}`, R, yp - H / 2 - 25, e, { size: small ? 14 : 17, weight: 650, color: C.amber, back: 1 }); }
      items.sort((p, q) => p.z - q.z).forEach(p => sheet(s, p.x, p.y, W * p.sc, H * p.sc, { a: p.a, code: p.code, size: sz * p.sc, color: p.m > .5 ? (p.ok ? C.green : C.amber) : undefined, on: Math.sin(Math.PI * p.m) * .8, skew: Math.sin(Math.PI * p.m) * .12 }));
    }); s.onfit(f.render);
  }

  /* ---------- step tracks ---------- */
  $$('[data-steps]').forEach(root => {
    const ol = $('.steps', root), li = $$('li', ol); ol.insertAdjacentHTML('beforeend', '<li class="rail" aria-hidden="true"><i></i><b></b></li>'); const fill = $('.rail i', ol), orb = $('.rail b', ol);
    const f = film(root, () => li.map(l => ({ say: l.dataset.say, name: l.textContent })), ({ i, u }) => {
      const tall = innerWidth <= 680, at = k => tall ? li[k].offsetTop + 9 : li[k].offsetLeft + 9, z = li.length - 1, pos = lerp(at(Math.max(0, i - 1)), at(i), seg(u, 0, .4)), a = at(0), b = at(z);
      ol.style.setProperty('--len', b - a + 'px'); fill.style.transform = `${tall ? 'scaleY' : 'scaleX'}(${(pos - a) / (b - a)})`; orb.style.transform = tall ? `translateY(${pos - a}px)` : `translateX(${pos - a}px)`;
      li.forEach((l, k) => { l.classList.toggle('on', k === i && (u > .3 || !i)); l.classList.toggle('done', k < i); });
    }); addEventListener('resize', f.render);
  });

  /* ---------- charts ---------- */
  $$('.viz:not([data-ch])').forEach(el => { if (calm) return el.classList.add('in'); const nums = $$('.bars:not(#money) .row b', el).map(b => [b, +b.textContent.replace(/\D/g, '')]); nums.forEach(([b]) => b.textContent = '0'); seen(el, () => { el.classList.add('in'); const t0 = performance.now(); const tick = now => { let more = false; nums.forEach(([b, v], k) => { const p = clamp((now - t0 - k * 180) / 1500); b.textContent = Math.round(v * out(p)).toLocaleString('en-US'); more ||= p < 1; }); if (more) requestAnimationFrame(tick); }; if (nums.length) requestAnimationFrame(tick); }, .3); el.settle = () => nums.forEach(([b, v]) => b.textContent = v.toLocaleString('en-US')); });
  addEventListener('beforeprint', () => $$('.viz').forEach(el => { el.classList.add('in'); el.settle && el.settle(); }));

  const profile = $('#profile');
  if (profile) {
    const names = ['Not assessed', 'Manual', 'Assisted', 'Known conditions', 'Adaptive'];
    const draw = () => $$('[id^=state-]').forEach((e, i) => { const row = profile.children[i], v = +e.value; $$('i', row).forEach((c, k) => c.classList.toggle('fill', k < v)); $('em', row).textContent = names[v]; });
    $('#assessment').addEventListener('change', draw); $('#clear').addEventListener('click', () => setTimeout(draw)); draw();
  }
  const money = $('#money');
  if (money) {
    const val = id => Number($('#' + id).value), fmt = n => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n), now = [0, 0, 0, 0]; let raf = 0;
    const draw = () => {
      const hours = val('cases') * val('eligibility') / 100 * (val('targetzt') - val('baselinezt')) / 100 * val('minutes') / 60, gross = hours * val('hourly'), real = gross * val('realize') / 100, cost = val('annualcost'), all = [gross, real, cost, real - cost];
      const bad = $('#out-net').textContent === '—', max = Math.max(...all.map(Math.abs), 1), from = [...now], t0 = performance.now(), rows = $$('.row', money); cancelAnimationFrame(raf);
      rows.forEach((r, i) => { const b = $('i', r); b.style.width = bad ? 0 : 100 * Math.abs(all[i]) / max + '%'; b.classList.toggle('neg', all[i] < 0); });
      const tick = t => { const p = calm ? 1 : clamp((t - t0) / 700); rows.forEach((r, i) => { now[i] = bad ? 0 : lerp(from[i], all[i], out(p)); $('b', r).textContent = bad ? '—' : fmt(p === 1 ? all[i] : now[i]); }); if (p < 1) raf = requestAnimationFrame(tick); }; tick(t0);
    };
    $$('[data-calc]').forEach(e => e.addEventListener('input', draw)); $('#clear').addEventListener('click', () => setTimeout(draw)); draw();
  }
  const map = $('#packmap'), cat = $('#category');
  if (map && cat) cat.addEventListener('change', () => $$('a', map).forEach(a => a.classList.toggle('dim', cat.value !== 'all' && a.dataset.category !== cat.value)));
})();
