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
if (typeof module !== 'undefined') module.exports = KM;
