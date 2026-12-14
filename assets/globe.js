// Europe Votes: the 3D globe. An orthographic projection of data/globe.json, drawn on a canvas with d3-geo.
// Drag or swipe to turn it; zoom with the mouse wheel, a pinch or the +/− buttons.
// The globe sits on a landing view that does not scroll, so it can take every gesture.
window.makeGlobe = function (canvas, world, opt) {
  const ctx = canvas.getContext('2d');
  const obj = world.objects.countries;
  const iso = g => g.properties && g.properties.iso;
  const all = topojson.feature(world, obj).features;
  const eu = all.filter(iso);
  const euFC = { type: 'FeatureCollection', features: eu };
  const otherFC = { type: 'FeatureCollection', features: all.filter(f => !iso(f)) };
  const bordersEU = topojson.mesh(world, obj, (a, b) => a !== b && (iso(a) || iso(b)));
  const bordersOther = topojson.mesh(world, obj, (a, b) => a !== b && !iso(a) && !iso(b));
  const byId = Object.fromEntries(eu.map(f => [iso(f), f]));
  const sphere = { type: 'Sphere' }, grat = d3.geoGraticule10();
  // Label point of a country: the centre of its largest piece, so France is not pulled towards French Guiana.
  const main = f => f.geometry.type === 'Polygon' ? f : { type: 'Feature', geometry: { type: 'Polygon', coordinates: f.geometry.coordinates.reduce((a, p) => d3.geoArea({ type: 'Polygon', coordinates: p }) > d3.geoArea({ type: 'Polygon', coordinates: a }) ? p : a) } };
  const mainland = Object.fromEntries(eu.map(f => [iso(f), main(f)]));
  const cen = Object.fromEntries(eu.map(f => [iso(f), d3.geoCentroid(mainland[iso(f)])]));
  const tiny = ['LU', 'MT', 'CY'];
  const starred = new Set(opt.starred || []);

  // precision(0): the outlines are dense enough, and skipping d3's resampling halves the drawing time.
  const proj = d3.geoOrthographic().clipAngle(90).precision(0);
  const path = d3.geoPath(proj, ctx);
  const HOME = [-13, -51]; // rotation that puts 13°E, 51°N (central Europe) in front
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, R0 = 1, homeZoom = 1, zoom = 1, rot = HOME.slice(), hot = null, col = {}, frame = 0, anim = null;

  // Colours come from the CSS custom properties, resolved through a hidden probe so light-dark() works.
  const probe = document.createElement('i'); probe.hidden = true; canvas.parentNode.appendChild(probe);
  const css = v => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const rgba = (c, a) => { const n = c.match(/[\d.]+/g) || [0, 0, 0]; return `rgba(${n[0]},${n[1]},${n[2]},${a})`; };
  function colours() {
    col = { sea: css('--sea'), land: css('--gland'), eu: css('--geu'), edge: css('--edge'), line: css('--line'), y: css('--y'), ink: css('--ink'), glow: css('--glow') };
    col.dark = matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light' || document.documentElement.dataset.theme === 'dark';
  }

  function size() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return; // the map tab is hidden: wait until it is shown
    W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    R0 = Math.min(W, H) / 2;
    // Starting zoom: Europe fills most of the box, but on wide screens the rim of the globe stays in view.
    const fit = Math.min(0.92 * H / 0.66, 0.92 * W / 0.62) / R0;
    const old = homeZoom; homeZoom = Math.min(fit, W > 860 ? 1.55 : 2.4);
    zoom = zoom === old ? homeZoom : zoom;
    if (!started) { started = true; intro(); }
    draw();
  }
  const centre = () => [-rot[0], -rot[1]];
  const R = () => R0 * zoom;
  function setProj() {
    // On wide screens the globe sits right of centre, leaving room for the heading on the left.
    proj.rotate([rot[0], rot[1], 0]).scale(R()).translate([W > 860 ? W * 0.57 : W / 2, H / 2]);
  }
  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, q = i % 2 ? r * 0.45 : r; ctx[i ? 'lineTo' : 'moveTo'](x + q * Math.cos(a), y + q * Math.sin(a)); }
    ctx.closePath(); ctx.fillStyle = col.y; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = col.ink; ctx.stroke();
  }
  function draw() {
    frame = 0;
    if (!W) return;
    setProj();
    const [cx, cy] = proj.translate(), r = proj.scale();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Atmosphere: a soft halo just outside the rim
    let g = ctx.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.14);
    g.addColorStop(0, col.glow); g.addColorStop(1, rgba(col.glow, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 1.14, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); path(sphere); ctx.fillStyle = col.sea; ctx.fill();
    ctx.beginPath(); path(grat); ctx.strokeStyle = col.dark ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.6)'; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.beginPath(); path(otherFC); ctx.fillStyle = col.land; ctx.fill();
    ctx.beginPath(); path(bordersOther); ctx.strokeStyle = col.line; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.beginPath(); path(euFC); ctx.fillStyle = col.eu; ctx.fill();
    if (hot) { ctx.beginPath(); path(byId[hot]); ctx.fillStyle = col.y; ctx.fill(); }
    // Luxembourg, Malta and Cyprus are hard to spot, so a picked one also gets a yellow ring.
    const ring = hot && tiny.includes(hot) && at(hot);
    if (ring) { ctx.beginPath(); ctx.arc(ring[0], ring[1], 14, 0, 2 * Math.PI); ctx.lineWidth = 3; ctx.strokeStyle = col.y; ctx.stroke(); }
    ctx.beginPath(); path(bordersEU); ctx.strokeStyle = col.edge; ctx.lineWidth = 0.9; ctx.stroke();
    // Light from the upper left, shade towards the rim: this is what makes the disc read as a ball.
    g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.05, cx, cy, r);
    g.addColorStop(0, col.dark ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.35)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, col.dark ? 'rgba(0,0,0,.45)' : 'rgba(11,35,80,.18)');
    ctx.beginPath(); path(sphere); ctx.fillStyle = g; ctx.fill();
    const s = Math.max(6, Math.min(12, 4 + 2.5 * zoom * R0 / 200));
    for (const id of starred) if (cen[id] && d3.geoDistance(cen[id], centre()) < 1.4) { const [x, y] = proj(cen[id]); star(x, y, s); }
    opt.onView && opt.onView();
  }
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
  const clampZoom = z => Math.max(0.55, Math.min(homeZoom * 6, z));

  // Which EU country is under this point of the canvas?
  function hit(x, y) {
    setProj();
    const [cx, cy] = proj.translate();
    if (Math.hypot(x - cx, y - cy) > R()) return null;
    const p = proj.invert([x, y]);
    if (!p) return null;
    for (const f of eu) if (d3.geoContains(f, p)) return iso(f);
    // Luxembourg, Malta and Cyprus are only a few pixels wide: accept a near miss.
    let best = null, bd = 16;
    for (const id of tiny) { const q = at(id); if (q) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = id; } } }
    return best;
  }
  function at(id) {
    if (!cen[id] || d3.geoDistance(cen[id], centre()) > 1.45) return null;
    setProj(); return proj(cen[id]);
  }

  // Smooth turns: used for the opening move, "Back to Europe" and when a country is picked from the list.
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function tween(toRot, toZoom, ms, done) {
    if (anim) cancelAnimationFrame(anim.raf);
    const r0 = rot.slice(), z0 = zoom;
    let dl = toRot[0] - r0[0]; dl = ((dl + 540) % 360) - 180; // the short way round
    if (reduce || ms === 0) { rot = [r0[0] + dl, toRot[1]]; zoom = toZoom; anim = null; draw(); done && done(); return; }
    const t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), k = ease(t);
      rot = [r0[0] + dl * k, r0[1] + (toRot[1] - r0[1]) * k];
      zoom = z0 * Math.pow(toZoom / z0, k);
      draw();
      if (t < 1) anim.raf = requestAnimationFrame(step); else { anim = null; done && done(); }
    };
    anim = { raf: requestAnimationFrame(step) };
  }
  const stop = () => { if (anim) { cancelAnimationFrame(anim.raf); anim = null; } };
  const atHome = () => Math.abs(((rot[0] - HOME[0] + 540) % 360) - 180) < 2 && Math.abs(rot[1] - HOME[1]) < 2 && Math.abs(zoom / homeZoom - 1) < 0.05;

  // Pointer input: one finger or the mouse turns the globe, two fingers pinch to zoom.
  const pts = new Map();
  let drag = null, pinch = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    stop();
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, rot: rot.slice(), moved: false };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom }; drag = null; }
  });
  canvas.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    if (pinch && pts.size === 2) {
      const [p, q] = [...pts.values()];
      zoom = clampZoom(pinch.zoom * Math.hypot(p[0] - q[0], p[1] - q[1]) / pinch.d); redraw(); return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) { drag.moved = true; canvas.setPointerCapture(e.pointerId); canvas.classList.add('drag'); opt.onHover && opt.onHover(null); }
      const k = 180 / Math.PI / R();
      rot = [drag.rot[0] + dx * k, Math.max(-85, Math.min(85, drag.rot[1] - dy * k))];
      redraw(); return;
    }
    if (e.pointerType === 'mouse') {
      const id = hit(x, y);
      canvas.style.cursor = id ? 'pointer' : '';
      opt.onHover && opt.onHover(id, x, y);
    }
  });
  const end = e => {
    const b = canvas.getBoundingClientRect();
    if (e.type === 'pointerup' && drag && !drag.moved && pts.size === 1) opt.onPick && opt.onPick(hit(e.clientX - b.left, e.clientY - b.top), e.clientX - b.left, e.clientY - b.top);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!pts.size) { drag = null; canvas.classList.remove('drag'); opt.onMoved && opt.onMoved(atHome()); }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !drag) opt.onHover && opt.onHover(null); });
  // The wheel zooms (a trackpad pinch arrives as a wheel event too).
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); stop();
    const d = Math.max(-120, Math.min(120, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY)); // Firefox counts in lines
    zoom = clampZoom(zoom * Math.exp(-d * 0.0025)); redraw();
    opt.onMoved && opt.onMoved(atHome());
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: [5, 0], ArrowRight: [-5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
    if (k) { e.preventDefault(); stop(); rot = [rot[0] + k[0] / zoom, Math.max(-85, Math.min(85, rot[1] + k[1] / zoom))]; redraw(); }
    else if (e.key === '+' || e.key === '=') api.zoomBy(1.4);
    else if (e.key === '-') api.zoomBy(1 / 1.4);
    else if (e.key === '0' || e.key === 'Home') api.home();
    else return;
    opt.onMoved && opt.onMoved(atHome());
  });

  const api = {
    highlight(id) { if (hot !== id) { hot = id; redraw(); } },
    at,
    zoomBy(f) { tween(rot, clampZoom(zoom * f), 250, () => opt.onMoved && opt.onMoved(atHome())); },
    home() { tween(HOME, homeZoom, 900, () => opt.onMoved && opt.onMoved(true)); },
    // Turn the picked country to the front, then call done().
    flyTo(id, done) {
      const c = cen[id]; if (!c) return done && done();
      tween([-c[0], Math.max(-85, Math.min(85, -c[1] + 6))], Math.max(zoom, homeZoom * (tiny.includes(id) ? 2.5 : 1)), 800, () => { opt.onMoved && opt.onMoved(atHome()); done && done(); });
    },
  };

  // Opening move, the first time the globe is on screen: it swings in from the Atlantic and settles on Europe.
  let started = false;
  function intro() { if (!reduce) { rot = [40, -18]; zoom = homeZoom * 0.55; tween(HOME, homeZoom, 1600); } }
  colours();
  new ResizeObserver(size).observe(canvas);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { colours(); redraw(); });
  size();
  return api;
};
