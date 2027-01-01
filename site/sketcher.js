// Krayon Sketcher model: pure functions, no DOM. Inches, pounds, degrees, seconds. Speeds in ft/s.
// Robot frame: x = 0 at the middle of the frame, +x toward the front, y = 0 at the carpet.
const KM = (() => {
const G = 32.174, D2R = Math.PI / 180, SLACK = 1, CARRIAGE = 4, OVERLAP = 4;
const num = (v, d = 0) => { const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v); return v === null || v === undefined || !Number.isFinite(n) ? d : n; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let seq = 0;
const uid = p => p + Date.now().toString(36) + (seq++).toString(36) + Math.floor(Math.random() * 1296).toString(36);

// ---------- transforms ----------
const at = (t, x, y) => { const c = Math.cos(t.r), s = Math.sin(t.r); return { x: t.x + c * x - s * y, y: t.y + s * x + c * y }; };
const join = (t, x, y, r) => ({ ...at(t, x, y), r: t.r + r });
const inv = (t, x, y) => { const c = Math.cos(t.r), s = Math.sin(t.r), dx = x - t.x, dy = y - t.y; return { x: c * dx + s * dy, y: -s * dx + c * dy }; };
const box = (t, x0, y0, x1, y1) => [at(t, x0, y0), at(t, x1, y0), at(t, x1, y1), at(t, x0, y1)];
const ring = (c, r, n = 20) => Array.from({ length: n }, (_, i) => ({ x: c.x + r * Math.cos(2 * Math.PI * i / n), y: c.y + r * Math.sin(2 * Math.PI * i / n) }));

// ---------- joints ----------
// Each pose stores joint values by part id. A part with no stored value uses its own default (j0).
const joint = (pose, p) => num(pose.j && pose.j[p.id], num(p.j0));
const speedOf = (pose, p) => num(pose.j && pose.j[p.id + ':v'], num(p.speed, 25));
const frameOf = d => d.parts.find(p => p.type === 'frame');
const lerpPose = (d, a, b, t) => {
  const j = {}, L = (u, v) => u + (v - u) * t;
  for (const p of d.parts) {
    if (p.type === 'arm' || p.type === 'elevator' || p.type === 'shooter') j[p.id] = L(joint(a, p), joint(b, p));
    if (p.type === 'shooter') j[p.id + ':v'] = L(speedOf(a, p), speedOf(b, p));
  }
  return { ...b, x: L(num(a.x), num(b.x)), lift: L(num(a.lift), num(b.lift)), j };
};

// ---------- forward kinematics ----------
// Returns, in the robot frame: anchor transform per part, child transform per part, outline shapes, point masses.
function fk(d, pose) {
  const by = Object.fromEntries(d.parts.map(p => [p.id, p])), T = {}, C = {}, shapes = [], masses = [], ends = {};
  const root = { x: 0, y: 0, r: 0 };
  const child = (id, seen) => {
    if (!id || !by[id] || seen.has(id)) return root;
    if (!C[id]) place(by[id], new Set(seen).add(id));
    return C[id] || root;
  };
  function place(p, seen) {
    if (T[p.id]) return;
    const par = p.type === 'frame' ? root : child(p.parent, seen || new Set([p.id]));
    if (p.type === 'frame') { T[p.id] = C[p.id] = root; ends[p.id] = { x: 0, y: p.bottom }; }
    else if (p.type === 'elevator') {
      const t = T[p.id] = join(par, p.x, p.y, -num(p.tilt) * D2R);
      const v = joint(pose, p);
      C[p.id] = join(t, 0, v + CARRIAGE / 2, 0);
      ends[p.id] = C[p.id];
    } else if (p.type === 'arm') {
      const t = T[p.id] = join(par, p.x, p.y, joint(pose, p) * D2R);
      C[p.id] = join(t, p.len, 0, 0);
      ends[p.id] = C[p.id];
    } else if (p.type === 'shooter') { T[p.id] = C[p.id] = join(par, p.x, p.y, joint(pose, p) * D2R); ends[p.id] = T[p.id]; }
    else { T[p.id] = C[p.id] = join(par, p.x, p.y, num(p.rot) * D2R); ends[p.id] = T[p.id]; }
  }
  d.parts.forEach(p => place(p));
  const add = (p, pts, o = {}) => shapes.push({ part: p.id, type: p.type, pts, ...o });
  const m = (x, y, w) => { if (w > 0) masses.push({ x, y, w }); };
  for (const p of d.parts) {
    const t = T[p.id];
    if (p.type === 'frame') {
      const h = p.L / 2, r = p.wheelD / 2, lo = num(d.limits.bumpLo, 2.5), hi = num(d.limits.bumpHi, 5.75);
      add(p, box(root, -h, p.bottom, h, p.bottom + p.h), { main: 1 });
      for (const s of [-1, 1]) add(p, ring({ x: s * p.wheelbase / 2, y: r }, r), { wheel: { x: s * p.wheelbase / 2, y: r, r } });
      if (p.bumper > 0) { add(p, box(root, h, lo, h + p.bumper, hi), { bumper: 1 }); add(p, box(root, -h - p.bumper, lo, -h, hi), { bumper: 1 }); }
      m(num(p.cgx), p.bottom + p.h / 2, p.weight);
      m(num(p.batteryX), p.bottom + 4, num(p.battery, 13));
      m(0, (lo + hi) / 2, num(p.bumperWeight, 15));
    } else if (p.type === 'box') { add(p, box(t, -p.w / 2, -p.h / 2, p.w / 2, p.h / 2)); m(t.x, t.y, p.weight); }
    else if (p.type === 'roller') { add(p, ring(t, p.d / 2), { circle: { x: t.x, y: t.y, r: p.d / 2 } }); m(t.x, t.y, p.weight); }
    else if (p.type === 'piece') {
      if (p.shape === 'tube') add(p, box(t, -p.len / 2, -p.d / 2, p.len / 2, p.d / 2));
      else add(p, ring(t, p.d / 2), { circle: { x: t.x, y: t.y, r: p.d / 2 } });
      m(t.x, t.y, p.weight);
    } else if (p.type === 'arm') {
      const k = num(p.thick, 2) / 2, c = at(t, p.len / 2, 0);
      add(p, box(t, 0, -k, p.len, k)); m(c.x, c.y, p.weight);
    } else if (p.type === 'shooter') { const s = num(p.size, 8); add(p, box(t, -s, -s / 2.6, 0, s / 2.6)); const c = at(t, -s / 2, 0); m(c.x, c.y, p.weight); }
    else if (p.type === 'elevator') {
      const v = joint(pose, p), n = Math.round(p.stages), k = num(p.w, 3) / 2, each = p.weight / (n + 1);
      for (let i = 0; i <= n; i++) {
        const up = v * i / (n + 1), kk = k * (1 - 0.18 * i / Math.max(1, n)), c = at(t, 0, up + p.h / 2);
        add(p, box(t, -kk, up, kk, up + p.h), { stage: i }); m(c.x, c.y, each);
      }
      add(p, box(t, -k - 0.8, v, k + 0.8, v + CARRIAGE), { carriage: 1 });
      m(C[p.id].x, C[p.id].y, num(p.carriageWeight, 3));
    }
  }
  return { T, C, ends, shapes, masses };
}

// ---------- size, weight, balance ----------
function extents(d, pose, k = fk(d, pose)) {
  const f = frameOf(d), h = f.L / 2; let top = 0, low = Infinity, front = -Infinity, back = Infinity, topPart, frontPart, backPart, lowPart;
  for (const s of k.shapes) {
    for (const p of s.pts) {
      if (p.y > top) { top = p.y; topPart = s.part; }
      if (p.y < low) { low = p.y; lowPart = s.part; }
      if (s.bumper) continue;
      if (p.x > front) { front = p.x; frontPart = s.part; }
      if (p.x < back) { back = p.x; backPart = s.part; }
    }
  }
  return { top, low, front, back, extFront: Math.max(0, front - h), extBack: Math.max(0, -h - back), topPart, frontPart, backPart, lowPart };
}
const legalWeight = d => d.parts.reduce((s, p) => s + (p.type === 'piece' ? 0 : num(p.weight) + (p.type === 'elevator' ? num(p.carriageWeight, 3) : 0)), 0);
const cg = masses => { const w = masses.reduce((s, m) => s + m.w, 0); return w ? { x: masses.reduce((s, m) => s + m.x * m.w, 0) / w, y: masses.reduce((s, m) => s + m.y * m.w, 0) / w, w } : { x: 0, y: 0, w: 0 }; };
// Rigid robot on four wheels. It starts to lift when (acceleration / g) = (distance from CG to the wheel line) / (CG height).
function tipping(d, k) {
  const c = cg(k.masses), half = frameOf(d).wheelbase / 2, front = half - c.x, back = half + c.x;
  return { cg: c, front, back, stable: front > 0 && back > 0, brake: c.y > 0 ? G * front / c.y : Infinity, launch: c.y > 0 ? G * back / c.y : Infinity };
}

// ---------- field geometry ----------
const toField = (pose, p) => ({ x: num(pose.x) + (pose.face < 0 ? -1 : 1) * p.x, y: p.y + num(pose.lift) });
const shapePoly = s => s.kind === 'circle' ? ring(s, s.r, 24) : s.kind === 'line' || s.kind === 'mark' ? [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }]
  : [{ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, { x: s.x + s.w, y: s.y + s.h }, { x: s.x, y: s.y + s.h }];
// Separating axis test for convex outlines (a two point outline is a line). Returns overlap depth, or 0.
function overlap(a, b) {
  let depth = Infinity;
  for (const q of [a, b]) for (let i = 0; i < q.length; i++) {
    const p = q[i], n = q[(i + 1) % q.length], ex = n.x - p.x, ey = n.y - p.y, L = Math.hypot(ex, ey);
    if (!L) continue;
    for (const [ax, ay] of q.length === 2 ? [[-ey / L, ex / L], [ex / L, ey / L]] : [[-ey / L, ex / L]]) {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const v of a) { const s = v.x * ax + v.y * ay; a0 = Math.min(a0, s); a1 = Math.max(a1, s); }
      for (const v of b) { const s = v.x * ax + v.y * ay; b0 = Math.min(b0, s); b1 = Math.max(b1, s); }
      const o = Math.min(a1 - b0, b1 - a0);
      if (o <= 1e-6) return 0;
      depth = Math.min(depth, o);
    }
  }
  return depth;
}
const visible = (d, pose) => d.field.shapes.filter(s => !s.group || !pose.scene || pose.scene === 'All' || s.group === pose.scene);
const isSolid = s => s.kind !== 'target' && s.kind !== 'mark' && s.solid !== false;
function collisions(d, pose, k = fk(d, pose), solids = visible(d, pose).filter(isSolid)) {
  const out = [];
  for (const s of solids) { const b = shapePoly(s);
    for (const r of k.shapes) { const o = overlap(r.pts.map(p => toField(pose, p)), b); if (o > 0.1) out.push({ part: r.part, shape: s, depth: o, bumper: !!r.bumper }); } }
  return out;
}
const inside = (p, t, slack = SLACK) => p.x >= t.x - slack && p.x <= t.x + t.w + slack && p.y >= t.y - slack && p.y <= t.y + t.h + slack;
// Distance along the driving direction from the front bumper to the near edge of a target. Negative means the bumper is past it.
function bumperGap(d, pose, t) {
  const f = frameOf(d), dir = pose.face < 0 ? -1 : 1, centre = t.x + t.w / 2, side = (centre - pose.x) >= 0 ? 1 : -1;
  const nose = num(pose.x) + side * (f.L / 2 + num(f.bumper)), near = side > 0 ? t.x : t.x + t.w;
  return { gap: side * (near - nose), front: side === dir };
}
function intervals(lo, hi, step, ok) {
  const out = []; let open = null, prev = lo, was = false;
  const edge = (a, b, va) => { for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (ok(m) === va) a = m; else b = m; } return (a + b) / 2; };
  for (let x = lo; x <= hi + 1e-9; x += step) {
    const v = ok(x);
    if (v && !was) open = x === lo ? lo : edge(prev, x, false);
    if (!v && was) { out.push([open, edge(prev, x, true)]); open = null; }
    was = v; prev = x;
  }
  if (was) out.push([open, prev]);
  return out;
}
const widest = a => a.reduce((b, i) => !b || i[1] - i[0] > b[1] - b[0] ? i : b, null);
const pick = (a, x) => a.find(i => x >= i[0] - 1e-6 && x <= i[1] + 1e-6) || widest(a);
// The robot (with bumpers) must stay between the two ends of the field, when the field length is known.
const onField = (d, x) => { const f = frameOf(d), h = f.L / 2 + num(f.bumper), len = d.field.length; return !len || (x - h >= -0.01 && x + h <= len + 0.01); };
function reach(d, pose, partId, t) {
  const k = fk(d, pose), e = k.ends[partId]; if (!e) return null;
  const p = toField(pose, e), dir = pose.face < 0 ? -1 : 1, solids = visible(d, pose).filter(isSolid);
  const cx = clamp(p.x, t.x, t.x + t.w), cy = clamp(p.y, t.y, t.y + t.h), hOk = p.y >= t.y - SLACK && p.y <= t.y + t.h + SLACK;
  const fits = x => { const q = { ...pose, x }; return onField(d, x) && inside(toField(q, e), t) && !collisions(d, q, k, solids).length; };
  const x0 = t.x - SLACK - dir * e.x, x1 = t.x + t.w + SLACK - dir * e.x;
  const range = hOk ? widest(intervals(Math.min(x0, x1), Math.max(x0, x1), 0.25, fits)) : null;
  const gaps = range ? range.map(x => bumperGap(d, { ...pose, x }, t).gap).sort((a, b) => a - b) : null;
  return { point: p, hit: inside(p, t), dx: cx - p.x, dy: cy - p.y, heightOk: hOk, range, gaps };
}

// ---------- shots ----------
// Drag model: force = 1/2 * rho * Cd * A * v^2, opposite to the motion, constant Cd, no spin lift, still air.
// Acceleration per (ft/s)^2 for a ball: k = rho * Cd * (pi d^2 / 4) / (2 m), with d in feet and m in pounds mass.
const dragK = (dIn, lb, cd, rho = 0.0765) => lb > 0 ? rho * cd * Math.PI * (dIn / 12) ** 2 / 4 / (2 * lb) : 0;
// Fourth order Runge-Kutta. Starts at (0, y0 inches). Returns points {x, y inches, vx, vy ft/s, t}. dir = -1 shoots toward -x.
function flight({ y0, angle, speed, k, dir = 1, dt = 0.01, floor = 0, maxT = 5 }) {
  let s = [0, y0 / 12, speed * Math.cos(angle * D2R) * dir, speed * Math.sin(angle * D2R)], t = 0;
  const f = ([, , vx, vy]) => { const v = Math.hypot(vx, vy); return [vx, vy, -k * v * vx, -G - k * v * vy]; };
  const go = (a, b, h) => a.map((v, i) => v + b[i] * h), out = [{ x: 0, y: y0, vx: s[2], vy: s[3], t: 0 }];
  while (t < maxT) {
    const a = f(s), b = f(go(s, a, dt / 2)), c = f(go(s, b, dt / 2)), e = f(go(s, c, dt));
    s = s.map((v, i) => v + dt / 6 * (a[i] + 2 * b[i] + 2 * c[i] + e[i])); t += dt;
    out.push({ x: s[0] * 12, y: s[1] * 12, vx: s[2], vy: s[3], t });
    if (s[1] * 12 < floor) break;
  }
  return out;
}
const opening = t => t.open || (t.h > t.w ? 'side' : 'top');
const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, u = L ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L, 0, 1) : 0; return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy); };
// How far a ball centre is from a shape's outline. Inside a filled shape counts as 0.
function clearTo(p, s) {
  if (s.kind === 'circle') return Math.max(0, Math.hypot(p.x - s.x, p.y - s.y) - s.r);
  const q = shapePoly(s);
  if (q.length === 2) return segDist(p, q[0], q[1]);
  if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) return 0;
  return Math.min(...q.map((a, i) => segDist(p, a, q[(i + 1) % q.length])));
}
// Does this path put a ball of radius r through the opening? shift = field x of the exit point.
// The whole ball must clear both edges, and must not touch a solid shape first.
function judge(path, shift, t, r, solids) {
  const side = opening(t) === 'side', Y = t.y + t.h;
  const rim = side ? [{ x: 0, y: t.y }, { x: 0, y: t.y + t.h }] : [{ x: t.x, y: Y }, { x: t.x + t.w, y: Y }];
  const P = q => ({ x: q.x + shift, y: q.y });
  let topY = -Infinity;
  for (let i = 1; i < path.length; i++) {
    const a = P(path[i - 1]), b = P(path[i]); topY = Math.max(topY, a.y, b.y);
    let u = null;
    if (!side) { if (a.y >= Y && b.y < Y) u = (a.y - Y) / (a.y - b.y); }
    else { const X = path[i].vx > 0 ? t.x : t.x + t.w; rim[0].x = rim[1].x = X; if ((a.x - X) * (b.x - X) <= 0 && a.x !== b.x) u = (X - a.x) / (b.x - a.x); }
    const stop = u === null ? b : { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    for (const s of solids) if (Math.min(clearTo(stop, s), ...(s.kind === 'circle' ? [] : shapePoly(s).map(c => segDist(c, a, stop)))) < r - 0.05) return { hit: false, why: 'blocked', by: s.label || 'a field shape', at: stop, end: i };
    // Rim test on the way in: the nearest the ball centre comes to each edge along this step.
    const brush = rim.some(e => segDist(e, a, stop) < r - 0.05);
    if (u !== null) {
      const q = path[i], ang = Math.atan2(Math.abs(q.vy), Math.abs(q.vx)) / D2R, along = side ? stop.y : stop.x, lo = side ? t.y : t.x, hi = side ? Y : t.x + t.w;
      const res = { at: stop, end: i, entry: ang, speed: Math.hypot(q.vx, q.vy), time: q.t };
      if (!brush && along >= lo + r && along <= hi - r) return { hit: true, margin: Math.min(along - lo - r, hi - r - along), ...res };
      if (along > lo - r && along < hi + r) return { hit: false, why: 'rim', ...res };
      if (side) return { hit: false, why: along < lo ? 'low' : 'high', off: along < lo ? lo - along : along - hi, ...res };
      const far = (along < lo ? -1 : 1) * Math.sign(q.vx || 1);
      return { hit: false, why: far < 0 ? 'short' : 'long', off: along < lo ? lo - along : along - hi, ...res };
    }
    if (!side && brush) return { hit: false, why: 'rim', at: stop, end: i };
  }
  const e = P(path[path.length - 1]);
  return { hit: false, why: side ? 'short' : 'under', apex: topY, off: Math.max(0, Y - topY), at: e, end: path.length - 1 };
}
function shotSetup(d, pose, partId) {
  const p = d.parts.find(q => q.id === partId) || d.parts.find(q => q.type === 'shooter'); if (!p || p.type !== 'shooter') return null;
  const k = fk(d, pose), e = k.ends[p.id], pc = d.piece || {};
  return { part: p, k, exit: e, angle: e.r / D2R, speed: speedOf(pose, p), dir: pose.face < 0 ? -1 : 1, r: num(pc.d, 6) / 2, drag: dragK(num(pc.d, 6), num(pc.weight, 0.5), num(d.air && d.air.cd, 0.5), num(d.air && d.air.rho, 0.0765)) };
}
function shoot(d, pose, partId, t, over = {}) {
  const s = { ...shotSetup(d, pose, partId), ...over }; if (!s.part) return null;
  const y0 = s.exit.y + num(pose.lift), path = flight({ y0, angle: s.angle, speed: s.speed, k: s.drag, dir: s.dir, floor: s.r }), shift = num(pose.x) + s.dir * s.exit.x;
  const solids = visible(d, pose).filter(isSolid);
  return { ...s, path, shift, result: t ? judge(path, shift, t, s.r, solids) : null };
}
// Safe zone: robot positions where this exact angle and speed still scores and the robot itself fits there.
function safeZone(d, pose, partId, t) {
  const s = shoot(d, pose, partId, null); if (!s) return null;
  const solids = visible(d, pose).filter(isSolid), mid = t.x + t.w / 2, span = 480;
  const good = x => judge(s.path, x + s.dir * s.exit.x, t, s.r, solids).hit;
  const lo = s.dir > 0 ? mid - span : mid - 24, hi = s.dir > 0 ? mid + 24 : mid + span;
  const free = x => onField(d, x) && !collisions(d, { ...pose, x }, s.k, solids).length;
  const all = intervals(lo, hi, 1, x => good(x) && free(x));
  const best = widest(all); if (!best) return { best: null, all, wasBlocked: intervals(lo, hi, 2, good).length > 0  };
  const gaps = best.map(x => bumperGap(d, { ...pose, x }, t).gap).sort((a, b) => a - b);
  return { best, all, gaps, width: best[1] - best[0], now: pose.x >= best[0] - 0.01 && pose.x <= best[1] + 0.01 };
}
function windows(d, pose, partId, t) {
  const s = shotSetup(d, pose, partId); if (!s) return null;
  const solids = visible(d, pose).filter(isSolid), y0 = s.exit.y + num(pose.lift), shift = num(pose.x) + s.dir * s.exit.x;
  const ok = (angle, speed) => judge(flight({ y0, angle, speed, k: s.drag, dir: s.dir, dt: 0.02, floor: s.r }), shift, t, s.r, solids).hit;
  const angles = intervals(5, 89, 0.5, a => ok(a, s.speed)), speeds = intervals(5, 90, 0.5, v => ok(s.angle, v));
  return { angle: pick(angles, s.angle), angles, speed: pick(speeds, s.speed), speeds };
}

// ---------- checks ----------
const f1 = n => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '');
// Gaps below zero mean the bumper is already past the near edge.
const gapText = g => g[1] <= 0 ? 'right up against it' : g[0] <= 0 ? `touching to ${f1(g[1])} in away` : `${f1(g[0])} to ${f1(g[1])} in away`;
const nameOf = (d, id) => (d.parts.find(p => p.id === id) || { name: 'a part' }).name;
const lim = v => v === null || v === undefined || v === '' ? null : num(v, null);
function designChecks(d) {
  const f = frameOf(d), L = d.limits, out = [], add = (level, key, text) => out.push({ level, key, text });
  const per = 2 * (num(f.L) + num(f.W)), pl = lim(L.perimeter);
  if (pl !== null) per > pl + 0.01 ? add('bad', 'perimeter', `Frame perimeter is ${f1(per)} in, limit ${f1(pl)}. Take ${f1(per - pl)} in off the total.`) : add('ok', 'perimeter', `Frame perimeter ${f1(per)} in, limit ${f1(pl)}.`);
  const w = legalWeight(d), wl = lim(L.weight);
  if (wl !== null) w > wl ? add('bad', 'weight', `Too heavy by ${f1(w - wl)} lb (${f1(w)} lb, limit ${f1(wl)}, no battery or bumpers).`)
    : w > wl * 0.93 ? add('warn', 'weight', `Weight ${f1(w)} of ${f1(wl)} lb. Only ${f1(wl - w)} lb left, and robots usually gain weight.`) : add('ok', 'weight', `Weight ${f1(w)} of ${f1(wl)} lb, no battery or bumpers.`);
  for (const p of d.parts) if (p.type === 'elevator') {
    const n = Math.round(p.stages) + 1, need = p.travel / n, can = p.h - OVERLAP;
    if (need > can + 0.01) add('bad', 'elevator', `${p.name}: each stage must slide ${f1(need)} in but the ${f1(p.h)} in frame only allows about ${f1(can)} in. Add a stage, make it taller, or lower the travel.`);
  }
  return out;
}
function poseChecks(d, pose, opt = {}) {
  const k = fk(d, pose), e = extents(d, pose, k), L = d.limits, f = frameOf(d), out = [], add = (level, key, text, extra) => out.push({ level, key, text, pose: pose.id, ...extra });
  const cap = pose.start ? lim(L.startH) ?? lim(L.maxH) : lim(L.maxH), lo = e.low;
  if (cap !== null) e.top > cap + 0.05 ? add('bad', 'height', `Too tall by ${f1(e.top - cap)} in (${nameOf(d, e.topPart)} reaches ${f1(e.top)} in, limit ${f1(cap)}).`, { part: e.topPart }) : add('ok', 'height', `Height ${f1(e.top)} in, limit ${f1(cap)}.`);
  const xl = lim(L.ext), big = Math.max(e.extFront, e.extBack), who = e.extFront >= e.extBack ? e.frontPart : e.backPart;
  if (pose.start) big > 0.25 ? add('bad', 'ext', `Starts ${f1(big)} in outside the frame (${nameOf(d, who)}). At the start only bumpers may stick out.`, { part: who }) : add('ok', 'ext', 'Starts inside the frame.');
  else if (xl !== null) big > xl + 0.05 ? add('bad', 'ext', `Extends ${f1(big)} in past the frame, limit ${f1(xl)} (${nameOf(d, who)}).`, { part: who }) : add('ok', 'ext', `Extends ${f1(big)} in past the frame, limit ${f1(xl)}.`);
  if (!pose.start && L.oneSide && e.extFront > 0.25 && e.extBack > 0.25) add('bad', 'sides', `Sticks out the front (${f1(e.extFront)} in) and the back (${f1(e.extBack)} in) at once. Only one side is allowed.`);
  if (lo < -0.05) add('bad', 'floor', `${nameOf(d, e.lowPart)} goes ${f1(-lo)} in into the carpet.`, { part: e.lowPart });
  for (const p of d.parts) if (p.type === 'elevator') { const v = joint(pose, p); if (v > p.travel + 0.01 || v < 0) add('bad', 'travel', `${p.name} is set to ${f1(v)} in but its travel is 0 to ${f1(p.travel)} in.`, { part: p.id }); }
  const seen = new Set();
  for (const c of collisions(d, pose, k).sort((a, b) => b.depth - a.depth)) { const key = (c.bumper ? 'b' : c.part) + c.shape.id; if (seen.has(key)) continue; seen.add(key); add('bad', 'hit', `${c.bumper ? 'Bumper' : nameOf(d, c.part)} runs ${f1(c.depth)} in into ${c.shape.label || 'a field shape'}.`, { part: c.part }); }
  const t = tipping(d, k);
  if (num(pose.lift) < 0.5) {
    if (!t.stable) add('bad', 'tip', `Tips over standing still: its balance point is ${f1(Math.abs(t.cg.x) - f.wheelbase / 2)} in outside the wheels.`);
    else { const a = Math.min(t.brake, t.launch), dir = t.brake <= t.launch ? 'stopping while driving forward' : 'speeding up while driving forward';
      a < 20 ? add('warn', 'tip', `Tippy: wheels lift at ${f1(a)} ft/s² when ${dir}. Good tires can pull about 32. Balance point is ${f1(t.cg.y)} in high.`) : add('ok', 'tip', `Tips at ${f1(a)} ft/s² (${f1(a / G)} g). Balance point ${f1(t.cg.y)} in high.`); }
  }
  const goal = d.field.shapes.find(s => s.id === pose.target && s.kind === 'target');
  if (goal && pose.goal === 'reach' && pose.reach) {
    const r = reach(d, pose, pose.reach, goal);
    if (r) { const from = r.gaps ? ` Works with the bumper ${gapText(r.gaps)}.` : '';
      if (r.hit) add('ok', 'reach', `${nameOf(d, pose.reach)} lands in ${goal.label}.${from}`);
      else { const bits = []; if (Math.abs(r.dy) > SLACK) bits.push(r.dy > 0 ? `${f1(r.dy)} in too low` : `${f1(-r.dy)} in too high`); if (Math.abs(r.dx) > SLACK) bits.push(`${f1(Math.abs(r.dx))} in away sideways`);
        add('bad', 'reach', `${nameOf(d, pose.reach)} misses ${goal.label}: ${bits.join(', ')}.${from && r.heightOk ? from : r.heightOk ? ' The height is right, but the robot hits something before it gets there.' : ''}`); } }
  }
  if (goal && pose.goal === 'shoot') {
    const s = shoot(d, pose, pose.reach, goal);
    if (!s) add('warn', 'shot', 'This pose is set to shoot, but the robot has no shooter yet.');
    else s.result.hit ? add('ok', 'shot', `Shot goes in ${goal.label}, dropping in at ${f1(s.result.entry)}°.`) : add('bad', 'shot', missText(s.result, goal));
  }
  return out;
}
function missText(r, t) {
  const L = t.label || 'the target';
  return { blocked: `Shot hits ${r.by} first.`, rim: `Shot clips the edge of ${L}.`, short: `Shot falls ${r.off === undefined ? '' : f1(r.off) + ' in '}short of ${L}.`, long: `Shot goes ${f1(r.off || 0)} in too far past ${L}.`,
    under: `Shot never gets high enough for ${L} (tops out at ${f1(r.apex || 0)} in).`, low: `Shot is ${f1(r.off || 0)} in too low for ${L}.`, high: `Shot is ${f1(r.off || 0)} in too high for ${L}.` }[r.why];
}
// Every pair of poses, all joints moving together in a straight line. Reports what the end poses alone would hide.
function sweepChecks(d, steps = 24) {
  const out = [], L = d.limits, hl = lim(L.maxH), xl = lim(L.ext);
  for (let i = 0; i < d.poses.length; i++) for (let j = i + 1; j < d.poses.length; j++) {
    const a = d.poses[i], b = d.poses[j], ea = extents(d, a), eb = extents(d, b); let top = 0, ext = 0, low = 0;
    for (let s = 1; s < steps; s++) { const e = extents(d, lerpPose(d, a, b, s / steps)); top = Math.max(top, e.top); ext = Math.max(ext, e.extFront, e.extBack); low = Math.min(low, e.low); }
    const path = `Between ${a.name} and ${b.name}`, X = e => Math.max(e.extFront, e.extBack), add = (key, text) => out.push({ level: 'bad', key, text, from: a.id, pose: b.id });
    if (hl !== null && top > hl + 0.05 && top > Math.max(ea.top, eb.top) + 0.1) add('sweepH', `${path} it swings up to ${f1(top)} in, limit ${f1(hl)}.`);
    if (xl !== null && ext > xl + 0.05 && ext > Math.max(X(ea), X(eb)) + 0.1) add('sweepX', `${path} it swings out ${f1(ext)} in past the frame, limit ${f1(xl)}.`);
    if (low < -0.05 && low < Math.min(ea.low, eb.low) - 0.1) add('sweepF', `${path} it swings ${f1(-low)} in into the carpet.`);
  }
  return out;
}

// ---------- making and cleaning designs ----------
const DEF = {
  frame: { name: 'Drivetrain', L: 28, W: 26, bottom: 1.75, h: 3, wheelbase: 22.5, wheelD: 4, bumper: 3.25, weight: 45, cgx: 0, battery: 13, batteryX: 0, bumperWeight: 15 },
  box: { name: 'Box', x: 0, y: 12, w: 12, h: 10, weight: 8, rot: 0 },
  elevator: { name: 'Elevator', x: 0, y: 4, h: 24, w: 3, stages: 1, travel: 30, tilt: 0, weight: 14, carriageWeight: 3, j0: 0 },
  arm: { name: 'Arm', x: 0, y: 12, len: 16, thick: 2, weight: 5, j0: 45 },
  roller: { name: 'Roller', x: 0, y: 12, d: 3, weight: 2 },
  shooter: { name: 'Shooter', x: 0, y: 20, size: 8, speed: 26, weight: 12, j0: 65 },
  piece: { name: 'Game piece', x: 0, y: 12, shape: 'ball', d: 6, len: 12, weight: 0.5, rot: 0 },
};
const make = (type, o = {}) => ({ id: uid('p'), type, parent: '', wide: type === 'frame' ? undefined : type === 'arm' || type === 'elevator' ? 4 : 16, side: 0, ...DEF[type], ...o });
const MIN = { L: 6, W: 6, w: 0.5, h: 0.5, d: 0.5, len: 1, thick: 0.25, wheelD: 1, size: 2, travel: 0, stages: 0, weight: 0, speed: 0, wheelbase: 2, bottom: 0, bumper: 0, battery: 0, bumperWeight: 0, carriageWeight: 0, wide: 0.5 };
const text = (v, n = 60) => String(v ?? '').replace(/\u2014/g, ', ').slice(0, n);
function cleanShape(s, i = 0, own) {
  if (!s || typeof s !== 'object') return null; const kind = ['rect', 'circle', 'line', 'target', 'mark'].includes(s.kind) ? s.kind : null; if (!kind) return null;
  const o = { id: text(s.id, 40) || uid('f') + i, kind, label: text(s.label, 80), rules: (Array.isArray(s.rules) ? s.rules : []).slice(0, 8).map(r => text(r, 40)), approx: !!s.approx, note: text(s.note, 300), group: text(s.group, 30) };
  const need = kind === 'circle' ? ['x', 'y', 'r'] : kind === 'line' || kind === 'mark' ? ['x1', 'y1', 'x2', 'y2'] : ['x', 'y', 'w', 'h'];
  for (const n of need) { const v = num(s[n], null); if (v === null) return null; o[n] = v; }
  if (o.w !== undefined) { if (o.w < 0) { o.x += o.w; o.w = -o.w; } if (o.h < 0) { o.y += o.h; o.h = -o.h; } o.w = Math.max(o.w, 0.1); o.h = Math.max(o.h, 0.1); }
  if (o.r !== undefined) o.r = Math.max(0.1, Math.abs(o.r));
  if (s.solid === false) o.solid = false; if (s.own || own) o.own = true;
  if (['top', 'side'].includes(s.open)) o.open = s.open;
  if (['launch', 'place', 'climb', 'load'].includes(s.use)) o.use = s.use;
  if (s.rim && ['x1', 'y1', 'x2', 'y2'].every(n => num(s.rim[n], null) !== null)) o.rim = { x1: num(s.rim.x1), y1: num(s.rim.y1), x2: num(s.rim.x2), y2: num(s.rim.y2) };
  if (Array.isArray(s.rimLabels) && s.rimLabels.length === 2) o.rimLabels = s.rimLabels.map(v => text(v, 30));
  for (const n of ['acrossIn', 'standoffIn']) if (num(s[n], null) !== null) o[n] = num(s[n]);
  for (const n of ['ty', 'tw']) if (num(s[n], null) !== null) o[n] = num(s[n]);
  return o;
}
function clean(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.parts)) throw new Error('This file is not a sketch.');
  const d = { v: 1, kind: 'krayon-design', id: text(raw.id, 60).replace(/[^\w-]/g, '') || uid('d'), name: text(raw.name, 60) || 'Untitled robot', updated: num(raw.updated, Date.now()) };
  const L = raw.limits || {}; d.limits = { note: text(L.note, 200), oneSide: !!L.oneSide, bumpLo: num(L.bumpLo, 2.5), bumpHi: num(L.bumpHi, 5.75) };
  for (const n of ['perimeter', 'startH', 'maxH', 'ext', 'weight']) d.limits[n] = lim(L[n]);
  d.parts = []; let frames = 0;
  for (const p of raw.parts.slice(0, 80)) {
    if (!p || !DEF[p.type] || (p.type === 'frame' && frames++)) continue;
    const q = make(p.type, { id: text(p.id, 40) || uid('p') });
    for (const n of Object.keys(q)) if (typeof DEF[p.type][n] === 'number' || n === 'wide' || n === 'side') q[n] = num(p[n], q[n]);
    for (const n in MIN) if (q[n] !== undefined) q[n] = Math.max(MIN[n], q[n]);
    if (q.stages !== undefined) q.stages = clamp(Math.round(q.stages), 0, 5);
    q.name = text(p.name, 40) || q.name; q.parent = text(p.parent, 40); if (p.type === 'piece') q.shape = p.shape === 'tube' ? 'tube' : 'ball';
    d.parts.push(q);
  }
  if (!frames) d.parts.unshift(make('frame'));
  const by = Object.fromEntries(d.parts.map(p => [p.id, p]));
  for (const p of d.parts) { if (p.type === 'frame' || !by[p.parent] || !['arm', 'elevator'].includes(by[p.parent].type)) p.parent = ''; const seen = new Set([p.id]); for (let q = p; q.parent; q = by[q.parent]) { if (seen.has(q.parent)) { p.parent = ''; break; } seen.add(q.parent); } }
  const F = raw.field || {}; d.field = { name: text(F.name, 60) || 'My field', year: num(F.year, null), length: num(F.length, null), width: num(F.width, null), shapes: (Array.isArray(F.shapes) ? F.shapes : []).slice(0, 200).map((s, i) => cleanShape(s, i)).filter(Boolean) };
  d.poses = (Array.isArray(raw.poses) ? raw.poses : []).slice(0, 20).filter(p => p && typeof p === 'object').map(p => {
    const j = {}; for (const [k, v] of Object.entries(p.j || {})) if (num(v, null) !== null) j[text(k, 44)] = num(v);
    return { id: text(p.id, 40) || uid('s'), name: text(p.name, 24) || 'Pose', start: !!p.start, x: num(p.x), lift: Math.max(0, num(p.lift)), face: p.face < 0 ? -1 : 1, scene: text(p.scene, 30) || 'All', goal: ['reach', 'shoot'].includes(p.goal) ? p.goal : '', reach: text(p.reach, 40), target: text(p.target, 40), j };
  });
  if (!d.poses.length) d.poses = [{ id: uid('s'), name: 'Stowed', start: true, x: 60, lift: 0, face: 1, scene: 'All', goal: '', reach: '', target: '', j: {} }];
  d.cur = d.poses.some(p => p.id === raw.cur) ? raw.cur : d.poses[0].id;
  const P = raw.piece || {}; d.piece = { name: text(P.name, 40) || 'Ball', d: Math.max(0.5, num(P.d, 6)), weight: Math.max(0.01, num(P.weight, 0.5)), note: text(P.note, 200) };
  const A = raw.air || {}; d.air = { cd: clamp(num(A.cd, 0.5), 0, 3), rho: clamp(num(A.rho, 0.0765), 0, 1) };
  return d;
}
// Game pack JSON (kit/SCHEMA.md) to a field profile the sketcher can draw.
function fromPack(pack) {
  if (!pack || typeof pack !== 'object' || !pack.field) throw new Error('This file has no field in it.');
  const F = pack.field, R = pack.robotRules || {}, word = s => { const m = /[A-Z][A-Z0-9]{2,}(?: [A-Z][A-Z0-9]{2,})*/.exec(s); return m ? m[0] : ''; };
  const shapes = (Array.isArray(F.profile) ? F.profile : []).map((s, i) => { const c = cleanShape(s, i); if (c) { c.id = 'pk' + i; c.group = c.group || word(c.label); } return c; }).filter(Boolean);
  const list = Array.isArray(pack.gamePieces) ? pack.gamePieces : [];
  const pieces = list.map(g => { const m = /([\d.]+)\s*in/.exec(String(g && g.dimensions)); return m ? { name: text(g.name, 40), d: num(m[1], 6), weight: num(g.weightLb, 0.5), note: text(g.dimensions, 100) + (g.weightLb ? '' : ' Weight not given, 0.5 lb is a guess.') } : null; }).filter(Boolean);
  const wall = text(pack.game || pack.year, 40);
  return { key: 'pack', name: text(`${pack.year || ''} ${wall}`.trim(), 60) || 'Imported field', year: num(pack.year, null), length: num(F.lengthIn, null), width: num(F.widthIn, null), scene: 'All', shapes, pieces,
    limits: { perimeter: lim(R.perimeterIn), startH: lim(R.startHeightIn), maxH: lim(R.maxHeightIn), ext: lim(R.extensionIn), weight: lim(R.weightLb), bumpLo: 2.5, bumpHi: 5.75, oneSide: /one (direction|side)/i.test(String(R.extensionNotes || '')), note: text('Bumpers: ' + (R.bumpers || 'check the manual') + ' The bumper heights here are typical numbers, so check them.', 200) } };
}
const metrics = d => { const w = legalWeight(d); let top = 0, ext = 0, hi = 0, tip = Infinity; for (const p of d.poses) { const k = fk(d, p), e = extents(d, p, k), t = tipping(d, k); top = Math.max(top, e.top); ext = Math.max(ext, e.extFront, e.extBack); hi = Math.max(hi, t.cg.y); if (num(p.lift) < 0.5) tip = Math.min(tip, t.stable ? Math.min(t.brake, t.launch) : 0); } return { w, top, ext, cgHigh: hi, tip }; };
return { G, D2R, CARRIAGE, num, clamp, uid, at, inv, join, joint, speedOf, frameOf, lerpPose, fk, extents, legalWeight, cg, tipping, toField, shapePoly, overlap, visible, isSolid, collisions, inside, bumperGap, intervals, reach, dragK, flight, opening, judge, shotSetup, shoot, safeZone, windows, designChecks, poseChecks, sweepChecks, missText, DEF, MIN, make, clean, cleanShape, fromPack, metrics, lim, f1, gapText };
})();

// Built-in fields. Every shape names the manual section or figure it came from. x = inches from the alliance wall, y = inches above the carpet.
// approx: true means part of the shape was measured off a figure or inferred, and the note says which part.
const FIELDS = (() => {
const s = (id, group, kind, label, geo, rules, more = {}) => ({ id, group, kind, label, ...geo, rules, ...more });
const R = (x, y, w, h) => ({ x, y, w, h }), L = (x1, y1, x2, y2) => ({ x1, y1, x2, y2 }), C = (x, y, r) => ({ x, y, r });
const f2026 = { key: '2026', name: '2026 REBUILT', year: 2026, length: 651.2, width: 317.7, scene: 'HUB', source: '2026 manual, version TU22',
  limits: { perimeter: 110, startH: 30, maxH: 30, ext: 12, weight: 115, bumpLo: 2.5, bumpHi: 5.75, oneSide: true, note: '2026: R103 weight, R104 perimeter and start height, R105 extension, R106 one side at a time, R107 height, R405 bumper zone.' },
  pieces: [{ name: 'FUEL', d: 5.91, weight: 0.474, note: '5.91 in foam ball, 0.448 to 0.500 lb (5.10.1). The middle weight is used.' }],
  shapes: [
    s('h1', 'HUB', 'rect', 'HUB body', R(158.6, 0, 47, 50), ['5.4', 'Figure 5-6', 'Figure 5-7'], { approx: true, note: '47 in square and 158.6 in from the wall are printed. The 50 in height of the straight sides was measured off Figure 5-7.', ty: 0, tw: 47 }),
    s('h2', 'HUB', 'line', 'HUB funnel, front', L(161.25, 72, 167, 58), ['5.4', 'Figure 5-7'], { approx: true, note: 'The top edge at 72 in is printed. The funnel slope is a guess from Figure 5-7.' }),
    s('h3', 'HUB', 'line', 'HUB funnel, back', L(202.95, 72, 197, 58), ['5.4', 'Figure 5-7'], { approx: true, note: 'The top edge at 72 in is printed. The funnel slope is a guess from Figure 5-7.' }),
    s('h4', 'HUB', 'line', 'HUB net', L(215.5, 65, 215.5, 121), ['5.4', 'Figure 5-7'], { approx: true, note: 'The manual gives no net size. Place and height were measured off Figure 5-7, so check the field drawings.' }),
    s('h5', 'HUB', 'target', 'HUB opening', R(161.25, 66, 41.7, 6), ['5.4', 'Figure 5-7'], { open: 'top', note: 'Front edge 72 in high. 41.7 in is the flat to flat size of the hexagon, centered on the HUB. Along the center line it is a bit longer, about 48 in corner to corner, so this is the careful choice.' }),
    s('t1', 'TRENCH', 'rect', 'TRENCH overhead', R(158.6, 22.25, 47, 18), ['5.6', 'Figure 5-10'], { approx: true, note: '22.25 in of space under it, 40.25 in tall and 47 in deep are printed. This is the outer envelope: Figure 5-10 shows the arm itself is much thinner than 47 in. Lined up with the HUB from Figure 5-4.', ty: 126, tw: 65.65 }),
    s('b1', 'BUMP', 'line', 'BUMP, near ramp', L(159.9, 0.5, 182.1, 6.513), ['5.5', 'Figure 5-9'], { approx: true, solid: false, note: '44.4 in deep, 6.513 in tall and 15 degree ramps are printed. Centered on the HUB from Figure 5-4. You drive over it, so it is not checked for crashes.', ty: 60, tw: 73 }),
    s('b2', 'BUMP', 'line', 'BUMP, far ramp', L(182.1, 6.513, 204.3, 0.5), ['5.5', 'Figure 5-9'], { approx: true, solid: false, note: 'Same as the near ramp.' }),
    s('w1', 'TOWER', 'line', 'TOWER WALL', L(0, 0, 0, 78.25), ['5.8', '5.9'], { note: 'TOWER is 78.25 in tall and built into the ALLIANCE WALL.' }),
    s('w2', 'TOWER', 'line', 'TOWER BASE', L(0, 0.25, 45.18, 0.25), ['5.8'], { solid: false, note: '45.18 in deep plate with edges about 0.2 to 0.3 in tall.' }),
    s('w3', 'TOWER', 'rect', 'UPRIGHTS', R(41.5, 0, 3.5, 72.1), ['5.8', 'Figure 5-12', 'Figure 5-13'], { approx: true, solid: false, note: 'Not checked for crashes, because they are 32.25 in apart and a narrow robot drives between them. 72.1 in tall and 3.5 in deep are printed. The distance from the wall is not. It is set so the front face matches the 45.0 in TOWER depth.' }),
    s('w4', 'TOWER', 'target', 'LOW RUNG', R(42.42, 26.17, 1.66, 1.66), ['5.8', 'Figure 5-13'], { approx: true, note: 'Center 27.0 in high, 1.66 in pipe. The rungs pass through the uprights, so the distance from the wall is inferred.' }),
    s('w5', 'TOWER', 'target', 'MID RUNG', R(42.42, 44.17, 1.66, 1.66), ['5.8', 'Figure 5-13'], { approx: true, note: 'Center 45.0 in high. Distance from the wall is inferred.' }),
    s('w6', 'TOWER', 'target', 'HIGH RUNG', R(42.42, 62.17, 1.66, 1.66), ['5.8', 'Figure 5-13'], { approx: true, note: 'Center 63.0 in high. Distance from the wall is inferred.' }),
    s('o1', 'OUTPOST', 'line', 'OUTPOST wall, below the opening', L(0, 8.88, 0, 28.1), ['5.9.2'], { note: 'The wall between the two openings.' }),
    s('o2', 'OUTPOST', 'target', 'CORRAL opening', R(-2, 1.88, 2, 7), ['5.9.2'], { open: 'side', note: '7.0 in tall, bottom edge 1.88 in off the ground. The 2 in depth is only so you can see it.' }),
    s('o3', 'OUTPOST', 'target', 'CHUTE opening', R(-2, 28.1, 2, 7), ['5.9.2'], { open: 'side', note: '7.0 in tall, bottom edge 28.1 in off the floor. FUEL rolls out of here. The 2 in depth is only so you can see it.' }),
    s('d1', 'DEPOT', 'rect', 'DEPOT edge', R(24, 0, 3, 1.125), ['5.7'], { solid: false, note: '27.0 in deep, edges 3.0 in wide and about 1.125 in tall with the fastener. Not checked for crashes, since you can drive over it.' }),
    s('m1', '', 'mark', 'ROBOT STARTING LINE', L(158.6, 0, 158.6, 3), ['5.3', 'G407'], { note: 'The ALLIANCE ZONE is 158.6 in deep. You may only shoot into your HUB with your bumpers at least partly in it (G407).' }),
  ] };
const f2025 = { key: '2025', name: '2025 REEFSCAPE', year: 2025, length: 690.9, width: 317, scene: 'REEF', source: '2025 manual, section 5 version V4',
  limits: { perimeter: 120, startH: 42, maxH: null, ext: 18, weight: 115, bumpLo: 2.5, bumpHi: 5.75, oneSide: false, note: '2025: R103 weight, R104 perimeter and start height, R105 and G415 extension, R405 bumper zone. No height limit after the start.' },
  pieces: [{ name: 'ALGAE', d: 16.25, weight: 1.5, note: '16.25 in rubber ball (5.7.2). The manual does not print a weight, so 1.5 lb is a guess.' }, { name: 'CORAL', d: 4.5, weight: 1.45, shape: 'tube', len: 11.875, note: '11 7/8 in long, 4 1/2 in outside, 1.1 to 1.8 lb (5.7.1). The middle weight is used.' }],
  shapes: [
    s('r1', 'REEF', 'rect', 'REEF base', R(144, 0, 65.5, 18), ['5.3', 'Figure 5-6'], { note: '65.5 in hexagon, 12 ft from the ALLIANCE WALL. The trough front edge is 18 in high.', ty: 0, tw: 65.5 }),
    ...[1, -1].flatMap(m => { const X = v => 176.75 - m * (176.75 - v), n = m > 0 ? '' : ', far side', q = m > 0 ? 'a' : 'b'; return [
      s('r2' + q, 'REEF', 'line', 'REEF pipe' + n, L(X(156), 18, X(156), 55.9), ['5.3', 'Figure 5-6'], { approx: true, note: 'How far back the pipe sits was measured off Figure 5-6.' }),
      s('r3' + q, 'REEF', 'line', 'L2 BRANCH' + n, L(X(145.625), 31.875, X(156), 24.61), ['5.3', 'Figure 5-6'], { solid: false, note: 'Not checked for crashes, because the CORAL has to go over it. Tip 31 7/8 in high, 1 5/8 in back from the base edge, angled up at 35 degrees.' }),
      s('r4' + q, 'REEF', 'line', 'L3 BRANCH' + n, L(X(145.625), 47.625, X(156), 40.36), ['5.3', 'Figure 5-6'], { solid: false, note: 'Not checked for crashes, because the CORAL has to go over it. Tip 47 5/8 in high, 1 5/8 in back from the base edge, angled up at 35 degrees.' }),
      s('r5' + q, 'REEF', 'line', 'L4 bend' + n, L(X(145.125), 64.4, X(156), 55.9), ['5.3', 'Figure 5-6'], { approx: true, note: 'The bend was measured off Figure 5-6.' }),
      s('r6' + q, 'REEF', 'line', 'L4 BRANCH' + n, L(X(145.125), 72, X(145.125), 64.4), ['5.3', 'Figure 5-6'], { solid: false, note: 'Not checked for crashes, because the CORAL has to go over it. Tip 72 in high, 1 1/8 in back from the base edge, straight up.' }),
    ]; }),
    s('g1', 'REEF', 'target', 'L1 trough', R(144, 18, 10, 3), ['5.3', '6.5.1', 'Figure 5-7'], { approx: true, open: 'top', note: 'The 18 in front edge is printed. How deep the trough is was measured off Figure 5-6.' }),
    s('g2', 'REEF', 'target', 'L2 tip', R(143.375, 29.625, 4.5, 4.5), ['5.3', '6.5.1'], { note: 'Drawn as one CORAL width (4.5 in) around the tip, because the BRANCH must end up inside the CORAL.' }),
    s('g3', 'REEF', 'target', 'L3 tip', R(143.375, 45.375, 4.5, 4.5), ['5.3', '6.5.1'], { note: 'Drawn as one CORAL width around the tip.' }),
    s('g4', 'REEF', 'target', 'L4 tip', R(142.875, 69.75, 4.5, 4.5), ['5.3', '6.5.1'], { note: 'Drawn as one CORAL width around the tip.' }),
    s('n1', 'BARGE', 'line', 'BARGE truss', L(323.4, 62, 367.4, 62), ['5.4', 'Figure 5-9'], { approx: true, note: 'The truss is 62 in above the carpet and the BARGE is 44 in deep. Drawn over the middle of the field.' }),
    s('n2', 'BARGE', 'line', 'NET, near side', L(323.4, 101, 336, 76), ['5.4', '5.4.2'], { approx: true, note: 'Lowest point 76 in and BARGE height 101 in are printed. The curve of the net is a guess.' }),
    s('n3', 'BARGE', 'line', 'NET, bottom', L(336, 76, 355, 76), ['5.4.2'], { approx: true, note: 'Lowest point is 76 in above the carpet.' }),
    s('n4', 'BARGE', 'line', 'NET, far side', L(355, 76, 367.4, 101), ['5.4', '5.4.2'], { approx: true, note: 'The curve of the net is a guess.' }),
    s('n5', 'BARGE', 'target', 'NET opening', R(323.4, 95, 44, 6), ['5.4', '5.4.2'], { approx: true, open: 'top', note: 'Uses the BARGE size: 44 in deep and 101 in tall. The exact rim height is not printed, so check the drawings.' }),
    s('c1', 'CAGE', 'rect', 'Deep CAGE', R(341.75, 3.125, 7.375, 24), ['5.4.1', 'Figure 5-10'], { approx: true, solid: false, note: '24 in tall, 7 3/8 in wide, bottom 3 1/8 in off the carpet. The place along the field is inferred.' }),
    s('c2', 'CAGE', 'rect', 'Shallow CAGE', R(341.75, 30.125, 7.375, 24), ['5.4.1', 'Figure 5-10'], { approx: true, solid: false, note: 'Bottom 30 1/8 in off the carpet. The place along the field is inferred.' }),
    s('k1', 'CORAL STATION', 'line', 'CORAL STATION wall', L(0, 0, 0, 37.5), ['5.6.2', 'Figure 5-18'], { approx: true, note: 'The station sits across the corner of the field. Here it is turned to face the robot. Figure 5-18 shows open space behind this face near the floor.' }),
    s('k2', 'CORAL STATION', 'target', 'CORAL STATION opening', R(-2, 37.5, 2, 7), ['5.6.2'], { open: 'side', note: '7 in tall, bottom edge 37 1/2 in off the carpet. The CHUTE slopes at 55 degrees. The 2 in depth is only so you can see it.' }),
    s('p1', 'PROCESSOR', 'line', 'PROCESSOR sill', L(0, 0, 0, 7), ['5.5', 'Figure 5-13'], { approx: true, note: 'The PROCESSOR is in the side wall of the field. Here it is turned to face the robot.' }),
    s('p2', 'PROCESSOR', 'target', 'PROCESSOR opening', R(-2, 7, 2, 20), ['5.5'], { open: 'side', note: '20 in tall, 7 in off the carpet, 28 in wide.' }),
  ] };
return { 2026: f2026, 2025: f2025, blank: { key: 'blank', name: 'Empty field', year: null, length: null, width: null, scene: 'All', source: '', limits: { ...f2026.limits, note: 'Copied from 2026. Change them to match your game.' }, pieces: [{ name: 'Ball', d: 6, weight: 0.5, note: 'Made up. Change it.' }], shapes: [] } };
})();
const EXAMPLES = (() => {
const field = k => { const f = FIELDS[k]; return { name: f.name, year: f.year, length: f.length, width: f.width, shapes: JSON.parse(JSON.stringify(f.shapes)) }; };
const base = (k, name) => ({ name, limits: { ...FIELDS[k].limits }, field: field(k), piece: { ...FIELDS[k].pieces[0] }, air: { cd: 0.5, rho: 0.0765 } });
const pose = (id, name, o) => ({ id, name, x: 110, face: 1, lift: 0, scene: 'All', goal: '', reach: '', target: '', j: {}, ...o });
return {
  shot: () => KM.clean({ ...base('2026', 'Fixed shot robot'), parts: [
    KM.make('frame', { id: 'fr' }),
    KM.make('box', { id: 'hop', name: 'Hopper', x: 3, y: 13, w: 16, h: 14, weight: 9, wide: 22 }),
    KM.make('shooter', { id: 'sh', name: 'Shooter', x: -3, y: 24, size: 9, weight: 13, speed: 24, j0: 70, wide: 14 }),
    KM.make('arm', { id: 'in', name: 'Intake arm', x: 12, y: 10, len: 12, weight: 4, j0: 90, wide: 22 }),
    KM.make('roller', { id: 'ir', name: 'Intake roller', parent: 'in', x: 0, y: 0, d: 4, weight: 3, wide: 22 }),
    KM.make('arm', { id: 'hk', name: 'Climb hook', x: -12, y: 7, len: 21, weight: 6, j0: 90, wide: 3 }),
    KM.make('piece', { id: 'pc', name: 'FUEL', x: 3, y: 13, d: 5.91, weight: 0.474, wide: 5.91 }),
  ], poses: [
    pose('st', 'Stowed', { start: true, x: 82, scene: 'HUB' }),
    pose('it', 'Intake', { x: 48, scene: 'DEPOT', face: -1, j: { in: -27 } }),
    pose('sc', 'Score', { x: 82, scene: 'HUB', goal: 'shoot', reach: 'sh', target: 'h5' }),
    pose('cl', 'Climb', { x: 62.5, scene: 'TOWER', goal: 'reach', reach: 'hk', target: 'w4', j: { hk: 108 } }),
  ], cur: 'sc' }),
  lift: () => KM.clean({ ...base('2025', 'Elevator and arm robot'), piece: { ...FIELDS[2025].pieces[0] }, parts: [
    KM.make('frame', { id: 'fr', L: 30, W: 30, wheelbase: 24.5, weight: 48 }),
    KM.make('elevator', { id: 'el', x: -1, y: 3, h: 34, stages: 2, travel: 60, weight: 20, carriageWeight: 4, wide: 20 }),
    KM.make('arm', { id: 'ar', name: 'Coral arm', parent: 'el', x: 3, y: 0, len: 20, weight: 6, j0: 88 }),
    KM.make('piece', { id: 'co', name: 'CORAL', parent: 'ar', shape: 'tube', d: 4.5, len: 11.875, weight: 1.45, x: 0, y: 0, rot: 60, wide: 4.5 }),
  ], poses: [
    pose('st', 'Stowed', { start: true, x: 100, scene: 'REEF', j: { ar: 88 } }),
    pose('it', 'Intake', { x: 18.75, face: -1, scene: 'CORAL STATION', goal: 'reach', reach: 'ar', target: 'k2', j: { el: 34, ar: 15 } }),
    pose('l2', 'Score L2', { x: 125.5, scene: 'REEF', goal: 'reach', reach: 'ar', target: 'g2', j: { el: 18.4, ar: 25 } }),
    pose('l4', 'Score L4', { x: 125.5, scene: 'REEF', goal: 'reach', reach: 'ar', target: 'g4', j: { el: 58.5, ar: 25 } }),
  ], cur: 'l4' }),
  blank: k => KM.clean({ ...base(k, 'New robot'), parts: [KM.make('frame', { id: 'fr' })], poses: [
    pose('st', 'Stowed', { start: true, x: 100, scene: FIELDS[k].scene }), pose('it', 'Intake', { x: 100, scene: FIELDS[k].scene }), pose('sc', 'Score', { x: 100, scene: FIELDS[k].scene }), pose('cl', 'Climb', { x: 100, scene: FIELDS[k].scene }) ], cur: 'st' }),
};
})();

// Builds a Sketcher design from the numbers on the Hub's "Shots and reach" tab. Pure: no DOM, no storage.
// The Hub writes the hand-off to localStorage; the Sketcher reads it and calls HANDOFF.build(h, pack).
const HANDOFF = (() => {
const K = typeof KM !== 'undefined' ? KM : require('./model.js');
const KEY = 'kickoff.handoff', VERSION = 1, SPOT = 150;
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (o, n) => { const v = o[n]; if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('The hand-off is missing ' + n + '.'); return v; };
const centre = s => s.kind === 'circle' ? s.x : s.kind === 'line' || s.kind === 'mark' ? (s.x1 + s.x2) / 2 : s.x + s.w / 2;
const short = s => String(s || 'target').split(/[(,]/)[0].trim().replace(/\s+\d+(\.\d+)? in$/, '').trim() || 'target';

function check(h) {
  if (isObj(h) && typeof h.v === 'number' && h.v > VERSION) { const e = new Error('That hand-off is from a newer version of the Hub. Reload both pages.'); e.newer = true; throw e; }
  if (!isObj(h) || h.v !== VERSION || !['reach', 'shot'].includes(h.kind) || !isObj(h.target) || typeof h.target.label !== 'string' || !isObj(h.inputs) || (!h.target.shape && typeof h.packKey !== 'string')) throw new Error('The numbers from the Hub could not be read.');
  return h;
}
// True when the target's shape travels in the hand-off (custom or your own), so no game field is needed.
const needsPack = h => !h.target.shape;

const blank = h => ({ name: 'Blank field', year: Number(h.year) || null, length: null, width: null, shapes: [], limits: { perimeter: null, startH: null, maxH: null, ext: null, weight: null, bumpLo: 2.5, bumpHi: 5.75, oneSide: false, note: 'Typed on the Hub.' } });
function frameFor(length, limits) {
  const width = limits.perimeter ? Math.max(12, limits.perimeter / 2 - length) : 26;
  return K.make('frame', { id: 'fr', L: length, W: width, wheelbase: Math.max(2, length - 5.5) });
}
function finish(h, f, limits, shapes, parts, piece, poses, air) {
  return K.clean({
    name: ('From the Hub: ' + short(h.target.label)).slice(0, 60), updated: Date.now(), limits, parts, piece, air,
    field: { name: (f.name + (f.shapes.length ? ' (from Hub)' : '')).slice(0, 60), year: f.year, length: f.length, width: f.width, shapes },
    poses, cur: 'sc',
  });
}
const pose = (id, name, o) => ({ id, name, x: 0, face: 1, lift: 0, scene: 'All', goal: '', reach: '', target: '', j: {}, ...o });

// ---------- reach ----------
// inputs: h, stand, start, max, ext, frame, bottom, overlap, tip, tilt, arm, armAngle, back, n, length, dir
function reach(h, pack) {
  const I = h.inputs, notes = [];
  const [height, stand, start, frameH, bottom, overlap, tip, tilt, arm, armAngle, back, length] = ['h', 'stand', 'start', 'frame', 'bottom', 'overlap', 'tip', 'tilt', 'arm', 'armAngle', 'back', 'length'].map(n => num(I, n));
  const n = K.clamp(Math.round(num(I, 'n')), 1, 4), dir = I.dir === -1 ? -1 : 1;
  const own = !needsPack(h) || !pack, f = own ? blank(h) : K.fromPack(pack);
  const shapes = f.shapes.slice();
  let goal;
  if (own) goal = { id: 'hubt', kind: 'target', label: h.target.label, x: SPOT - 0.85, y: height - 2, w: 1.7, h: 2, use: 'place', own: true };
  else {
    const s = f.shapes.find(x => x.label === h.target.label);
    if (!s) throw new Error('That target is not in the game file any more.');
    // The Sketcher only checks reach against a target box, so bars and shelf lines get one of their own.
    goal = s.kind === 'target' ? s : { id: 'hubt', kind: 'target', label: s.label, x: centre(s) - 0.85, y: height - 2, w: 1.7, h: 2, group: s.group, own: true };
  }
  if (goal.id === 'hubt') shapes.push(goal);
  const limits = { ...f.limits, startH: start, maxH: typeof I.max === 'number' ? I.max : null, ext: typeof I.ext === 'number' ? I.ext : null };
  const frame = frameFor(length, limits), edge = length / 2 + frame.bumper;
  const full = n * Math.max(0, frameH - overlap);
  const lift = K.make('elevator', { id: 'el', x: edge - back, y: bottom, h: frameH, stages: n - 1, travel: full, tilt, wide: Math.min(20, frame.W - 4) });
  // The Hub's tip is `tip` above the carriage top. In the Sketcher that is 2 + tip above the carriage middle.
  // With an arm, it pivots there and its joint angle is measured from the elevator, so add the tilt back.
  // Without one, a small weightless box marks the spot, and the reach check is on that box.
  const end = arm > 0
    ? K.make('arm', { id: 'end', name: 'Arm', parent: 'el', x: 0, y: K.CARRIAGE / 2 + tip, len: Math.max(1, arm), j0: armAngle + tilt })
    : K.make('box', { id: 'end', name: 'Tip', parent: 'el', x: 0, y: K.CARRIAGE / 2 + tip, w: 2, h: 1, weight: 0, wide: 6 });
  if (arm > 0 && arm < 1) notes.push('The shortest arm the Sketcher draws is 1 in.');
  if (overlap < 4) notes.push('The Sketcher assumes 4 in of stage overlap, so it may say the stages are too short.');
  const travel = K.clamp((height - bottom - arm * Math.sin(armAngle * K.D2R)) / Math.cos(tilt * K.D2R) - K.CARRIAGE - tip, 0, full);
  const x = centre(goal) - dir * (stand + edge), scene = goal.group || 'All';
  const score = pose('sc', 'Score', { x, face: dir, scene, goal: 'reach', reach: 'end', target: goal.id, j: arm > 0 ? { el: travel, end: armAngle + tilt } : { el: travel } });
  const stowed = pose('st', 'Stowed', { start: true, x, face: dir, scene, j: { el: 0 } });
  const piece = { ...(h.piece || {}) };
  const make = () => finish(h, f, limits, shapes, [frame, lift, end], piece, [stowed, score]);
  let d = make();
  if (arm > 0) {
    // Fold the arm for the starting pose: the first angle (above flat) that stays in the frame and under the limit.
    const fits = a => { const e = K.extents(d, { ...d.poses[0], j: { el: 0, end: a + tilt } }); return e.extFront <= 0.25 && e.extBack <= 0.25 && e.low >= -0.05 && e.top <= start + 0.05; };
    const angle = [90, 120, 150, 180, 60, -90].find(fits);
    stowed.j.end = (angle === undefined ? 90 : angle) + tilt;
    if (angle === undefined) notes.push('This arm will not fold inside the starting box at any angle tried.');
    d = make();
  }
  // The Hub treats the elevator as a line. The Sketcher gives it thickness, which can put a tilted one over an edge.
  if (K.poseChecks(d, d.poses[0]).some(c => c.level === 'bad' && c.key === 'ext' && /Elevator/.test(c.text))) notes.push('The Hub treats the elevator as a line. Drawn with its thickness it sticks out a little, so leave room for the tube.');
  return { design: d, notes };
}

// ---------- shot ----------
// inputs: rel, angle, speed, dist, dir, drag, length, skip (labels the Hub leaves out), pass {ceil, wall, at}
function shot(h, pack) {
  const I = h.inputs, notes = [];
  const [rel, angle, speed, dist, length] = ['rel', 'angle', 'speed', 'dist', 'length'].map(n => num(I, n));
  const dir = I.dir === -1 ? -1 : 1, own = !needsPack(h) || !pack, f = own ? blank(h) : K.fromPack(pack);
  const P = h.piece || {}, dia = num(P, 'd'), r = dia / 2;
  const piece = { name: String(P.name || 'Game piece').slice(0, 40), d: dia, weight: num(P, 'weight'), note: P.flat ? 'Flat piece: drawn as a ball as wide as it is thick.' : '' };
  if (P.flat) notes.push('A flat piece is drawn as a ball of its thickness.');
  let shapes = f.shapes.slice(), goal;
  if (own) {
    const s = h.target.shape;
    if (!isObj(s)) throw new Error('That target is not in the game file any more.');
    const pass = s.open === 'pass';
    goal = { id: 'hubt', kind: 'target', label: h.target.label, x: num(s, 'x'), y: pass ? 0 : num(s, 'y'), w: num(s, 'w'), h: pass ? r + 0.1 : num(s, 'h'), open: pass ? 'top' : s.open, rim: s.rim, own: true };
    shapes = [goal];
    if (pass) {
      const p = I.pass || {}, from = dir > 0 ? goal.x - dist : goal.x + goal.w + dist, far = dir > 0 ? goal.x + goal.w : goal.x;
      if (p.ceil > 0) shapes.push({ id: 'hubc', kind: 'line', label: 'Must stay under this', x1: from, y1: p.ceil, x2: far, y2: p.ceil, own: true });
      if (p.wall > 0 && p.at > 0) shapes.push({ id: 'hubw', kind: 'line', label: 'Must clear this', x1: from + dir * p.at, y1: 0, x2: from + dir * p.at, y2: p.wall, own: true });
      notes.push('The Sketcher wants the whole piece inside the zone, so it is a little stricter than the Hub about a pass.');
    }
  } else {
    goal = f.shapes.find(x => x.label === h.target.label && x.kind === 'target');
    if (!goal) throw new Error('That target is not in the game file any more.');
    // The Hub does not count shapes drawn inside the opening. Keep them, but not as something to hit.
    const skip = Array.isArray(I.skip) ? I.skip : [];
    shapes = shapes.map(s => (s !== goal && skip.includes(s.label) ? { ...s, solid: false } : s));
  }
  if (goal.rim) notes.push('The Sketcher cannot judge a slanted opening: it treats it as an upright one, so its shot check can disagree with the Hub.');
  const frame = frameFor(length, f.limits);
  const shooter = K.make('shooter', { id: 'sh', x: 0, y: rel, speed, j0: angle, wide: Math.min(14, frame.W - 4) });
  const x = dir > 0 ? goal.x - dist : goal.x + goal.w + dist, scene = goal.group || 'All', j = { sh: angle, 'sh:v': speed };
  const poses = [pose('st', 'Stowed', { start: true, x, face: dir, scene, j }), pose('sc', 'Score', { x, face: dir, scene, goal: 'shoot', reach: 'sh', target: goal.id, j })];
  return { design: finish(h, f, f.limits, shapes, [frame, shooter], piece, poses, { cd: I.drag === false ? 0 : 0.5, rho: 0.0765 }), notes };
}

function build(h, pack) {
  check(h);
  return h.kind === 'reach' ? reach(h, pack) : shot(h, pack);
}
return { KEY, VERSION, check, needsPack, build };
})();

{
const $ = id => document.getElementById(id), { num, clamp, f1 } = KM;
const COL = { frame: '#59636b', box: '#e98300', elevator: '#1f77e0', arm: '#8d46d6', roller: '#0aa08a', shooter: '#d8318b', piece: '#e0a800' };
const NAMES = { frame: 'Drivetrain', box: 'Box', elevator: 'Elevator', arm: 'Arm', roller: 'Roller', shooter: 'Shooter', piece: 'Game piece' };
const store = { get(k) { try { return JSON.parse(localStorage.getItem('krayon.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('krayon.' + k, JSON.stringify(v)); return true; } catch { return false; } } };
const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return e; };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- state ----------
let lib = {}, D, sel = null, selF = null, tab = 'start', mode = 'side', measuring = false, ruler = null, sweepOn = false, other = null, anim = null, live = null, tint = {};
let view = { x: 110, y: 40, s: 4 }, tview = { x: 110, y: 0, s: 3 }, userView = false, past = [], future = [], lastJson = '', CHK = null, packField = null;
const pose = () => D.poses.find(p => p.id === D.cur) || D.poses[0];
const shown = () => live || pose();
const part = id => D.parts.find(p => p.id === id);
const mine = id => D.field.shapes.find(s => s.id === id);

// ---------- saving ----------
let saveT = 0;
const say = t => { $('saved').textContent = t; };
function toast(t, ms = 3200) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, ms); }
function saveLocal() { const a = store.set('designs', lib), b = store.set('last', D.id); return a && b; }
function keep() { clearTimeout(saveT); saveT = 0; say(saveLocal() ? 'Saved in this browser' : 'Not saved: export a file to keep it'); }
function touch() { D.updated = Date.now(); lib[D.id] = D; clearTimeout(saveT); saveT = setTimeout(keep, 700); }
// Do not lose the last change when the page is closed or reloaded right away.
addEventListener('pagehide', () => { if (saveT) keep(); });
function commit() { const j = JSON.stringify({ ...D, updated: 0 }); if (j === lastJson) return; if (lastJson) past.push(lastJson); if (past.length > 80) past.shift(); future = []; lastJson = j; delete D.sample; touch(); toolbar(); }
function step(from, to) { if (!from.length) return; to.push(lastJson); lastJson = from.pop(); const d = KM.clean(JSON.parse(lastJson)); D = d; lib[D.id] = D; touch(); if (!part(sel)) sel = null; if (!mine(selF)) selF = null; refresh(); }
function load(d) { D = d; lib[D.id] = D; past = []; future = []; lastJson = JSON.stringify({ ...D, updated: 0 }); sel = selF = null; ruler = null; anim = live = null; if (other === D.id) other = null; store.set('last', D.id); userView = false; refresh(); fit(); }
const all = () => Object.values(lib).sort((a, b) => b.updated - a.updated);

// ---------- canvas helpers ----------
const cv = $('cv'), cv2 = $('cv2');
function colors() { const cs = getComputedStyle(document.documentElement), pr = document.createElement('i'); document.body.append(pr); for (const k of ['ink', 'soft', 'grid', 'grid2', 'bad', 'warn', 'ok', 'field', 'paper', 'pear', 'go']) { pr.style.color = `var(--${k})`; tint[k] = getComputedStyle(pr).color; } pr.remove(); }
function size(c) { const r = c.getBoundingClientRect(), q = Math.min(3, window.devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * q)), h = Math.max(1, Math.round(r.height * q)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return { w: r.width, h: r.height, q }; }
const camera = (v, w, h) => ({ X: x => w / 2 + (x - v.x) * v.s, Y: y => h / 2 - (y - v.y) * v.s, s: v.s, w, h });
const jit = i => (Math.sin(i * 127.1) * 43758.5453 % 1) * 1.6;
function trace(g, q, close = true) { g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (close) g.closePath(); }
// A crayon shape: soft fill, slanted scribble, and a doubled wobbly outline.
function crayon(g, q, color, o = {}) {
  g.save(); g.lineJoin = g.lineCap = 'round'; trace(g, q); g.globalAlpha = o.alpha ?? 0.2; g.fillStyle = color; g.fill();
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), H = y1 - y0;
  if (!o.plain && x1 - x0 < 4000 && H < 4000) { g.save(); g.clip(); g.globalAlpha = 0.5; g.strokeStyle = color; g.lineWidth = 2.2; g.beginPath(); let i = 0; for (let x = x0 - H; x < x1; x += 6.5) { i++; g.moveTo(x + jit(i), y1); g.lineTo(x + H * 0.95 + jit(i + 9), y0); } g.stroke(); g.restore(); }
  g.globalAlpha = o.line ?? 1; g.strokeStyle = color; g.lineWidth = o.sel ? 4 : 2.4; trace(g, q); g.stroke();
  if (!o.plain) { g.globalAlpha = 0.45; g.lineWidth = 1.4; trace(g, q.map((p, i) => [p[0] + jit(i + 1), p[1] + jit(i + 5)])); g.stroke(); }
  g.restore();
}
const FONT = (px, b) => `${b ? '700 ' : ''}${px}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`;
function label(g, t, x, y, color, o = {}) { g.save(); g.font = FONT(o.px || 13, o.bold); g.textAlign = o.align || 'left'; g.textBaseline = 'middle'; const w = g.measureText(t).width; if (o.keep) { const a = o.align === 'center' ? w / 2 : o.align === 'right' ? w : 0; x = clamp(x, a + 4, Math.max(a + 4, o.keep - (w - a) - 4)); } g.lineWidth = 4; g.strokeStyle = tint.paper; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); g.restore(); }
function dash(g, x0, y0, x1, y1, color, w = 1.5, d = [7, 5]) { g.save(); g.setLineDash(d); g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore(); }
function grid(g, c, floor) {
  g.fillStyle = tint.paper; g.fillRect(0, 0, c.w, c.h); const st = c.s > 9 ? 1 : c.s > 3.2 ? 6 : 12, big = st === 1 ? 6 : 12 * (st === 12 ? 2 : 1);
  const X0 = (0 - c.X(0)) / c.s, X1 = X0 + c.w / c.s, Y1 = c.Y(0) / c.s, Y0 = Y1 - c.h / c.s;
  for (const [s, col] of [[st, tint.grid], [big, tint.grid2]]) { g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); for (let x = Math.ceil(X0 / s) * s; x <= X1; x += s) { const p = Math.round(c.X(x)) + .5; g.moveTo(p, 0); g.lineTo(p, c.h); } for (let y = Math.ceil((floor ? Math.max(0, Y0) : Y0) / s) * s; y <= Y1; y += s) { const p = Math.round(c.Y(y)) + .5; g.moveTo(0, p); g.lineTo(c.w, p); } g.stroke(); }
  return { X0, X1, Y0, Y1 };
}
const drawPts = (c, pts) => pts.map(p => [c.X(p.x), c.Y(p.y)]);

// ---------- side view ----------
function drawSide(g, w, h, v, d, ps, o = {}) {
  const c = camera(v, w, h), b = grid(g, c, true), k = KM.fk(d, ps), fr = KM.frameOf(d), L = d.limits, dir = ps.face < 0 ? -1 : 1, lift = num(ps.lift), FX = x => c.X(num(ps.x) + dir * x), FY = y => c.Y(y + lift);
  // carpet and ruler
  g.fillStyle = tint.pear; g.globalAlpha = 0.9; g.fillRect(0, c.Y(0), w, 4); g.globalAlpha = 0.14; g.fillRect(0, c.Y(0), w, h); g.globalAlpha = 1;
  const ft = c.s > 4 ? 12 : c.s > 1.6 ? 24 : 60, ry = Math.min(h - 10, c.Y(0) + 16);
  for (let x = Math.ceil(b.X0 / ft) * ft; x < b.X1; x += ft) if (c.X(x) > 34 && c.X(x) < w - 14) label(g, String(x), c.X(x), ry, tint.soft, { align: 'center' });
  const seenY = []; for (let y = ft; y < b.Y1; y += ft) if (c.Y(y) > 64 && c.Y(y) < h - 8) { label(g, String(y), 6, c.Y(y), tint.soft); seenY.push(y); }
  // field shapes
  const goal = d.field.shapes.find(s => s.id === ps.target && s.kind === 'target'), labels = [];
  for (const s of KM.visible(d, ps)) {
    const q = drawPts(c, KM.shapePoly(s)), on = !o.quiet && s.id === selF, col = s.kind === 'target' ? tint.ok : tint.field;
    if (s.kind === 'mark') { g.save(); g.strokeStyle = tint.warn; g.lineWidth = 5; trace(g, q, false); g.stroke(); g.restore(); if (c.s > 1.2) labels.push([s.label, q[1][0], q[1][1] - 12, tint.warn, 0]); continue; }
    if (s.kind === 'line') { g.save(); g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = on ? 6 : 4; if (s.approx) g.setLineDash([10, 7]); trace(g, q, false); g.stroke(); g.restore(); }
    else { g.save(); if (s.approx || s.kind === 'target') g.setLineDash(s.kind === 'target' ? [5, 4] : [10, 7]); crayon(g, q, col, { plain: true, alpha: s.kind === 'target' ? (s === goal ? .45 : .2) : .16, sel: on || s === goal }); g.restore(); }
    if (s.kind === 'target' && (c.s > 2.2 || s === goal)) labels.push([s.label, q[2][0] + 7, (q[0][1] + q[2][1]) / 2, tint.ok, 1]);
    else if (s.kind === 'rect' && c.s > 1.6 && s.label) labels.push([s.label, (q[0][0] + q[1][0]) / 2, (Math.min(q[0][1], h) + Math.max(q[2][1], 0)) / 2, tint.soft, 2]);
  }
  // limit guides
  const half = fr.L / 2, cap = ps.start ? KM.lim(L.startH) ?? KM.lim(L.maxH) : KM.lim(L.maxH), xl = ps.start ? 0 : KM.lim(L.ext), reachX = half + (xl ?? 24);
  const e = KM.extents(d, ps, k), hot = tint.bad, tall = cap !== null && e.top > cap + 0.05, lim0 = xl === null ? null : half + (ps.start ? 0.25 : xl), wideF = lim0 !== null && e.front > lim0 + 0.05, wideB = lim0 !== null && e.back < -lim0 - 0.05;
  if (cap !== null) { dash(g, FX(-reachX - 8), FY(cap), FX(reachX + 8), FY(cap), tall ? hot : tint.soft, tall ? 3 : 1.5); if (c.s > 1.8) label(g, `${ps.start ? 'start' : 'max'} height ${f1(cap)}`, FX(dir * (-reachX - 8)), FY(cap) - 10, tall ? hot : tint.soft, { keep: w }); }
  if (xl !== null) for (const s of [-1, 1]) { const bad = s > 0 ? wideF : wideB; dash(g, FX(s * (half + xl)), FY(0), FX(s * (half + xl)), FY(cap ?? Math.max(48, e.top + 4)), bad ? hot : tint.soft, bad ? 3 : 1.5); }
  if (sweepOn && !o.quiet) for (const a of d.poses) if (a !== pose() && a.id !== ps.id) for (let i = 1; i < 10; i++) { const m = KM.fk(d, { ...KM.lerpPose(d, a, ps, i / 10), x: ps.x, lift: ps.lift }); for (const [n, s] of m.shapes.entries()) if (s.type !== 'frame' && s.pts.some((p, z) => Math.hypot(p.x - k.shapes[n].pts[z].x, p.y - k.shapes[n].pts[z].y) > .3)) { trace(g, s.pts.map(p => [FX(p.x), FY(p.y)])); g.globalAlpha = 0.1; g.fillStyle = COL[s.type]; g.fill(); g.globalAlpha = 1; } }
  // robot
  const hits = o.quiet ? new Set() : new Set(KM.collisions(d, ps, k).map(q => q.part + (q.bumper ? 'b' : '')));
  const order = { frame: 0, elevator: 1, box: 2, shooter: 3, arm: 4, roller: 5, piece: 6 };
  for (const s of [...k.shapes].sort((a, z) => order[a.type] - order[z.type])) {
    const q = s.pts.map(p => [FX(p.x), FY(p.y)]), on = !o.quiet && s.part === sel;
    crayon(g, q, hits.has(s.part + (s.bumper ? 'b' : '')) ? hot : s.bumper ? '#3b5486' : COL[s.type], { sel: on, alpha: s.type === 'piece' ? .6 : s.type === 'box' ? .16 : .3 });
    if (s.wheel) { g.fillStyle = tint.paper; g.beginPath(); g.arc(FX(s.wheel.x), FY(s.wheel.y), Math.max(2, s.wheel.r * c.s * .3), 0, 7); g.fill(); }
  }
  // the parts that break a limit are painted solid red
  const red = (x0, y0, x1, y1) => { g.save(); g.beginPath(); g.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); g.clip(); g.fillStyle = hot; for (const s of k.shapes) if (!s.bumper) { trace(g, s.pts.map(p => [FX(p.x), FY(p.y)])); g.fill(); } g.restore(); };
  if (tall) { red(0, FY(cap), w, -9999); label(g, `too tall by ${f1(e.top - cap)} in`, FX(0), Math.min(Math.max(FY(e.top) - 14, 68), FY(cap) - 12), hot, { bold: 1, px: 15, align: 'center', keep: w }); }
  if (wideF) { red(FX(lim0), -9999, FX(lim0 + 999), 9999); label(g, `${f1(e.front - half)} in out, limit ${f1(xl)}`, FX(e.front), FY(-0.5) - 34, hot, { bold: 1, px: 15, align: 'center', keep: w }); }
  if (wideB) { red(FX(-lim0), -9999, FX(-lim0 - 999), 9999); label(g, `${f1(-e.back - half)} in out, limit ${f1(xl)}`, FX(e.back), FY(-0.5) - 34, hot, { bold: 1, px: 15, align: 'center', keep: w }); }
  // balance point
  const t = KM.tipping(d, k), gx = FX(t.cg.x), gy = FY(t.cg.y), gc = lift > .5 ? tint.soft : !t.stable ? hot : Math.min(t.brake, t.launch) < 20 ? tint.warn : tint.ink;
  if (lift < .5) dash(g, gx, gy, gx, c.Y(0), gc, 1.5, [3, 4]);
  g.lineWidth = 2; g.strokeStyle = gc; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(gx, gy); g.arc(gx, gy, 9, i * Math.PI / 2, (i + 1) * Math.PI / 2); g.fillStyle = i % 2 ? gc : tint.paper; g.fill(); } g.beginPath(); g.arc(gx, gy, 9, 0, 7); g.stroke();
  // shot
  const shooter = d.parts.find(p => p.type === 'shooter');
  if (shooter && (ps.goal === 'shoot' || (!o.quiet && sel === shooter.id))) {
    const s = KM.shoot(d, ps, ps.goal === 'shoot' ? ps.reach : shooter.id, goal), r = s.result, end = r ? r.end : s.path.length - 1, col = !r ? tint.ink : r.hit ? tint.ok : hot;
    const pts = s.path.slice(0, end).map(p => [c.X(p.x + s.shift), c.Y(p.y)]); if (r) pts.push([c.X(r.at.x), c.Y(r.at.y)]);
    if (r && r.hit) { const z = o.zone; if (z) { g.fillStyle = '#7ed321'; const fx = x => x + dir * (half + num(fr.bumper)), a = c.X(fx(z[0])), q = c.X(fx(z[1])); g.fillRect(Math.min(a, q), c.Y(0) + 1, Math.abs(q - a), 9); g.globalAlpha = 1; } }
    g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = 3.5; g.setLineDash([1, 9]); g.lineWidth = 4; trace(g, pts, false); g.stroke(); g.restore();
    const rr = s.r * c.s; for (const i of [.33, .66, 1]) { const p = pts[Math.floor((pts.length - 1) * i)]; if (!p) continue; g.beginPath(); g.arc(p[0], p[1], rr, 0, 7); g.globalAlpha = .35; g.fillStyle = COL.piece; g.fill(); g.globalAlpha = 1; g.strokeStyle = i === 1 ? col : COL.piece; g.lineWidth = 2; g.stroke(); }
    if (r) { const p = pts[pts.length - 1]; label(g, r.hit ? `goes in at ${f1(r.entry)}°` : { blocked: 'blocked', rim: 'hits the rim', short: 'short', long: 'long', under: 'too low', low: 'too low', high: 'too high' }[r.why], p[0], p[1] - rr - 14, col, { bold: 1, px: 16, align: 'center', keep: w }); }
  }
  // reach point
  if (ps.goal === 'reach' && k.ends[ps.reach] && goal) { const p = KM.toField(ps, k.ends[ps.reach]), okk = KM.inside(p, goal), col = okk ? tint.ok : hot; if (!okk) { dash(g, c.X(p.x), c.Y(p.y), c.X(clamp(p.x, goal.x, goal.x + goal.w)), c.Y(clamp(p.y, goal.y, goal.y + goal.h)), hot, 2.5, [5, 5]); } g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(c.X(p.x), c.Y(p.y), 8, 0, 7); g.moveTo(c.X(p.x) - 13, c.Y(p.y)); g.lineTo(c.X(p.x) + 13, c.Y(p.y)); g.moveTo(c.X(p.x), c.Y(p.y) - 13); g.lineTo(c.X(p.x), c.Y(p.y) + 13); g.stroke(); }
  // labels, skipping ones that would sit on top of another
  const used = []; g.font = FONT(13);
  for (const [t, x, y, col, kind] of labels.sort((a, z) => (z[4] === 1) - (a[4] === 1))) { const tw = g.measureText(t).width; let x0 = kind === 1 ? x : x - tw / 2; if (kind === 1 && x0 + tw > w - 4) x0 = x - tw - 20; if (x < -4 || x > w + 4) continue; x0 = clamp(x0, 4, Math.max(4, w - tw - 4)); if (kind === 2 && (y < 60 || y > h)) continue; if (used.some(u => x0 < u[0] + u[2] + 4 && x0 + tw + 4 > u[0] && Math.abs(y - u[1]) < 15)) continue; used.push([x0, y, tw]); label(g, t, x0, y, col); }
  if (o.name) label(g, o.name, 12, h - 16, tint.ink, { bold: 1, px: 15 });
  return c;
}

// ---------- top view ----------
function drawTop(g, w, h, v, d, ps) {
  const c = camera(v, w, h); grid(g, c); const fr = KM.frameOf(d), L = d.limits, dir = ps.face < 0 ? -1 : 1, k = KM.fk(d, ps), F = d.field, FX = x => c.X(num(ps.x) + dir * x), rc = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  if (F.length && F.width) { g.strokeStyle = tint.field; g.lineWidth = 3; g.strokeRect(c.X(0), c.Y(F.width / 2), F.length * c.s, F.width * c.s); }
  for (const s of F.shapes) if (s.tw && s.ty !== undefined) { const q = KM.shapePoly(s), x0 = Math.min(...q.map(p => p.x)), x1 = Math.max(...q.map(p => p.x)); for (const m of s.ty ? [1, -1] : [1]) { crayon(g, rc(c.X(x0), c.Y(m * s.ty + s.tw / 2), c.X(x1), c.Y(m * s.ty - s.tw / 2)), tint.field, { plain: 1, alpha: .15 }); if (c.s > 1) label(g, s.label.split(/,| body| overhead/)[0], c.X((x0 + x1) / 2), c.Y(m * s.ty), tint.soft, { align: 'center' }); } }
  const goal = F.shapes.find(s => s.id === ps.target && s.kind === 'target'), a = fr.L / 2, b = fr.W / 2, bp = num(fr.bumper), x = KM.lim(L.ext);
  if (x !== null) { g.save(); g.setLineDash([7, 5]); g.strokeStyle = tint.soft; g.lineWidth = 1.5; trace(g, rc(FX(-a - x), c.Y(-b - x), FX(a + x), c.Y(b + x))); g.stroke(); g.restore(); if (c.s > 1.6) label(g, `extension limit ${f1(x)} in`, FX(0), c.Y(b + x) - 10, tint.soft, { align: 'center', keep: w }); }
  crayon(g, rc(FX(-a - bp), c.Y(-b - bp), FX(a + bp), c.Y(b + bp)), '#3b5486', { alpha: .25 }); g.fillStyle = tint.paper; const q0 = rc(FX(-a), c.Y(-b), FX(a), c.Y(b)); trace(g, q0); g.fill(); crayon(g, q0, COL.frame, { alpha: .15, sel: sel === fr.id });
  for (const s of k.shapes) if (s.type !== 'frame') { const p = part2(d, s.part), xs = s.pts.map(q => q.x), W = num(p.wide, 8) / 2, off = num(p.side); crayon(g, rc(FX(Math.min(...xs)), c.Y(off - W), FX(Math.max(...xs)), c.Y(off + W)), COL[s.type], { alpha: .22, sel: s.part === sel }); }
  if (ps.goal === 'shoot') { const s = KM.shoot(d, ps, ps.reach, goal); if (s) { const e = s.result ? s.result.at.x : s.path.at(-1).x + s.shift; dash(g, c.X(s.shift), c.Y(0), c.X(e), c.Y(0), s.result && s.result.hit ? tint.ok : tint.bad, 4, [1, 9]); if (goal) crayon(g, KM.shapePoly({ kind: 'circle', x: goal.x + goal.w / 2, y: 0, r: goal.w / 2 }).map(p => [c.X(p.x), c.Y(p.y)]), tint.ok, { plain: 1, alpha: .25 }); } }
  g.strokeStyle = g.fillStyle = tint.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(FX(a + bp + 2), c.Y(0)); g.lineTo(FX(a + bp + 9), c.Y(0)); g.moveTo(FX(a + bp + 6), c.Y(2.5)); g.lineTo(FX(a + bp + 9), c.Y(0)); g.lineTo(FX(a + bp + 6), c.Y(-2.5)); g.stroke();
  label(g, `${f1(fr.L)} x ${f1(fr.W)} in, ${f1(Math.hypot(fr.L, fr.W))} in corner to corner`, FX(0), c.Y(-b - bp) + 14, tint.ink, { align: 'center', keep: w, bold: 1 });
}
const part2 = (d, id) => d.parts.find(p => p.id === id) || {};

// ---------- handles ----------
const SNAP = v => Math.round(v * 2) / 2;
function handles() {
  const ps = pose(), out = [], P = (x, y) => KM.toField(ps, { x, y }), k = KM.fk(D, ps), h = (id, p, sq) => out.push({ id, x: p.x, y: p.y, sq });
  const p = part(sel), t = p && k.T[p.id];
  if (p) {
    const A = (x, y) => { const q = KM.at(t, x, y); return P(q.x, q.y); };
    if (p.type === 'frame') { h('L', P(p.L / 2, p.bottom + p.h / 2), 1); }
    if (p.type === 'box') { h('move', A(0, 0)); h('size', A(p.w / 2, p.h / 2), 1); }
    if (p.type === 'roller') { h('move', A(0, 0)); h('d', A(p.d / 2, 0), 1); }
    if (p.type === 'piece') h('move', A(0, 0));
    if (p.type === 'elevator') { h('move', A(0, 0)); h('h', A(0, p.h), 1); const e = k.ends[p.id]; h('joint', P(e.x, e.y)); }
    if (p.type === 'arm') { h('move', A(0, 0)); h('joint', A(p.len, 0)); h('len', A(p.len + Math.max(4, 34 / view.s), 0), 1); }
    if (p.type === 'shooter') { h('move', A(0, 0)); h('aim', A(KM.speedOf(ps, p), 0)); }
  }
  const s = mine(selF);
  if (s && s.own) { if (s.kind === 'line' || s.kind === 'mark') { h('p1', { x: s.x1, y: s.y1 }); h('p2', { x: s.x2, y: s.y2 }); } else if (s.kind === 'circle') { h('fmove', s); h('fr', { x: s.x + s.r, y: s.y }, 1); } else { h('fmove', { x: s.x + s.w / 2, y: s.y + s.h / 2 }); h('fsize', { x: s.x + s.w, y: s.y + s.h }, 1); } }
  return out;
}
function drawHandles(g, c) {
  for (const q of handles()) { const x = c.X(q.x), y = c.Y(q.y), r = 9; g.beginPath(); q.sq ? g.rect(x - r + 1, y - r + 1, 2 * r - 2, 2 * r - 2) : g.arc(x, y, r, 0, 7); g.fillStyle = q.id === 'joint' || q.id === 'aim' ? '#ffb000' : '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#17201a'; g.stroke(); }
  const p = part(sel); if (!p) return; const hs = handles(), at = id => hs.find(q => q.id === id), J = at('joint'), A = at('aim'), v = KM.joint(pose(), p);
  if (J) label(g, p.type === 'arm' ? `${f1(v)}°` : `${f1(v)} in`, c.X(J.x) + 15, c.Y(J.y) - 17, tint.ink, { bold: 1, px: 15 });
  if (A) label(g, `${f1(v)}° at ${f1(KM.speedOf(pose(), p))} ft/s`, c.X(A.x) + 15, c.Y(A.y), tint.ink, { bold: 1, px: 15, keep: c.w });
}

// ---------- draw loop ----------
let queued = false, cam = null;
function draw() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; paint(); }); }
function paint() {
  const a = size(cv), g = cv.getContext('2d'); g.setTransform(a.q, 0, 0, a.q, 0, 0); const ps = shown();
  if (mode === 'top') { drawTop(g, a.w, a.h, tview, D, ps); cam = camera(tview, a.w, a.h); return; }
  cam = drawSide(g, a.w, a.h, view, D, ps, { zone: CHK && CHK.zone && CHK.zone.best, name: other ? D.name : '' });
  if (!live) drawHandles(g, cam);
  if (ruler) { const { a: p, b: q } = ruler; g.strokeStyle = tint.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(cam.X(p.x), cam.Y(p.y)); g.lineTo(cam.X(q.x), cam.Y(q.y)); g.stroke(); for (const m of [p, q]) { g.beginPath(); g.arc(cam.X(m.x), cam.Y(m.y), 5, 0, 7); g.fillStyle = '#ffb000'; g.fill(); g.stroke(); } label(g, `${f1(Math.hypot(q.x - p.x, q.y - p.y))} in  (${f1(Math.abs(q.x - p.x))} across, ${f1(Math.abs(q.y - p.y))} up)`, cam.X((p.x + q.x) / 2), cam.Y((p.y + q.y) / 2) - 16, tint.ink, { bold: 1, px: 15, align: 'center', keep: cam.w }); }
  if (other && lib[other]) { const O = lib[other], s = size(cv2), g2 = cv2.getContext('2d'); g2.setTransform(s.q, 0, 0, s.q, 0, 0); drawSide(g2, s.w, s.h, view, O, matchPose(O, ps), { quiet: 1, name: O.name }); }
}
const matchPose = (O, ps) => { const i = D.poses.findIndex(p => p.id === D.cur); return O.poses.find(p => p.name.toLowerCase() === ps.name.toLowerCase()) || O.poses[Math.min(i, O.poses.length - 1)]; };
function fit() {
  const r = cv.getBoundingClientRect(); if (!r.width) return; const ps = pose(), pts = KM.fk(D, ps).shapes.flatMap(s => s.pts.map(p => KM.toField(ps, p))), goal = mine(ps.target), half = KM.frameOf(D).L / 2;
  if (mode === 'top') { const W = D.field.width || 0; tview = { x: num(ps.x) + (goal ? (goal.x + goal.w / 2 - ps.x) / 2 : 0), y: 0, s: clamp(Math.min(r.width / (goal ? Math.abs(goal.x + goal.w / 2 - ps.x) + 110 : 110), r.height / 90), .3, 14) }; draw(); return; }
  let x0 = Math.min(...pts.map(p => p.x), num(ps.x) - half - 10), x1 = Math.max(...pts.map(p => p.x), num(ps.x) + half + 10), y1 = Math.max(...pts.map(p => p.y), 34);
  if (goal) { x0 = Math.min(x0, goal.x); x1 = Math.max(x1, goal.x + goal.w); y1 = Math.max(y1, goal.y + goal.h + 6); }
  if (ps.goal === 'shoot' && goal) { const s = KM.shoot(D, ps, ps.reach, goal); if (s) for (const p of s.path.slice(0, s.result.end)) { y1 = Math.max(y1, p.y); x1 = Math.max(x1, p.x + s.shift); x0 = Math.min(x0, p.x + s.shift); } }
  const top = 62, bot = 34, s = clamp(Math.min((r.width - 44) / (x1 - x0), (r.height - top - bot) / y1), .4, 16); view = { x: (x0 + x1) / 2, s, y: (r.height / 2 - bot) / s }; userView = false; draw();
}
function zoom(f, px, py) { const v = mode === 'top' ? tview : view, r = cv.getBoundingClientRect(); px ??= r.width / 2; py ??= r.height / 2; const x = v.x + (px - r.width / 2) / v.s, y = v.y - (py - r.height / 2) / v.s; v.s = clamp(v.s * f, .3, 60); v.x = x - (px - r.width / 2) / v.s; v.y = y + (py - r.height / 2) / v.s; userView = true; draw(); }

// ---------- pointer ----------
const ptr = new Map(); let drag = null, pinch = null, downAt = null, moved = false;
const local = e => { const r = cv.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
const world = q => { const v = mode === 'top' ? tview : view, r = cv.getBoundingClientRect(); return { x: v.x + (q.px - r.width / 2) / v.s, y: v.y - (q.py - r.height / 2) / v.s }; };
const inPoly = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i].y > p.y) !== (q[j].y > p.y) && p.x < (q[j].x - q[i].x) * (p.y - q[i].y) / (q[j].y - q[i].y) + q[i].x) c = !c; return c; };
const near = (p, q) => { let d = Infinity; q.forEach((a, i) => { const b = q[(i + 1) % q.length], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, u = L ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L, 0, 1) : 0; d = Math.min(d, Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy)); }); return d; };
function hitPart(w, pad) { const ps = pose(), s = KM.fk(D, ps).shapes.map(s => ({ part: s.part, type: s.type, q: s.pts.map(p => KM.toField(ps, p)) })), order = { piece: 0, roller: 1, arm: 2, shooter: 3, elevator: 4, box: 5, frame: 6 }; s.sort((a, b) => (b.part === sel) - (a.part === sel) || order[a.type] - order[b.type]); const inn = s.find(a => inPoly(w, a.q)); if (inn) return inn.part; const n = s.find(a => near(w, a.q) < pad); return n && n.part; }
function hitField(w, pad) { const list = KM.visible(D, pose()), sz = s => (s.w || s.r || 1) * (s.h || s.r || 1); return list.map(s => { const q = KM.shapePoly(s); return { s, d: q.length > 2 && inPoly(w, q) ? 0 : near(w, q) }; }).filter(a => a.d < pad).sort((a, b) => (b.s.own === true) - (a.s.own === true) || (a.d > 0) - (b.d > 0) || sz(a.s) - sz(b.s) || a.d - b.d)[0]?.s; }
function tip(s, extra) { const t = $('tip'); if (!s) { t.hidden = true; return; } t.replaceChildren(el('b', { text: (s.label || 'Field shape') + (s.approx ? ' (approximate)' : '') }), el('span', { text: [s.note, s.own ? 'You added this shape.' : 'Source: ' + (s.rules.length ? s.rules.map(r => /^\d/.test(r) ? 'section ' + r : r).join(', ') + (D.field.year ? ` of the ${D.field.year} manual` : '') : 'none given') + '.'].filter(Boolean).join(' ') })); t.hidden = false; }
const parentT = p => { const k = KM.fk(D, pose()); return p.parent && k.C[p.parent] ? k.C[p.parent] : { x: 0, y: 0, r: 0 }; };
const toRobot = w => { const ps = pose(); return { x: (w.x - ps.x) * (ps.face < 0 ? -1 : 1), y: w.y - num(ps.lift) }; };
cv.addEventListener('pointerdown', e => {
  if (anim) endAnim(); cv.setPointerCapture(e.pointerId); const q = local(e); ptr.set(e.pointerId, q); moved = false; downAt = q;
  if (ptr.size === 2) { drag = null; const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.px - b.px, a.py - b.py), x: (a.px + b.px) / 2, y: (a.py + b.py) / 2 }; return; }
  if (ptr.size > 2) return;
  const w = world(q), touchy = e.pointerType === 'touch', R = (touchy ? 26 : 15) / view.s;
  if (measuring && mode === 'side') { ruler = { a: { x: SNAP(w.x), y: SNAP(w.y) }, b: { x: SNAP(w.x), y: SNAP(w.y) } }; drag = { t: 'ruler' }; draw(); return; }
  if (mode === 'side') {
    const h = handles().map(h => ({ h, d: Math.hypot(h.x - w.x, h.y - w.y) })).filter(a => a.d < R).sort((a, b) => a.d - b.d)[0];
    if (h) { drag = { t: 'handle', id: h.h.id, off: { x: h.h.x - w.x, y: h.h.y - w.y } }; return; }
    const id = hitPart(w, (touchy ? 9 : 4) / view.s);
    if (id) { const was = sel === id; if (!was) choose(id); drag = !touchy || was ? { t: 'part', id, at: w, start: grab(id) } : { t: 'pan', v: { ...view } }; return; }
    const s = hitField(w, (touchy ? 14 : 7) / view.s);
    if (s && s.own && s.id === selF) { drag = { t: 'fshape', s, at: w, o: { ...s } }; return; }
  }
  drag = { t: 'pan', v: { ...(mode === 'top' ? tview : view) } };
});
const grab = id => { const p = part(id); return p.type === 'frame' ? { x: pose().x } : (() => { const c = KM.at(parentT(p), p.x, p.y); return { cx: c.x, cy: c.y }; })(); };
cv.addEventListener('pointermove', e => {
  const q = local(e);
  if (!ptr.has(e.pointerId)) { if (e.pointerType !== 'touch' && mode === 'side') { const w = world(q), h = handles().some(h => Math.hypot(h.x - w.x, h.y - w.y) < 15 / view.s), id = hitPart(w, 4 / view.s), s = !h && !id && hitField(w, 7 / view.s); cv.style.cursor = measuring ? 'crosshair' : h ? 'grab' : id ? 'move' : s ? 'help' : 'default'; tip(s || mine(selF)); } return; }
  ptr.set(e.pointerId, q); if (Math.hypot(q.px - downAt.px, q.py - downAt.py) > (e.pointerType === 'touch' ? 6 : 3)) moved = true;
  if (pinch && ptr.size >= 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.px - b.px, a.py - b.py), x = (a.px + b.px) / 2, y = (a.py + b.py) / 2, v = mode === 'top' ? tview : view; v.x -= (x - pinch.x) / v.s; v.y += (y - pinch.y) / v.s; zoom(d / Math.max(1, pinch.d), x, y); pinch = { d, x, y }; return; }
  if (!drag || !moved) return; const w = world(q);
  if (drag.t === 'pan') { const v = mode === 'top' ? tview : view; v.x = drag.v.x - (q.px - downAt.px) / v.s; v.y = drag.v.y + (q.py - downAt.py) / v.s; userView = true; draw(); return; }
  if (drag.t === 'ruler') { ruler.b = { x: SNAP(w.x), y: SNAP(w.y) }; draw(); return; }
  if (drag.t === 'part') movePart(part(drag.id), drag.start, w.x - drag.at.x, w.y - drag.at.y);
  if (drag.t === 'fshape') { const s = drag.s, o = drag.o, dx = SNAP(w.x - drag.at.x), dy = SNAP(w.y - drag.at.y); for (const n of ['x', 'x1', 'x2']) if (o[n] !== undefined) s[n] = o[n] + dx; for (const n of ['y', 'y1', 'y2']) if (o[n] !== undefined) s[n] = o[n] + dy; }
  if (drag.t === 'handle') dragHandle(drag.id, { x: w.x + drag.off.x, y: w.y + drag.off.y });
  changed();
});
const setAt = (p, x, y) => { const q = KM.inv(parentT(p), x, y); p.x = SNAP(q.x); p.y = SNAP(q.y); };
function movePart(p, o, dx, dy) { const ps = pose(); if (p.type === 'frame') { ps.x = SNAP(o.x + dx); return; } setAt(p, o.cx + dx * (ps.face < 0 ? -1 : 1), o.cy + dy); }
function dragHandle(id, w) {
  const s = mine(selF), ps = pose(), p = part(sel);
  if (id === 'p1') { s.x1 = SNAP(w.x); s.y1 = SNAP(w.y); return; } if (id === 'p2') { s.x2 = SNAP(w.x); s.y2 = SNAP(w.y); return; }
  if (id === 'fmove') { s.x = SNAP(w.x - (s.w || 0) / 2); s.y = SNAP(w.y - (s.h || 0) / 2); return; } if (id === 'fsize') { s.w = Math.max(.5, SNAP(w.x - s.x)); s.h = Math.max(.5, SNAP(w.y - s.y)); return; } if (id === 'fr') { s.r = Math.max(.5, SNAP(Math.hypot(w.x - s.x, w.y - s.y))); return; }
  const r = toRobot(w), t = KM.fk(D, ps).T[p.id], q = KM.inv(t, r.x, r.y);
  if (id === 'L') { const f = Math.max(12, SNAP(2 * Math.abs(r.x))); p.wheelbase = Math.max(4, +(p.wheelbase + f - p.L).toFixed(2)); p.L = f; }
  if (id === 'move') setAt(p, r.x, r.y);
  if (id === 'size') { const nw = Math.max(1, SNAP(q.x + p.w / 2)), nh = Math.max(1, SNAP(q.y + p.h / 2)), c = KM.at(t, (nw - p.w) / 2, (nh - p.h) / 2); p.w = nw; p.h = nh; const m = KM.inv(parentT(p), c.x, c.y); p.x = +m.x.toFixed(2); p.y = +m.y.toFixed(2); }
  if (id === 'd') p.d = Math.max(.5, SNAP(2 * Math.hypot(q.x, q.y)));
  if (id === 'h') p.h = Math.max(6, SNAP(q.y));
  if (id === 'len') p.len = Math.max(2, SNAP(q.x - Math.max(4, 34 / view.s)));
  if (id === 'joint' && p.type === 'elevator') ps.j[p.id] = clamp(SNAP(q.y - KM.CARRIAGE / 2), 0, p.travel);
  if ((id === 'joint' && p.type === 'arm') || id === 'aim') { const par = parentT(p), a = (Math.atan2(r.y - t.y, r.x - t.x) - par.r) / KM.D2R, old = KM.joint(ps, p); let v = Math.round(a); while (v - old > 180) v -= 360; while (v - old < -180) v += 360; ps.j[p.id] = clamp(v, -360, 360); if (id === 'aim') ps.j[p.id + ':v'] = clamp(SNAP(Math.hypot(r.x - t.x, r.y - t.y)), 1, 120); }
}
function up(e) {
  if (!ptr.delete(e.pointerId)) return; if (pinch) { if (ptr.size < 2) pinch = null; drag = null; return; }
  const d = drag; drag = null; if (!d) return;
  if (!moved && mode === 'side' && !measuring) { const w = world(downAt), touchy = e.pointerType === 'touch', id = d.t === 'handle' ? sel : hitPart(w, (touchy ? 9 : 4) / view.s);
    if (id) { if (id !== sel) choose(id); } else { const s = d.t === 'handle' ? mine(selF) : hitField(w, (touchy ? 14 : 7) / view.s); if (d.t !== 'handle') { sel = null; selF = s ? s.id : null; tip(s); if (s && s.own) tab = 'field'; else if (tab === 'part') tab = 'check'; refresh(); } } return; }
  if (d.t !== 'pan' && d.t !== 'ruler' && moved) { commit(); refresh(); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', e => { if (!ptr.size && e.pointerType !== 'touch') tip(mine(selF)); });
cv.addEventListener('wheel', e => { e.preventDefault(); const q = local(e); zoom(Math.exp(-clamp(e.deltaY, -120, 120) * .0022), q.px, q.py); }, { passive: false });
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || $('dlg').open) return; const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z', y = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y';
  if (z && !e.shiftKey) { e.preventDefault(); step(past, future); } else if (y || (z && e.shiftKey)) { e.preventDefault(); step(future, past); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && (sel || selF)) { e.preventDefault(); sel ? removePart(sel) : removeShape(selF); }
  else if (e.key === 'Escape') { sel = selF = null; ruler = null; tip(null); refresh(); }
  else if (/^Arrow/.test(e.key) && document.activeElement === cv) { const p = part(sel) || KM.frameOf(D), dx = { ArrowLeft: -.5, ArrowRight: .5 }[e.key] || 0, dy = { ArrowUp: .5, ArrowDown: -.5 }[e.key] || 0; e.preventDefault(); movePart(p, grab(p.id), dx, dy); changed(); commit(); refresh(); }
});

// ---------- editing ----------
let chkT = 0, panT = 0;
function changed() { draw(); clearTimeout(chkT); chkT = setTimeout(runChecks, 60); if (!panT) panT = setTimeout(() => { panT = 0; if (!$('panel').contains(document.activeElement) || drag) panel(); }, 90); }
function refresh() { toolbar(); runChecks(); panel(); draw(); }
function choose(id) { sel = id; selF = null; tip(null); tab = 'part'; if (id && part(id).type === 'shooter' && pose().goal === 'shoot') tab = 'shot'; refresh(); }
function addPart(type) {
  const host = part(sel), on = host && (host.type === 'arm' || host.type === 'elevator') && type !== 'elevator' && type !== 'frame' ? host : null, o = { name: NAMES[type] };
  if (on) Object.assign(o, { parent: on.id, x: 0, y: 0 }); else if (type !== 'elevator') { const f = KM.frameOf(D); o.x = type === 'roller' ? f.L / 2 - 2 : 0; }
  if (type === 'piece') { const f = (FIELDS[D.field.year] || packField || { pieces: [] }).pieces.find(p => p.name === D.piece.name); Object.assign(o, { name: D.piece.name, d: D.piece.d, weight: D.piece.weight, wide: D.piece.d }); if (f && f.shape) { o.shape = f.shape; o.len = f.len; } }
  const n = D.parts.filter(p => p.type === type).length; if (n) o.name += ' ' + (n + 1);
  const p = KM.make(type, o); D.parts.push(p); commit(); sel = p.id; selF = null; tab = 'part'; refresh(); if (!userView) fit();
}
function removePart(id) { const p = part(id); if (!p || p.type === 'frame') { toast('Every robot needs its drivetrain.'); return; } const k = KM.fk(D, pose()); for (const c of D.parts) if (c.parent === id) { const w = KM.at(k.C[id], c.x, c.y), t = parentT(p), q = KM.inv(t, w.x, w.y); c.parent = p.parent; c.x = +q.x.toFixed(2); c.y = +q.y.toFixed(2); } D.parts = D.parts.filter(q => q.id !== id); for (const ps of D.poses) { delete ps.j[id]; delete ps.j[id + ':v']; if (ps.reach === id) ps.reach = ''; } sel = null; commit(); refresh(); toast('Removed. Undo brings it back.'); }
function reparent(p, id) { const c = KM.at(parentT(p), p.x, p.y); p.parent = id; const q = KM.inv(parentT(p), c.x, c.y); p.x = +q.x.toFixed(2); p.y = +q.y.toFixed(2); }
function removeShape(id) { const s = mine(id); if (!s) return; if (!s.own) { toast('This shape came with the field. Copy it to make one you can edit.'); return; } D.field.shapes = D.field.shapes.filter(q => q.id !== id); selF = null; tip(null); commit(); refresh(); }
function endAnim() { cancelAnimationFrame(anim); anim = null; live = null; draw(); }
function goPose(id) { const a = shown(), b = D.poses.find(p => p.id === id); if (!b) return; if (anim) endAnim(); D.cur = id; touch(); lastJson = JSON.stringify({ ...D, updated: 0 }); const same = a.scene === b.scene && a.face === b.face; refresh(); if (calm.matches || a.id === b.id) { fit(); return; }
  const t0 = performance.now(), from = same ? a : { ...a, x: b.x, face: b.face }, v0 = { ...view }; fit(); const v1 = { ...view }; const run = t => { const u = clamp((t - t0) / 600, 0, 1), s = u * u * (3 - 2 * u); live = { ...KM.lerpPose(D, from, b, s), id: b.id, goal: u < 1 ? '' : b.goal }; if (mode === 'side') view = { x: v0.x + (v1.x - v0.x) * s, y: v0.y + (v1.y - v0.y) * s, s: v0.s + (v1.s - v0.s) * s }; if (u < 1) { anim = requestAnimationFrame(run); draw(); } else endAnim(); }; anim = requestAnimationFrame(run); }

// ---------- checks ----------
function runChecks() {
  const ps = pose(), goal = mine(ps.target); CHK = { design: KM.designChecks(D), poses: D.poses.map(p => ({ p, list: KM.poseChecks(D, p) })), sweep: KM.sweepChecks(D) };
  CHK.zone = ps.goal === 'shoot' && goal && goal.kind === 'target' ? KM.safeZone(D, ps, ps.reach, goal) : null;
  const every = [...CHK.design, ...CHK.poses.flatMap(q => q.list), ...CHK.sweep], n = every.filter(c => c.level === 'bad').length, w = every.filter(c => c.level === 'warn').length, here = CHK.poses.find(q => q.p === ps).list.find(c => c.level === 'bad'), b = $('pill');
  b.className = n ? 'bad' : w ? 'warn' : 'ok'; b.textContent = n ? (n === 1 ? '1 problem' : n + ' problems') : w ? (w === 1 ? '1 warning' : w + ' warnings') : 'All checks pass'; b.title = here ? here.text : 'See the checks';
  for (const c of $('top').querySelectorAll('[data-pose]')) { const q = CHK.poses.find(x => x.p.id === c.dataset.pose), bad = q && (q.list.some(x => x.level === 'bad')); c.firstChild.textContent = bad ? '\u2715 ' : ''; }
  if (tab === 'check' || (tab === 'shot' && !$('panel').contains(document.activeElement))) panel(); draw();
}

// ---------- toolbar ----------
function toolbar() {
  $('dname').textContent = D.name + ' \u25be';
  const top = $('top'), sc = top.scrollLeft, T = (t, on, fn, o = {}) => el('button', { text: t, 'aria-pressed': on === null ? undefined : String(!!on), onclick: fn, ...o });
  const plain = (t, fn, o) => { const b = el('button', { text: t, onclick: fn, ...o }); return b; };
  top.replaceChildren(...D.poses.map(p => { const b = el('button', { 'aria-pressed': String(p.id === D.cur), onclick: () => goPose(p.id) }, el('span', {}), p.name); b.dataset.pose = p.id; return b; }), plain('+ Pose', () => { const n = { ...JSON.parse(JSON.stringify(pose())), id: KM.uid('s'), name: 'Pose ' + (D.poses.length + 1), start: false }; D.poses.push(n); D.cur = n.id; tab = 'pose'; commit(); refresh(); }),
    T('Sweep', sweepOn, () => { sweepOn = !sweepOn; toolbar(); runChecks(); }, { title: 'Show every spot the robot passes through between poses' }), T('Measure', measuring, () => { measuring = !measuring; ruler = null; if (measuring) { toast('Drag on the sketch to measure.'); mode = 'side'; } toolbar(); runChecks(); }), T(mode === 'top' ? 'Side view' : 'Top view', null, () => { mode = mode === 'top' ? 'side' : 'top'; tip(null); toolbar(); runChecks(); fit(); }),
    plain('Undo', () => step(past, future), { disabled: !past.length, id: 'undo' }), plain('Redo', () => step(future, past), { disabled: !future.length, id: 'redo' }));
  top.querySelectorAll('[aria-pressed=undefined]').forEach(b => b.removeAttribute('aria-pressed')); top.scrollLeft = sc;
  const host = part(sel), on = host && (host.type === 'arm' || host.type === 'elevator');
  $('add').replaceChildren(el('b', { text: on ? `Add to ${host.name}:` : 'Add:' }), ...Object.keys(NAMES).filter(t => t !== 'frame').map(t => { const s = el('span', { className: 'sw' }); s.style.background = COL[t]; return el('button', { onclick: () => addPart(t), id: 'add-' + t }, s, NAMES[t]); }));
  $('views').classList.toggle('two', !!other);
}
const TABS = [['start', 'Start'], ['part', 'Part'], ['check', 'Checks'], ['pose', 'Pose'], ['shot', 'Shot'], ['limit', 'Limits'], ['field', 'Field'], ['cmp', 'Compare']];

// ---------- panel ----------
let fid = 0;
function field(name, v, set, o = {}) {
  const i = el('input', { type: o.text ? 'text' : 'number', value: v ?? '', step: o.step || 'any', id: 'f' + fid++, placeholder: o.ph || '', maxLength: o.text ? 60 : undefined });
  if (o.text) i.maxLength = 60; else i.inputMode = 'decimal';
  i.addEventListener('input', () => { if (o.text) set(i.value.replace(/\u2014/g, ', ')); else { if (i.value === '' && !o.blank) return; let n = i.value === '' ? null : num(i.value, null); if (n === null && !o.blank) return; if (n !== null) { if (o.min !== undefined) n = Math.max(o.min, n); if (o.max !== undefined) n = Math.min(o.max, n); } set(n); } changed(); });
  i.addEventListener('change', () => { commit(); setTimeout(() => { toolbar(); runChecks(); }, 0); });
  return el('label', {}, name, i);
}
function pick(name, v, opts, set) { const s = el('select', { id: 'f' + fid++, onchange: () => { set(s.value); commit(); refresh(); } }, ...opts.map(([a, b]) => el('option', { value: a, text: b, selected: a === v }))); return el('label', {}, name, s); }
function tick(name, v, set) { const c = el('input', { type: 'checkbox', checked: !!v, id: 'f' + fid++, onchange: () => { set(c.checked); commit(); refresh(); } }); return el('label', { className: 'ck' }, c, name); }
function slide(name, v, min, max, set, st = .5) {
  const r = el('input', { type: 'range', id: 'f' + fid++, 'aria-label': name }), n = el('input', { type: 'number', step: 'any', value: +(+v).toFixed(2), id: 'f' + fid++, 'aria-label': name + ', exact value' }); r.min = min; r.max = Math.max(max, v); r.step = st; r.value = v; n.inputMode = 'decimal';
  r.addEventListener('input', () => { n.value = r.value; set(+r.value); changed(); }); n.addEventListener('input', () => { const q = num(n.value, null); if (q === null) return; r.value = q; set(q); changed(); });
  for (const i of [r, n]) i.addEventListener('change', () => { commit(); setTimeout(() => { toolbar(); runChecks(); }, 0); }); return el('div', { className: 'sl' }, el('span', { className: 'small', text: name }), el('div', {}, r, n));
}
const H = t => el('h3', { text: t }), P = (t, c) => el('p', { text: t, className: c || '' }), G2 = (...k) => el('div', { className: 'g2' }, ...k), B = (t, fn, c, o = {}) => el('button', { text: t, onclick: fn, className: c || '', ...o }), Bs = (...k) => el('div', { className: 'btns' }, ...k);
const listOf = (items, empty) => el('ul', { className: 'chk' }, ...(items.length ? [...items].sort((a, b) => 'bwo'.indexOf(a.level[0]) - 'bwo'.indexOf(b.level[0])).map(c => el('li', { className: c.level, text: c.text })) : [el('li', { className: 'ok', text: empty })]));
function panel() {
  fid = 0; const box = $('panel'), y = box.dataset.tab === tab ? box.scrollTop : 0; box.dataset.tab = tab;
  const tb = $('tabs'), old = tb.scrollLeft; tb.replaceChildren(...TABS.map(([k, n]) => el('button', { text: n, role: 'tab', 'aria-selected': String(tab === k), id: 'tab-' + k, onclick: () => { tab = k; panel(); } })));
  tb.scrollLeft = old; const cur = $('tab-' + tab); if (cur && box.dataset.shown !== tab) tb.scrollLeft = cur.offsetLeft - 40; box.dataset.shown = tab;
  box.replaceChildren(...PANELS[tab]().flat().filter(Boolean)); box.scrollTop = y;
}
const jointSliders = (ps, p) => {
  const v = KM.joint(ps, p);
  if (p.type === 'elevator') return [slide(`${p.name} height (in up from its base)`, v, 0, p.travel, n => { ps.j[p.id] = n; })];
  if (p.type === 'arm') return [slide(`${p.name} angle (degrees)`, v, -180, 180, n => { ps.j[p.id] = n; }, 1)];
  if (p.type === 'shooter') return [slide(`${p.name} angle (degrees up)`, v, 0, 90, n => { ps.j[p.id] = n; }, .5), slide(`${p.name} exit speed (ft/s)`, KM.speedOf(ps, p), 5, 60, n => { ps.j[p.id + ':v'] = n; }, .5)];
  return [];
};
const targets = ps => [['', 'Pick a target'], ...D.field.shapes.filter(s => s.kind === 'target').map(s => [s.id, s.label + (s.group && ps.scene !== 'All' && s.group !== ps.scene ? ` (${s.group})` : '')])];
const setTarget = (ps, v) => { ps.target = v; const s = mine(v); if (s && s.group && ps.scene !== 'All') ps.scene = s.group; };
const PANELS = {
  start: () => [el('h2', { text: 'Turn your idea into a robot sketch' }), P('This is a side view, to scale, in inches. Red means something is wrong. Try these three things:'),
    el('ol', {}, el('li', { text: 'Drag the gray drivetrain left and right. Watch the shot go in, fall short, or fly too far. The green strip on the carpet is where the front bumper can be and still score.' }), el('li', { text: 'Tap a pose at the top, like Intake or Climb. The robot moves, and every pose gets its own checks.' }), el('li', { text: 'Tap the purple arm, then drag its orange dot to swing it. Drag the square to make it longer. Swing it too far out and see what turns red.' })),
    Bs(B('Start my own robot', () => designs('new'), 'go'), B('See all checks', () => { tab = 'check'; panel(); })),
    H('Good to know'), P('White dots move a part. White squares change its size. Orange dots move a joint, and each pose remembers its own joints.'), P('Pick an arm or elevator first, then add a part, and the new part rides on it.'), P('Two fingers or the mouse wheel zoom. Drag empty space to slide the page. Tap a field shape to see where its size comes from.'), P('Colors: gray drivetrain with dark blue bumpers, blue elevator, purple arm, teal roller, orange box, pink shooter, yellow game piece. The black and white circle is the balance point.'), P('This is a quick sketch, not real CAD. It ignores bending, motor power, and anything off to the side. Prove the idea here, then build it in Onshape.', 'small')],
  part: () => {
    const p = part(sel); if (!p) return [el('h2', { text: 'No part picked' }), P('Tap a part in the sketch, or pick one here.'), el('div', { className: 'list' }, ...D.parts.map(q => { const s = el('span', { className: 'sw' }); s.style.background = COL[q.type]; return el('button', { onclick: () => choose(q.id) }, s, q.name); }))];
    const F = (n, k, o = {}) => field(n, p[k], v => { p[k] = v; }, { min: KM.MIN[k], ...o }), ps = pose(), out = [el('h2', { text: p.name }), field('Name', p.name, v => { p.name = v || NAMES[p.type]; }, { text: 1 })];
    if (p.type !== 'frame') { const bad = new Set([p.id]); let more = true; while (more) { more = false; for (const q of D.parts) if (bad.has(q.parent) && !bad.has(q.id)) { bad.add(q.id); more = true; } } out.push(pick('Attached to', p.parent, [['', 'Robot frame'], ...D.parts.filter(q => (q.type === 'arm' || q.type === 'elevator') && !bad.has(q.id)).map(q => [q.id, q.name])], v => reparent(p, v))); }
    const js = jointSliders(ps, p); if (js.length) out.push(H(`In the ${ps.name} pose`), ...js);
    out.push(H('Size and weight'));
    if (p.type === 'frame') out.push(G2(F('Length, front to back', 'L'), F('Width', 'W'), F('Wheel to wheel, front to back', 'wheelbase'), F('Wheel size', 'wheelD'), F('Space under the frame', 'bottom'), F('Frame height', 'h'), F('Bumper thickness', 'bumper'), F('Drivetrain weight, lb', 'weight'), F('Battery weight, lb', 'battery'), F('Battery place (+ is front)', 'batteryX'), F('Bumper weight, lb', 'bumperWeight'), F('Drivetrain balance point (+ is front)', 'cgx')), slide('Robot place on the field', ps.x, 0, D.field.length || 400, v => { ps.x = v; }));
    else {
      const xy = [F(p.parent ? 'Along the parent' : 'Forward (+) or back', 'x'), F(p.parent ? 'Off to the side of it' : 'Height above carpet', 'y')], wt = F('Weight, lb', 'weight');
      out.push(G2(...({ box: () => [F('Length', 'w'), F('Height', 'h'), ...xy, F('Turned, degrees', 'rot'), wt], roller: () => [F('Diameter', 'd'), wt, ...xy], arm: () => [F('Length', 'len'), F('Thickness', 'thick'), ...xy, wt], piece: () => [F('Diameter', 'd'), p.shape === 'tube' ? F('Length', 'len') : wt, ...(p.shape === 'tube' ? [wt, F('Turned, degrees', 'rot')] : []), ...xy], shooter: () => [F('Housing size', 'size'), wt, ...xy], elevator: () => [F('Frame height', 'h'), field('Moving stages', p.stages, v => { p.stages = clamp(Math.round(v), 0, 5); }, { min: 0, max: 5, step: 1 }), F('Carriage travel', 'travel'), F('Lean forward, degrees', 'tilt'), ...xy, wt, F('Carriage weight, lb', 'carriageWeight')] })[p.type](), F('Width (top view)', 'wide'), F('Sideways place (top view)', 'side')));
      if (p.type === 'elevator') out.push(P(`With ${p.stages} moving ${p.stages === 1 ? 'stage' : 'stages'}, a ${f1(p.h)} in frame can lift the carriage about ${f1((p.stages + 1) * Math.max(0, p.h - 4))} in.`, 'small'));
      if (p.type === 'piece') out.push(pick('Shape', p.shape, [['ball', 'Ball'], ['tube', 'Tube']], v => { p.shape = v; }));
      out.push(Bs(B('Duplicate', () => { const q = KM.make(p.type, { ...p, id: KM.uid('p'), name: p.name.slice(0, 34) + ' copy', x: p.x + 3 }); D.parts.push(q); for (const s of D.poses) { if (s.j[p.id] !== undefined) s.j[q.id] = s.j[p.id]; if (s.j[p.id + ':v'] !== undefined) s.j[q.id + ':v'] = s.j[p.id + ':v']; } sel = q.id; commit(); refresh(); }), B('Delete', () => removePart(p.id))));
    }
    out.push(P('Weights are guesses until you weigh something like it. Change them.', 'small')); return out;
  },
  check: () => { const ps = pose(), here = CHK.poses.find(q => q.p === ps), rest = CHK.poses.filter(q => q.p !== ps); return [el('h2', { text: 'Checks' }), H(`${ps.name} pose`), listOf(here.list), H('Whole robot'), listOf(CHK.design, 'No limits set.'), H('Moving between poses'), listOf(CHK.sweep, 'Nothing breaks a limit on the way.'), P('This assumes all joints move at the same time, in a straight line. Moving one joint first can fix a problem here.', 'small'), ...rest.flatMap(q => { const b = q.list.filter(c => c.level !== 'ok'); return [H(`${q.p.name} pose`), listOf(b, 'No problems.')]; })]; },
  pose: () => { const ps = pose(), scenes = [...new Set(D.field.shapes.map(s => s.group).filter(Boolean))], ends = D.parts.filter(p => p.type !== 'frame').map(p => [p.id, p.name]);
    return [el('h2', { text: `${ps.name} pose` }), field('Name', ps.name, v => { ps.name = v.slice(0, 24) || 'Pose'; toolbar(); }, { text: 1 }), tick('This is how the robot starts the match', ps.start, v => { ps.start = v; }),
      H('Joints'), ...(D.parts.flatMap(p => jointSliders(ps, p))), D.parts.some(p => ['arm', 'elevator', 'shooter'].includes(p.type)) ? null : P('Add an arm, elevator or shooter to get joints here.', 'small'),
      H('Where the robot is'), slide('Middle of the robot, in from the wall', ps.x, 0, D.field.length || 400, v => { ps.x = v; }), slide('Lifted off the carpet (for a climb)', ps.lift, 0, 60, v => { ps.lift = Math.max(0, v); }), G2(pick('Facing', String(ps.face), [['1', 'Away from wall'], ['-1', 'Toward wall']], v => { ps.face = +v; }), pick('Show field part', ps.scene, [['All', 'Everything'], ...scenes.map(s => [s, s])], v => { ps.scene = v; userView = false; })),
      H('What this pose is for'), pick('Goal', ps.goal, [['', 'Nothing to check'], ['reach', 'Reach a target'], ['shoot', 'Shoot at a target']], v => { ps.goal = v; if (v === 'shoot') ps.reach = (D.parts.find(p => p.type === 'shooter') || { id: '' }).id; else if (v === 'reach' && !part(ps.reach)) ps.reach = (ends[0] || [''])[0]; }), ps.goal ? pick(ps.goal === 'shoot' ? 'Shooter' : 'Part that must get there', ps.reach, [['', 'Pick a part'], ...ends.filter(([i]) => ps.goal !== 'shoot' || part(i).type === 'shooter')], v => { ps.reach = v; }) : null, ps.goal ? pick('Target', ps.target, targets(ps), v => setTarget(ps, v)) : null,
      Bs(B('Move earlier', () => { const i = D.poses.indexOf(ps); if (i > 0) { D.poses.splice(i, 1); D.poses.splice(i - 1, 0, ps); commit(); refresh(); } }), B('Delete pose', () => { if (D.poses.length < 2) { toast('Keep at least one pose.'); return; } D.poses = D.poses.filter(p => p !== ps); D.cur = D.poses[0].id; commit(); refresh(); toast('Pose removed. Undo brings it back.'); }))]; },
  shot: () => { const ps = pose(), sh = D.parts.filter(p => p.type === 'shooter'), goal = mine(ps.target);
    if (!sh.length) return [el('h2', { text: 'Shot' }), P('This robot has no shooter yet.'), Bs(B('Add a shooter', () => { sel = null; addPart('shooter'); }, 'go'))];
    if (ps.goal !== 'shoot') return [el('h2', { text: 'Shot' }), P(`The ${ps.name} pose is not set to shoot.`), Bs(B('Shoot from this pose', () => { ps.goal = 'shoot'; ps.reach = sh[0].id; if (!goal) { const t = KM.visible(D, ps).find(s => s.kind === 'target'); if (t) ps.target = t.id; } commit(); refresh(); fit(); }, 'go'), ...D.poses.filter(p => p.goal === 'shoot').map(p => B(`Go to ${p.name}`, () => goPose(p.id))))];
    const p = part(ps.reach) || sh[0], out = [el('h2', { text: 'Shot' })];
    if (goal) { const s = KM.shoot(D, ps, p.id, goal), r = s.result, z = CHK.zone, gap = KM.bumperGap(D, ps, goal).gap; const verdict = el('p', { className: 'big', text: r.hit ? 'It goes in' : 'It misses' }); verdict.style.color = `var(--${r.hit ? 'ok' : 'bad'})`; out.push(verdict, P(r.hit ? `Comes in at ${f1(r.entry)}°, ${f1(r.time)} s in the air, ${f1(r.margin)} in to spare. Steeper is easier to get in.` : KM.missText(r, goal)));
      out.push(H('Safe zone for this exact angle and speed')); if (z && z.best) { const lo = Math.min(z.gaps[0], gap, 0), hi = Math.max(z.gaps[1], gap) + 20, pc = v => clamp((v - lo) / (hi - lo) * 100, 0, 100) + '%', bar = el('i'), now = el('s'), st = el('div', { className: 'strip' }, bar, now); bar.style.left = pc(z.gaps[0]); bar.style.right = `calc(100% - ${pc(z.gaps[1])})`; now.style.left = pc(gap); out.push(el('p', { className: 'big', text: `${f1(z.width)} in wide` }), P(`Scores with the front bumper ${KM.gapText(z.gaps)} from ${goal.label}. You are at ${f1(gap)} in.`), st, el('div', { className: 'ends' }, el('span', { text: 'near the target' }), el('span', { text: 'far away' })), z.all.length > 1 ? P('There is more than one zone. This is the widest.', 'small') : null, z.now ? null : Bs(B('Drive into the zone', () => { ps.x = SNAP((z.best[0] + z.best[1]) / 2); commit(); refresh(); fit(); }, 'go'))); } else out.push(P(z && z.wasBlocked ? 'It would score, but the robot would be inside something or off the field there.' : 'No spot on the carpet works with this angle and speed. Change one of them.'));
      const w = KM.windows(D, ps, p.id, goal); out.push(H('From where you are now'), P(w.angle ? `Angles that score: ${f1(w.angle[0])}° to ${f1(w.angle[1])}° (${f1(w.angle[1] - w.angle[0])}° window).` : 'No angle scores from here at this speed.'), P(w.speed ? `Speeds that score: ${f1(w.speed[0])} to ${f1(w.speed[1])} ft/s (${f1(w.speed[1] - w.speed[0])} ft/s window).` : 'No speed scores from here at this angle.')); }
    out.push(H('Aim'), ...jointSliders(ps, p), pick('Target', ps.target, targets(ps), v => setTarget(ps, v))); if (sh.length > 1) out.push(pick('Shooter', p.id, sh.map(q => [q.id, q.name]), v => { ps.reach = v; }));
    const pcs = (FIELDS[D.field.year] || packField || { pieces: [] }).pieces; out.push(H('Ball and air')); if (pcs.length > 1) out.push(pick('Game piece', D.piece.name, pcs.map(q => [q.name, q.name]), v => { D.piece = { ...pcs.find(q => q.name === v) }; }));
    out.push(G2(field('Ball diameter, in', D.piece.d, v => { D.piece.d = v; }, { min: .5 }), field('Ball weight, lb', D.piece.weight, v => { D.piece.weight = v; }, { min: .01 }), field('Drag coefficient', D.air.cd, v => { D.air.cd = v; }, { min: 0, max: 3 }), field('Air density, lb/ft³', D.air.rho, v => { D.air.rho = v; }, { min: 0, max: 1 })), P(D.piece.note, 'small'), P('How it works: gravity plus air drag, where drag = half × air density × drag coefficient × area × speed². A drag coefficient of 0.5 is a normal guess for a ball. Set it to 0 to turn drag off. Spin, wind, bounces and robot motion are left out, and backspin makes real shots carry farther. Test a real ball and adjust.', 'small'), P('The whole ball must clear both edges to count.', 'small')); return out; },
  limit: () => { const L = D.limits, F = (n, k) => field(n, L[k], v => { L[k] = v; }, { blank: 1, min: 0, ph: 'none' }); return [el('h2', { text: 'Game limits' }), P(L.note || '', 'small'), G2(F('Frame perimeter, in', 'perimeter'), F('Start height, in', 'startH'), F('Max height, in', 'maxH'), F('Extension past frame, in', 'ext'), F('Weight, lb', 'weight'), el('span')), H('Bumper zone'), G2(F('Bottom, in', 'bumpLo'), F('Top, in', 'bumpHi')), tick('Only one side may stick out at a time', L.oneSide, v => { L.oneSide = v; }), P('Leave a box empty for no limit.', 'small'), H('Copy limits from a game'), Bs(...[2026, 2025].map(y => B(String(y), () => { D.limits = { ...FIELDS[y].limits }; commit(); refresh(); })), packField ? B(packField.name, () => { D.limits = { ...packField.limits }; commit(); refresh(); }) : null)]; },
  field: () => { const s = mine(selF), out = [el('h2', { text: 'Field' }), P(D.field.name + (D.field.length ? `, ${f1(D.field.length)} in long` : ''), 'small')], opt = [2026, 2025, 'blank'].map(k => [FIELDS[k].name, FIELDS[k]]); if (packField) opt.push([packField.name, packField]);
    if (s) { out.push(H(s.label || 'Your shape')); if (!s.own) out.push(P(s.note), P('Source: ' + s.rules.join(', ') + (s.approx ? '. Approximate.' : '.'), 'small'), Bs(B('Copy it so I can edit', () => { const c = { ...s, id: KM.uid('f'), label: s.label + ' (mine)', own: true, rules: [] }; D.field.shapes.push(c); selF = c.id; commit(); refresh(); })));
      else { const F = (n, k, o) => field(n, s[k], v => { s[k] = v; }, o); out.push(field('Label', s.label, v => { s.label = v; }, { text: 1 }), G2(...(s.kind === 'circle' ? [F('Center, from wall', 'x'), F('Center height', 'y'), F('Radius', 'r', { min: .1 })] : s.x1 !== undefined ? [F('Start, from wall', 'x1'), F('Start height', 'y1'), F('End, from wall', 'x2'), F('End height', 'y2')] : [F('Left edge, from wall', 'x'), F('Bottom height', 'y'), F('Width', 'w', { min: .1 }), F('Height', 'h', { min: .1 })])), s.kind === 'target' ? pick('How a ball goes in', KM.opening(s), [['top', 'Drops in from above'], ['side', 'Flies in from the side']], v => { s.open = v; }) : tick('The robot can crash into it', s.solid !== false, v => { s.solid = v; }), Bs(B('Delete shape', () => removeShape(s.id)))); } }
    out.push(H('Add your own shape'), Bs(...[['rect', 'Block'], ['circle', 'Circle'], ['line', 'Line'], ['target', 'Target zone']].map(([k, n]) => B(n, () => { const x = Math.round(num(pose().x) + (pose().face < 0 ? -44 : 36)), c = { id: KM.uid('f'), kind: k, label: n, rules: [], approx: false, note: '', group: '', own: true, ...(k === 'circle' ? { x, y: 10, r: 5 } : k === 'line' ? { x1: x, y1: 0, x2: x, y2: 30 } : k === 'target' ? { x, y: 30, w: 8, h: 8 } : { x, y: 0, w: 12, h: 24 }) }; D.field.shapes.push(c); sel = null; selF = c.id; commit(); refresh(); }))));
    out.push(H('Change the field'), P('Your robot stays. The field shapes and limits are swapped.', 'small'), Bs(B('Load field from Kickoff Hub', hubFields, 'go', { id: 'hubload' }), ...opt.map(([n, f]) => B(n, () => useField(f)))), el('label', {}, 'Load a game pack file (.json)', el('input', { type: 'file', accept: '.json,application/json', id: 'packf', onchange: e => readFile(e.target.files[0]) })), H('Shapes'), el('div', { className: 'list' }, ...D.field.shapes.map(q => B(q.label + (q.approx ? ' (approximate)' : ''), () => { sel = null; selF = q.id; const ps = pose(); if (q.group && ps.scene !== 'All') ps.scene = q.group; tip(q); refresh(); }))));
    if (D.field.year === 2025 || D.field.year === 2026) out.push(P('Sizes come from the printed game manual. The official field drawings are the final word.', 'small')); return out; },
  cmp: () => { const O = other && lib[other], out = [el('h2', { text: 'Compare' }), P('Put a second design next to this one at the same scale.')]; const list = all().filter(d => d.id !== D.id); out.push(Bs(B('Duplicate this one and compare', () => { const c = copyOf(D); lib[c.id] = c; other = D.id; const keep = other; load(c); other = keep; toast('You are editing the copy. The original is beside it.'); refresh(); setTimeout(fit, 60); }, 'go')), list.length ? pick('Compare with', other || '', [['', 'Nothing'], ...list.map(d => [d.id, d.name])], v => { other = v || null; setTimeout(fit, 60); }) : P('There is no other design yet.', 'small'));
    if (O) { const a = KM.metrics(D), b = KM.metrics(O), probs = d => [...KM.designChecks(d), ...d.poses.flatMap(p => KM.poseChecks(d, p)), ...KM.sweepChecks(d)].filter(c => c.level === 'bad').length, zone = d => { const p = d.poses.find(q => q.goal === 'shoot'), t = p && d.field.shapes.find(s => s.id === p.target && s.kind === 'target'), z = t && KM.safeZone(d, p, p.reach, t); return z ? (z.best ? f1(z.width) + ' in' : 'none') : 'no shot'; }; const tr = (n, x, y) => el('tr', {}, el('th', { text: n }), el('td', { text: x }), el('td', { text: y })); out.push(el('table', {}, el('tbody', {}, tr('', D.name, O.name), tr('Problems', probs(D), probs(O)), tr('Weight', f1(a.w) + ' lb', f1(b.w) + ' lb'), tr('Tallest pose', f1(a.top) + ' in', f1(b.top) + ' in'), tr('Farthest out', f1(a.ext) + ' in', f1(b.ext) + ' in'), tr('Highest balance point', f1(a.cgHigh) + ' in', f1(b.cgHigh) + ' in'), tr('Tips at (worst pose)', f1(a.tip) + ' ft/s²', f1(b.tip) + ' ft/s²'), tr('Shot safe zone', zone(D), zone(O)))), Bs(B('Switch sides', () => { const x = D.id, y = other; other = null; load(lib[y]); other = x; refresh(); }))); } return out; },
};
function useField(f) { const own = D.field.shapes.filter(s => s.own); D.field = { name: f.name, year: f.year, length: f.length, width: f.width, shapes: [...JSON.parse(JSON.stringify(f.shapes)), ...own] }; D.limits = { ...f.limits }; if (f.pieces[0]) D.piece = { ...f.pieces[0] }; for (const p of D.poses) { if (!mine(p.target)) p.target = ''; p.scene = f.scene; } D = KM.clean(D); lib[D.id] = D; selF = null; tip(null); commit(); refresh(); fit(); toast(f.name + ' loaded.'); }
const copyOf = d => { const c = KM.clean(JSON.parse(JSON.stringify(d))); c.id = KM.uid('d'); c.name = (d.name.slice(0, 52) + ' copy'); c.updated = Date.now(); return c; };

// ---------- game packs from the Kickoff Hub ----------
const getJSON = async path => { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(path + ' returned ' + r.status); return r.json(); };
async function hubFields() {
  const g = $('dlg');
  let list;
  try { list = (await getJSON('packs/index.json')).filter(i => !i.pending); } catch { toast('The game list did not load. Check your connection.'); return; }
  g.replaceChildren(el('h2', { text: 'Load field from Kickoff Hub' }), P('Your robot stays. The field shapes and limits are swapped. Check the sizes against the manual.'),
    el('div', { className: 'list' }, ...list.map(i => B(`${i.year} ${i.game}`, async () => {
      try { const pack = await getJSON(`packs/${encodeURIComponent(i.key || i.year)}.json`), f = KM.fromPack(pack); f.name += ' (from Hub)'; packField = f; store.set('pack', f); g.close(); useField(f); if (!f.shapes.length) toast(`${f.name} has no field shapes yet. The limits were loaded.`, 5000); }
      catch { toast('That game did not load.'); }
    }, '', { id: 'hub-' + i.year }))), Bs(B('Close', () => g.close(), 'go')));
  if (!g.open) g.showModal();
}

// ---------- files ----------
async function readFile(f) { if (!f) return; if (f.size > 8e6) { toast('That file is too big.'); return; } try { takeJson(JSON.parse(await f.text())); } catch (e) { toast(e instanceof SyntaxError ? 'That is not a JSON file.' : e.message); } }
function takeJson(o) { if (o && Array.isArray(o.parts)) { const d = KM.clean(o); if (lib[d.id]) { d.id = KM.uid('d'); if (all().some(q => q.name === d.name)) d.name = d.name.slice(0, 48) + ' (imported)'; } d.updated = Date.now(); load(d); touch(); $('dlg').open && $('dlg').close(); toast(`Opened ${d.name}.`); } else { packField = KM.fromPack(o); store.set('pack', packField); useField(packField); if ($('dlg').open) $('dlg').close(); } }
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'robot';
function saveFile(filename, blob) {
  const a = el('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
}
function png() {
  const W = 1600, Ht = 1000, c = el('canvas'); c.width = W; c.height = Ht; const g = c.getContext('2d'), r = cv.getBoundingClientRect(), s = 1.25; g.scale(s, s); const w = W / s, h = Ht / s, bar = 96, ps = pose(), v = mode === 'top' ? tview : view, k = Math.min(w / r.width, (h - bar) / r.height);
  g.save(); g.beginPath(); g.rect(0, 0, w, h - bar); g.clip(); (mode === 'top' ? drawTop : drawSide)(g, w, h - bar, { ...v, s: v.s * k }, D, ps, { quiet: 1, zone: CHK.zone && CHK.zone.best }); g.restore();
  g.fillStyle = tint.paper; g.fillRect(0, h - bar, w, bar); g.fillStyle = tint.pear; g.fillRect(0, h - bar, w, 4); g.fillStyle = tint.ink; g.textBaseline = 'top'; g.font = '600 24px system-ui,sans-serif'; g.fillText(`${D.name}: ${ps.name}`, 18, h - bar + 14, w - 36); const bad = [...CHK.design, ...CHK.poses.find(q => q.p === ps).list].filter(q => q.level === 'bad').map(q => q.text); g.font = FONT(15); g.fillStyle = bad.length ? tint.bad : tint.ok; g.fillText(bad.length ? bad.slice(0, 2).join('  ') : 'This pose passes every check.', 18, h - bar + 46, w - 36); g.fillStyle = tint.soft; g.fillText(`${D.field.name}. Sketch only, sizes in inches.`, 18, h - bar + 68);
  c.toBlob(b => b && saveFile(`${slug(D.name)}-${slug(ps.name)}.png`, b), 'image/png');
}
function designs(view) {
  const g = $('dlg'), close = () => g.close(), go = d => { load(d); touch(); close(); tab = 'part'; panel(); };
  const ex = [['Fixed shot robot', '2026, shoots from the floor', EXAMPLES.shot], ['Elevator and arm robot', '2025, reaches high', EXAMPLES.lift]];
  const starts = [H('Start a new robot'), el('div', { className: 'list' }, B('Empty robot on the 2026 field', () => go(EXAMPLES.blank(2026))), B('Empty robot on the 2025 field', () => go(EXAMPLES.blank(2025))), B('Empty robot, empty field', () => go(EXAMPLES.blank('blank'))), packField ? B(`Empty robot on ${packField.name}`, () => { load(EXAMPLES.blank('blank')); useField(packField); close(); }) : null, ...ex.map(([n, t, f]) => B(`Example: ${n} (${t})`, () => go(f()))))];
  const ta = el('textarea', { id: 'paste', rows: 3, placeholder: 'Paste design text here' });
  const nm = el('input', { type: 'text', value: D.name, id: 'rename', maxLength: 60 }); nm.addEventListener('change', () => { D.name = nm.value.trim().slice(0, 60) || 'Untitled robot'; commit(); refresh(); });
  g.replaceChildren(el('h2', { text: view === 'new' ? 'Start my own robot' : 'Your designs' }), ...(view === 'new' ? starts : [
    el('label', {}, 'Name of this design', nm), Bs(B('Duplicate', () => { const c = copyOf(D); go(c); }), B('Delete', () => { const old = D; delete lib[D.id]; const n = all()[0] || EXAMPLES.shot(); load(n); saveLocal(); designs(); toast(`${old.name} deleted.`); })),
    H('Open'), el('div', { className: 'list' }, ...all().map(d => { const b = B(`${d.name} (${d.field.name})`, () => { load(d); close(); }); b.setAttribute('aria-pressed', String(d.id === D.id)); return b; })), ...starts,
    H('Share or back up'), Bs(B('Save as file', () => saveFile(slug(D.name) + '.json', new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' })), '', { id: 'export' }), B('Save picture', png, '', { id: 'png' }), B('Copy as text', async () => { try { await navigator.clipboard.writeText(JSON.stringify(D)); toast('Copied. Paste it to a teammate.'); } catch { ta.value = JSON.stringify(D); ta.select(); toast('Copy the text in the box.'); } })),
    el('label', {}, 'Open a design or game pack file', el('input', { type: 'file', accept: '.json,application/json', id: 'import', onchange: e => readFile(e.target.files[0]) })), el('label', {}, 'Or paste it', ta), Bs(B('Open pasted text', () => { try { takeJson(JSON.parse(ta.value)); } catch (e) { toast(e instanceof SyntaxError ? 'That text is not a design.' : e.message); } })), P('Designs are kept only in this browser on this device. Save a file for anything you cannot lose.', 'small')]), Bs(B('Close', close, 'go')));
  if (!g.open) g.showModal();
}

// ---------- start ----------
$('dname').onclick = () => designs(); $('helpb').onclick = () => { tab = 'start'; panel(); }; $('pill').onclick = () => { tab = 'check'; panel(); }; $('zfit').onclick = fit; $('zin').onclick = () => zoom(1.3); $('zout').onclick = () => zoom(1 / 1.3); $('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });
const sizer = new ResizeObserver(() => { if (userView) draw(); else fit(); }); sizer.observe(cv);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { colors(); draw(); });
function boot() {
  colors(); const saved = store.get('designs') || {}; for (const [id, d] of Object.entries(saved)) { try { if (!d.deleted) lib[id] = KM.clean(d); } catch { /* skip a broken one */ } }
  try { const p = store.get('pack'); if (p && Array.isArray(p.shapes) && p.limits) packField = { ...p, shapes: p.shapes.map((s, i) => KM.cleanShape(s, i)).filter(Boolean) }; } catch { /* no pack */ }
  const last = store.get('last'); let first = lib[last] || all()[0];
  if (!first) { first = EXAMPLES.shot(); first.sample = true; first.updated = 1; } else tab = 'check';
  load(first);
  if (location.hash === '#hub') fromHub(first);
}

// ---------- a design built from the Hub's numbers ----------
// Always a new design. The hand-off is removed at once, so a reload cannot build it twice.
async function fromHub(first) {
  let raw = null;
  try { raw = localStorage.getItem(HANDOFF.KEY); localStorage.removeItem(HANDOFF.KEY); } catch { /* no storage */ }
  history.replaceState(null, '', location.pathname + location.search);
  if (!raw) { toast('There were no new numbers from the Hub, so here are your designs as you left them.', 5000); return; }
  try {
    const h = HANDOFF.check(JSON.parse(raw));
    let pack = null;
    if (HANDOFF.needsPack(h)) {
      try { pack = await getJSON(`packs/${encodeURIComponent(h.packKey)}.json`); }
      catch { throw new Error('The game file did not load. Check your connection and try again from the Hub.'); }
    }
    const { design, notes } = HANDOFF.build(h, pack);
    // The example shown to a first time visitor is not theirs, so it is not kept.
    if (first.sample) delete lib[first.id];
    load(design); touch(); keep(); tab = 'check'; panel();
    toast(['Built from your Hub numbers. Your other designs are still under Design.', ...notes].join(' '), 5000 + 3000 * notes.length);
  } catch (e) {
    toast(e instanceof SyntaxError ? 'The numbers from the Hub could not be read.' : e.message, 6000);
  }
}
boot();
window.krayon = { get design() { return D; }, get checks() { return CHK; }, get cam() { return cam; }, handles, get sel() { return sel; } };
}

