"use strict";
// Math for the Hub's "Shots and reach" tab. Pure functions, no page access. Inches, pounds, degrees,
// seconds; speeds in ft/s. Flight, drag and the scoring test come from the Sketcher model (KM).
const MM = (() => {
const K = typeof KM !== 'undefined' ? KM : require('../sketcher-src/model.js');
const D2R = Math.PI / 180;

// ---------- pack helpers ----------
// "11 7/8 in long, 4 1/2 in outside diameter" -> inches. Outside diameter wins, then diameter, then the first size.
function sizeIn(s) {
  const n = '(\\d+(?:\\.\\d+)?)(?:[ -](\\d+)/(\\d+))?\\s*in\\b';
  const m = new RegExp(n + ' outside diameter', 'i').exec(s) || new RegExp(n + ' diameter', 'i').exec(s) || new RegExp(n, 'i').exec(s);
  return m ? Number(m[1]) + (m[2] ? m[2] / m[3] : 0) : null;
}
// A piece with a stated thickness (a disc or ring) is taken to fly flat: `d` is the thickness, used for up
// and down room and drag, and `wide` is its outside diameter, used for left and right room.
function pieces(pack) {
  return (pack.gamePieces || []).map(g => {
    const dim = String((g && g.dimensions) || ''), d = sizeIn(dim), w = parseFloat(g && g.weightLb), m = /(\d+(?:\.\d+)?)\s*in thick/i.exec(dim);
    if (!d) return null;
    const p = { name: String(g.name), d, wide: d, weight: w > 0 ? w : 0.5, guess: !(w > 0), long: /\b(long|tall)\b/i.test(dim) };
    return m ? { ...p, name: `${p.name}, flat, ${m[1]} in thick`, d: Number(m[1]), flat: true } : p;
  }).filter(Boolean);
}
const REACH_USE = ['place', 'climb', 'load'];
// Targets a piece could be thrown at: tagged 'launch' first, then untagged. Pack order is kept, because a
// pack lists its main target first.
function launchTargets(shapes) {
  const t = shapes.filter(s => s.kind === 'target' && !REACH_USE.includes(s.use));
  return t.sort((a, b) => (b.use === 'launch') - (a.use === 'launch'));
}
// A target the student types in. kind: 'high' (drops in the top), 'wall' or 'slot' (flies in the side),
// 'hood' (a slanted opening the piece comes up into) or 'pass' (lands in a zone on the floor). It sits far
// from x = 0 with no other shapes around it.
function customTarget(kind, v, dir = 1) {
  const base = { kind: 'target', x: 400 };
  if (kind === 'pass') return { ...base, open: 'pass', label: 'the zone', y: 0, w: v.length, h: 0.1 };
  // The high edge of a hood sticks out toward the robot.
  if (kind === 'hood') { const lip = 400 - dir * v.out, high = Math.max(v.high, v.low + 0.5);
    return { ...base, open: 'side', label: 'your opening', x: Math.min(400, lip), y: v.low, w: Math.max(v.out, 0.1), h: high - v.low, acrossIn: v.across, rim: { x1: 400, y1: v.low, x2: lip, y2: high } }; }
  if (kind === 'high') return { ...base, open: 'top', label: 'your goal', y: v.rim - 1, w: v.length, h: 1, acrossIn: v.across };
  return { ...base, open: 'side', label: kind === 'slot' ? 'your slot' : 'your goal', y: v.bottom, w: 1, h: v.height, acrossIn: v.across };
}
// The first time step at which a path crosses the (endless) line through a rim, and how far through it.
function rimCross(p, shift, m) {
  const side = s => (s.x + shift - m.x1) * (m.y2 - m.y1) - (s.y - m.y1) * (m.x2 - m.x1);
  let was = side(p[0]);
  for (let i = 1; i < p.length; i++) {
    const now = side(p[i]);
    if ((was < 0 && now >= 0) || (was > 0 && now <= 0)) return { i, u: was / (was - now) };
    was = now;
  }
  return null;
}
const segDist = (c, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, u = L ? K.clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / L, 0, 1) : 0; return Math.hypot(c.x - a.x - u * dx, c.y - a.y - u * dy); };
const turn = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
// Does a ball of radius r moving from a to b touch the shape? Also true when a long step jumps over a thin one.
function touches(a, b, r, s) {
  if (s.kind === 'circle') return segDist(s, a, b) < s.r + r - 0.05;
  const q = K.shapePoly(s);
  if (q.length > 2 && b.x >= s.x && b.x <= s.x + s.w && b.y >= s.y && b.y <= s.y + s.h) return true;
  return q.some((c, i) => {
    const d = q[(i + 1) % q.length];
    return (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) || segDist(c, a, b) < r - 0.05 || segDist(b, c, d) < r - 0.05;
  });
}
// A slanted opening, t.rim = its two edges in side view. The piece scores if it crosses the line through them
// between the two edges, from the robot's side, with room for its radius measured square to its own
// velocity: (distance along the rim to each edge) times sin(angle between velocity and rim), minus r.
// Solids block first. `dir` is the way the robot shoots.
function rimJudge(p, shift, t, r, solids, dir) {
  const m = t.rim, len = Math.hypot(m.x2 - m.x1, m.y2 - m.y1), ux = (m.x2 - m.x1) / len, uy = (m.y2 - m.y1) / len;
  const c = rimCross(p, shift, m), last = c ? c.i : p.length - 1;
  let at = null;
  if (c) { const a = p[c.i - 1], b = p[c.i], mix = k => a[k] + (b[k] - a[k]) * c.u; at = { x: shift + mix('x'), y: mix('y'), vx: mix('vx'), vy: mix('vy'), t: mix('t') }; }
  for (let i = 1; i <= last; i++) {
    const a = { x: p[i - 1].x + shift, y: p[i - 1].y }, b = c && i === last ? at : { x: p[i].x + shift, y: p[i].y };
    for (const s of solids) if (touches(a, b, r, s)) return { hit: false, why: 'blocked', by: s.label || 'a field shape', at: b, end: i };
  }
  if (!at) return { hit: false, why: 'never', at: { x: p[last].x + shift, y: p[last].y }, end: last };
  const speed = Math.hypot(at.vx, at.vy) || 1, sin = Math.abs(at.vx * uy - at.vy * ux) / speed;
  // The way into the goal is square to the rim and points away from the robot, or up.
  const flip = -uy * dir + ux < 0 ? -1 : 1, inward = flip * (-uy * at.vx + ux * at.vy) > 0;
  const along = (at.x - m.x1) * ux + (at.y - m.y1) * uy, edge = along <= len / 2 ? 0 : 1, near = Math.min(along, len - along);
  const res = { at, end: last, entry: Math.asin(Math.min(1, sin)) / D2R, time: at.t, edge };
  if (!inward) return { hit: false, why: 'behind', ...res };
  const margin = near * sin - r;
  if (near >= 0 && margin >= 0) return { hit: true, margin, ...res };
  if (near * sin > -r) return { hit: false, why: 'edge', ...res };
  return { hit: false, why: 'outside', off: -near, ...res };
}
// What to call an edge of a rim: the pack's name for it, else its height.
const edgeName = (t, i) => (t.rimLabels && t.rimLabels[i] ? `the ${String(t.rimLabels[i]).replace(/^the /i, '')}` : `the edge at ${Math.round(t.rim['y' + (i + 1)] * 10) / 10} in`);
// A pass scores when the piece first touches the floor inside the zone, never goes above `ceil`, and is
// over `wall` when it is `at` inches from the release point. The last three are optional (null).
function passJudge(p, shift, t, r, o = {}) {
  const dir = p[p.length - 1].vx >= 0 ? 1 : -1, near = dir > 0 ? t.x : t.x + t.w, want = dir * (near - shift);
  let end = p.length - 1, land = null;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    if (b.vy < 0 && a.y >= r && b.y < r) { const u = (a.y - r) / (a.y - b.y); land = a.x + (b.x - a.x) * u; end = i; break; }
  }
  const at = { x: shift + (land === null ? p[end].x : land), y: r }, q = p[end];
  const top = Math.max(...p.slice(0, end + 1).map(s => s.y)) + r;
  if (o.ceil > 0 && top > o.ceil + 1e-6) return { hit: false, why: 'ceiling', off: top - o.ceil, at, end };
  if (o.wall > 0 && o.at > 0 && land !== null && dir * land >= o.at) {
    const h = heightAt(p, o.at, dir);
    if (h !== null && h - r < o.wall - 1e-6) return { hit: false, why: 'wall', off: o.wall - (h - r), at: { x: shift + dir * o.at, y: h }, end: p.findIndex(s => dir * s.x >= o.at) };
  }
  if (land === null) return { hit: false, why: 'long', off: 0, at, end };
  const x = dir * land, res = { at, end, entry: Math.atan2(Math.abs(q.vy), Math.abs(q.vx)) / D2R, time: q.t };
  if (x < want) return { hit: false, why: 'short', off: want - x, ...res };
  if (x > want + t.w) return { hit: false, why: 'long', off: x - want - t.w, ...res };
  return { hit: true, margin: Math.min(x - want, want + t.w - x), ...res };
}
// The height a robot has to get to: top of a placing target, middle of a loading opening, centre of a bar.
const heightOf = s => s.kind === 'circle' ? s.y : s.kind === 'line' ? Math.max(s.y1, s.y2) : s.use === 'load' ? s.y + s.h / 2 : s.y + s.h;
// Tagged placing, climbing and loading shapes. A pack without tags gives every target, bar and shelf line.
function reachTargets(shapes) {
  let list = shapes.filter(s => REACH_USE.includes(s.use));
  if (!list.length) list = shapes.filter(s => s.use !== 'launch' && (s.kind === 'target' || s.kind === 'circle' || (s.kind === 'line' && !/wall|starting line|ramp|tape|zone/i.test(s.label) && heightOf(s) >= 6)));
  return list.sort((a, b) => heightOf(a) - heightOf(b));
}
// Where a shape sits along the field.
const centreX = s => s.kind === 'circle' ? s.x : s.kind === 'line' ? (s.x1 + s.x2) / 2 : s.x + s.w / 2;
// Which side of a placing target the robot stands on: 1 = left of it, facing right. The front bumper's
// outside face is `stand` short of the target. A side is ruled out when the robot would be inside one of the
// target group's solid shapes or past an end of the field. If that does not decide it, the left.
function robotSide(solids, cx, stand, length, bumper, fieldLength) {
  const blocked = dir => {
    const face = cx - dir * stand, back = face - dir * (length + 2 * bumper), x0 = Math.min(face, back), x1 = Math.max(face, back);
    if (fieldLength && (x0 < -0.5 || x1 > fieldLength + 0.5)) return true;
    const body = [{ x: x0, y: 1.75 }, { x: x1, y: 1.75 }, { x: x1, y: 5.75 }, { x: x0, y: 5.75 }];
    return solids.some(s => K.overlap(body, K.shapePoly(s)) > 0.1);
  };
  return blocked(1) && !blocked(-1) ? -1 : 1;
}
// Solid shapes a thrown piece can hit. The side view has no width, so only shapes in the same group as the
// target (the same field element) count. The others are returned so the page can name them. A shape of the
// same group drawn inside the opening is really beside or behind it, so it is left out too.
function solidsFor(shapes, t) {
  const inOpening = s => {
    const q = K.shapePoly(s), xs = q.map(p => p.x), ys = q.map(p => p.y);
    return Math.min(t.x + t.w, Math.max(...xs)) - Math.max(t.x, Math.min(...xs)) > 0.5 && Math.min(t.y + t.h, Math.max(...ys)) - Math.max(t.y, Math.min(...ys)) > 0.5;
  };
  const all = shapes.filter(s => s !== t && K.isSolid(s)), same = all.filter(s => (s.group || '') === (t.group || ''));
  return { solids: same.filter(s => !inOpening(s)), skipped: same.filter(inOpening), others: all.filter(s => !same.includes(s)) };
}
// The robot stands between the alliance wall (x = 0) and the target when there is 60 in of floor there.
const defaultDir = t => (t.x >= 60 ? 1 : -1);
// Everything the shot math needs for one target and piece.
function shotCfg(shapes, t, piece, y0, dir, drag) {
  return { t, r: piece.d / 2, aimR: (piece.wide || piece.d) / 2, drag: drag ? K.dragK(piece.d, piece.weight, 0.5) : 0, y0, dir, solids: solidsFor(shapes, t).solids };
}

// ---------- shots ----------
// cfg = { t: target, r: piece radius, drag: k, y0: release height, dir: 1 or -1, solids }
const isSide = t => K.opening(t) === 'side';
const isPass = t => t.open === 'pass';
// The middle of the opening as far as distance along the floor goes: how far past its near edge.
const halfDepth = (t, dir) => { if (!t.rim) return isSide(t) ? 0 : t.w / 2; const mid = (t.rim.x1 + t.rim.x2) / 2; return dir > 0 ? mid - t.x : t.x + t.w - mid; };
// The scoring test for any kind of target.
const judgeShot = (cfg, p, shift, solids) => isPass(cfg.t) ? passJudge(p, shift, cfg.t, cfg.r, cfg.pass)
  : cfg.t.rim ? rimJudge(p, shift, cfg.t, cfg.r, solids || nearby(cfg, shift), cfg.dir) : K.judge(p, shift, cfg.t, cfg.r, solids || nearby(cfg, shift));
// Field x of the release point, `dist` inches (along the floor) before the near edge of the opening.
const shiftFor = (cfg, dist) => cfg.dir > 0 ? cfg.t.x - dist : cfg.t.x + cfg.t.w + dist;
// Only the shapes between the release point and the target (and a bit past it) matter. Keeps phones quick.
function nearby(cfg, shift) {
  const lo = Math.min(shift, cfg.t.x) - cfg.r - 60, hi = Math.max(shift, cfg.t.x + cfg.t.w) + cfg.r + 60;
  return cfg.solids.filter(s => { const x = K.shapePoly(s).map(p => p.x); return Math.max(...x) >= lo && Math.min(...x) <= hi; });
}
const path = (cfg, angle, speed, dt = 0.01) => K.flight({ y0: cfg.y0, angle, speed, k: cfg.drag, dir: cfg.dir, dt, floor: Math.min(cfg.r, cfg.y0) });
function shoot(cfg, angle, speed, dist, dt) {
  const p = path(cfg, angle, speed, dt), shift = shiftFor(cfg, dist);
  return { path: p, shift, result: judgeShot(cfg, p, shift) };
}
const hits = (cfg, angle, speed, dist, dt) => shoot(cfg, angle, speed, dist, dt).result.hit;
// Furthest value from x0 (going `sign`) that still works, walking in `step`s and then halving.
function edge(ok, x0, sign, step, bound) {
  let a = x0, b;
  for (;;) {
    b = a + sign * step;
    const last = sign > 0 ? b >= bound : b <= bound;
    if (last) b = bound;
    if (!ok(b)) break;
    if (last) return bound;
    a = b;
  }
  for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; }
  return a;
}
const span = (ok, x0, step, lo, hi) => [edge(ok, x0, -1, step, lo), edge(ok, x0, 1, step, hi)];
// With everything else held still: the range of angle, speed and distance that still scores. null on a miss.
function windows(cfg, angle, speed, dist) {
  if (!hits(cfg, angle, speed, dist)) return null;
  return {
    angle: span(a => hits(cfg, a, speed, dist), angle, 0.5, 0, 89.9),
    speed: span(v => hits(cfg, angle, v, dist), speed, 0.2, 1, 120),
    dist: span(d => hits(cfg, angle, speed, d), dist, 2, 0, 900),
  };
}
// Left and right aim, degrees each way. D is along the floor to the middle of the opening. null: no width
// given; 0: the piece is wider than the opening.
function aim(t, r, dist, dir = 1) {
  if (isPass(t) || !(t.acrossIn > 0)) return null;
  const D = dist + halfDepth(t, dir), spare = t.acrossIn / 2 - r;
  return spare <= 0 ? 0 : Math.atan2(spare, D) / D2R;
}
// Relative x (toward the target) where the path falls back through height Y, or null.
function fallX(p, Y, dir) {
  for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; if (a.y >= Y && b.y < Y) return dir * (a.x + (b.x - a.x) * (a.y - Y) / (a.y - b.y)); }
  return null;
}
// Height of the path when it has gone `x` inches toward the target, or null.
function heightAt(p, x, dir) {
  for (let i = 1; i < p.length; i++) { const a = dir * p[i - 1].x, b = dir * p[i].x; if (a <= x && b >= x && b > a) return p[i - 1].y + (p[i].y - p[i - 1].y) * (x - a) / (b - a); }
  return null;
}
// Speed that sends the piece through a point `frac` of the way across the opening, by halving.
function speedFor(cfg, angle, dist, frac) {
  const t = cfg.t, side = isSide(t), Y = isPass(t) ? cfg.r : t.y + t.h, want = side ? t.y + t.h * frac : dist + t.w * frac;
  // A slanted opening: aim for the point `frac` of the way from one edge to the other.
  let x = dist, goal = want;
  if (t.rim) { const m = t.rim; x = cfg.dir * (m.x1 + (m.x2 - m.x1) * frac - shiftFor(cfg, dist)); goal = m.y1 + (m.y2 - m.y1) * frac; }
  let lo = 5, hi = 90;
  for (let i = 0; i < 13; i++) {
    const v = (lo + hi) / 2, p = path(cfg, angle, v, 0.02), got = side ? heightAt(p, x, cfg.dir) : fallX(p, Y, cfg.dir);
    if (got === null || got < goal) lo = v; else hi = v;
  }
  return (lo + hi) / 2;
}
// The shot from `dist` with the most room for error: the larger of the smaller of (speed room in percent)
// and (angle room in degrees), so 1 degree counts like 1 percent. Room means the worse of plus and minus.
const TOP_SPEED = 60; // ft/s: the fastest the best shot will suggest
function* search(cfg, dist) {
  let top = null;
  const tryAngle = angle => {
    for (const frac of [0.5, 0.3, 0.7]) {
      let v = speedFor(cfg, angle, dist, frac);
      const okV = s => hits(cfg, angle, s, dist, 0.02);
      if (v > TOP_SPEED || !okV(v)) continue;
      const sp = span(okV, v, 0.4, 5, TOP_SPEED); v = (sp[0] + sp[1]) / 2;
      const speedPct = (sp[1] - sp[0]) / 2 / v * 100;
      if (top && speedPct <= top.score) return;
      const okA = a => hits(cfg, a, v, dist, 0.02);
      if (!okA(angle)) return;
      const an = span(okA, angle, 1, 5, 89), angleDeg = Math.min(angle - an[0], an[1] - angle), score = Math.min(speedPct, angleDeg);
      // open: still scoring at the fastest speed tried, so the speed only has a lower limit (slow).
      if (!top || score > top.score) top = { angle, speed: v, speedPct, angleDeg, score, slow: sp[0], open: sp[1] >= TOP_SPEED - 0.1 };
      return;
    }
  };
  for (let a = 10; a <= 85; a += 3) { tryAngle(a); yield; }
  if (top) { const c = top.angle; for (let a = c - 2.5; a <= c + 2.5; a += 0.5) if (a !== c && a >= 10 && a <= 85) { tryAngle(a); yield; } }
  else for (let a = 11; a <= 85; a += 1) { tryAngle(a); yield; }
  if (!top) return null;
  top.entry = shoot(cfg, top.angle, top.speed, dist).result.entry;
  return top;
}
// search() pauses after each angle so a page can stay responsive; best() runs it straight through.
function best(cfg, dist) { const it = search(cfg, dist); for (;;) { const s = it.next(); if (s.done) return s.value; } }
// "Where it works" grid. Columns are distance 0..dmax, rows are angle or speed from y0 to y1.
// One flight per row, then only the columns that cross the opening get the full test.
function grid(cfg, o) {
  const { cols, rows } = o, cells = new Uint8Array(cols * rows), t = cfg.t, side = isSide(t), pass = isPass(t), cw = o.dmax / cols;
  for (let j = 0; j < rows; j++) {
    const y = o.y0 + (o.y1 - o.y0) * (j + 0.5) / rows, p = path(cfg, o.mode === 'speed' ? o.angle : y, o.mode === 'speed' ? y : o.speed, 0.02);
    const near = nearby(cfg, shiftFor(cfg, o.dmax / 2));
    const put = (i, d) => { if (judgeShot(cfg, p, shiftFor(cfg, d), near).hit) cells[j * cols + i] = 1; };
    if (t.rim) {
      // Only the distances where the path crosses near the opening get the full test.
      const m = t.rim, lo = Math.min(m.x1, m.x2), hi = Math.max(m.x1, m.x2), low = Math.min(m.y1, m.y2), high = Math.max(m.y1, m.y2);
      for (let i = 0; i < cols; i++) {
        const d = (i + 0.5) * cw, shift = shiftFor(cfg, d), c = rimCross(p, shift, m); if (!c) continue;
        const a = p[c.i - 1], b = p[c.i], x = shift + a.x + (b.x - a.x) * c.u, h = a.y + (b.y - a.y) * c.u;
        if (x >= lo - 1 && x <= hi + 1 && h >= low - 1 && h <= high + 1) put(i, d);
      }
    } else if (side) {
      for (let i = 0; i < cols; i++) { const d = (i + 0.5) * cw, h = heightAt(p, d, cfg.dir); if (h !== null && h > t.y && h < t.y + t.h) put(i, d); }
    } else {
      const x = fallX(p, pass ? cfg.r : t.y + t.h, cfg.dir); if (x === null) continue;
      const a = x - t.w + (pass ? 0 : cfg.r), b = x - (pass ? 0 : cfg.r);
      if (b < a) continue;
      for (let i = Math.max(0, Math.floor(a / cw)); i < cols && i * cw <= b; i++) put(i, K.clamp((i + 0.5) * cw, a + 0.01, b - 0.01));
    }
  }
  return cells;
}
// ---------- a shooter that does not repeat exactly ----------
// w = { speed: plus or minus percent, angle: plus or minus degrees }. The four corners of that box.
const corners = w => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, v]) => ({ da: a * w.angle, fv: 1 + v * w.speed / 100 }));
const wobblePaths = (cfg, angle, speed, w, dt) => corners(w).map(c => path(cfg, angle + c.da, speed * c.fv, dt));
const scores = (cfg, paths, dist, near) => paths.every(p => judgeShot(cfg, p, shiftFor(cfg, dist), near).hit);
// Does the shot score as aimed and at all four corners?
const steady = (cfg, angle, speed, dist, w, dt = 0.01) => scores(cfg, [path(cfg, angle, speed, dt), ...wobblePaths(cfg, angle, speed, w, dt)], dist);
// The stretches of distance, 0 to dmax, where it does. Paths do not depend on distance, so they are flown once.
function steadyRanges(cfg, angle, speed, w, dmax) {
  const paths = [path(cfg, angle, speed), ...wobblePaths(cfg, angle, speed, w)];
  return K.intervals(0, dmax, 2, d => scores(cfg, paths, d));
}
// The map with wobble: 0 misses, 1 scores only as aimed, 2 scores with the wobble too.
function wobbleGrid(cfg, o, w) {
  const cells = grid(cfg, o), { cols, rows } = o, cw = o.dmax / cols;
  for (let j = 0; j < rows; j++) {
    const row = cells.subarray(j * cols, (j + 1) * cols);
    if (!row.includes(1)) continue;
    const y = o.y0 + (o.y1 - o.y0) * (j + 0.5) / rows, paths = wobblePaths(cfg, o.mode === 'speed' ? o.angle : y, o.mode === 'speed' ? y : o.speed, w, 0.02);
    const near = nearby(cfg, shiftFor(cfg, o.dmax / 2));
    for (let i = 0; i < cols; i++) if (row[i] && scores(cfg, paths, (i + 0.5) * cw, near)) row[i] = 2;
  }
  return cells;
}
// Surface speed of a wheel, ft/s. Wheels on both sides give about this; one wheel and a hood about half.
const wheelSpeed = (dIn, rpm) => Math.PI * dIn * rpm / 60 / 12;

// ---------- elevators ----------
// Same rule as the Sketcher. Each of the n moving sections (stages that move, plus the carriage) slides
// (frame height - overlap), so travel = n * (H - overlap). Along the elevator, measured from its bottom,
// the carriage top is at travel + CARRIAGE and the tip is `tip` past that. An arm on the carriage starts
// there; its angle is measured from flat ground (not from a tilted elevator).
//   height of tip      = bottom + cos(tilt) * (travel + 4 + tip) + arm * sin(armAngle)
//   reach past bumper  = sin(tilt) * (travel + 4 + tip) + arm * cos(armAngle) - setBack
const travel = (H, n, overlap) => n * Math.max(0, H - overlap);
const along = (e, s) => s + K.CARRIAGE + e.tip;
const tipHeight = (e, s) => e.bottom + Math.cos(e.tilt * D2R) * along(e, s) + e.arm * Math.sin(e.armAngle * D2R);
const reachAt = (e, s) => Math.sin(e.tilt * D2R) * along(e, s) + e.arm * Math.cos(e.armAngle * D2R) - e.setBack;
// Carriage travel that puts the tip at height h (below 0 means the tip starts above it).
const travelFor = (e, h) => (h - e.bottom - e.arm * Math.sin(e.armAngle * D2R)) / Math.cos(e.tilt * D2R) - K.CARRIAGE - e.tip;

// ---------- what it takes to reach ----------
// o = { h: target height, stand: how far the target is past the outside of the bumper, start: starting
// height limit, bottom, overlap, tip, back: elevator distance behind the front bumper edge, length: robot
// frame length, bumper: bumper thickness }
const sectionsFor = (travelIn, H, overlap) => (travelIn <= 0 ? 1 : H > overlap ? Math.max(1, Math.ceil(travelIn / (H - overlap) - 1e-9)) : Infinity);
// Straight elevator, flat arm on the carriage.
function flatArm(o) {
  const travelIn = o.h - o.bottom - K.CARRIAGE - o.tip, H = o.start - o.bottom, n = sectionsFor(travelIn, H, o.overlap), arm = Math.max(0, o.stand + o.back);
  return { arm, travel: Math.max(0, travelIn), tooLow: travelIn < 0, frame: H, n: n <= 4 ? n : null, needs: n, folds: arm > o.back - o.bumper };
}
// Tilted elevator, no arm, mounted `back` behind the front bumper edge. It has to start below the height
// limit and inside the frame, which limits how long its frame can be.
function tiltAt(o, back) {
  const X = o.stand + back, Y = o.h - o.bottom, t = Math.atan2(X, Y), along = Math.hypot(X, Y), travelIn = along - K.CARRIAGE - o.tip, sin = Math.sin(t), room = back - o.bumper;
  const frame = Math.floor(Math.max(0, Math.min((o.start - o.bottom) / Math.cos(t), sin > 1e-9 ? room / sin : Infinity)) * 10 + 1e-6) / 10;
  return { back, X, Y, tilt: t / D2R, along, travel: Math.max(0, travelIn), frame, sections: sectionsFor(travelIn, frame, o.overlap) };
}
// The tilted mount with the fewest moving sections (then the least tilt), from the student's spot back to
// the back of the robot. `best` is null when none needs 4 or fewer; `fewest` says how many the best needs.
function tilted(o) {
  const end = o.length + o.bumper, spots = [];
  for (let b = o.back; b < end - 1e-9; b += 1) spots.push(b);
  spots.push(Math.max(o.back, end));
  let best = null;
  for (const s of spots.map(b => tiltAt(o, b))) if (s.X >= 0 && s.Y > 0 && s.tilt <= 75 && (!best || s.sections < best.sections || (s.sections === best.sections && s.tilt < best.tilt))) best = s;
  const fewest = best ? best.sections : Infinity;
  return { best: fewest <= 4 ? best : null, fewest };
}

// ---------- elevator motors ----------
// 12 V motor data from ReCalc (https://www.reca.lc), MIT license, copyright Justin Tervay.
// [name, stall torque N m, stall current A, free current A, free speed rpm]
const MOTORS = [
  ['Kraken X60', 7.157, 374.383, 2.83, 6065], ['Kraken X60 (FOC)', 9.362, 476.098, 3.496, 5784], ['Kraken X44', 4.113, 279.099, 3.156, 7757],
  ['NEO Vortex', 5.957, 391.091, 5.434, 6825], ['NEO', 4.201, 216.269, 1.782, 5906], ['Falcon 500', 4.69, 257, 1.5, 6380], ['Minion', 3.173, 211.607, 2.206, 7703],
].map(([name, stallTorque, stallCurrent, freeCurrent, freeRpm]) => ({ name, stallTorque, stallCurrent, freeCurrent, freeRpm }));
const IN = 0.0254, LB = 0.45359237, G = 9.80665;
// o = { motor, count, gear, spoolD in, weight lb, amps, eff 0..1, rig: carriage speed over rope speed, tilt }
// Per motor torque at shaft speed w: min(stallTorque (1 - w / freeSpeed), stallTorque / stallCurrent * limit).
function lift(o) {
  const m = o.motor, r = o.spoolD / 2 * IN, wf = m.freeRpm * 2 * Math.PI / 60, cap = Math.min(m.stallTorque, m.stallTorque / m.stallCurrent * o.amps);
  const perNm = o.count * o.gear * o.eff / (r * o.rig), mass = o.weight * LB, pull = G * Math.cos(o.tilt * D2R);
  const load = mass * pull / perNm, ok = load < cap;
  const force = v => perNm * Math.max(0, Math.min(m.stallTorque * (1 - v * o.gear / (r * o.rig) / wf), cap));
  return {
    force, ok,
    stallForceLb: perNm * cap / (LB * G),
    holdLb: perNm * cap / pull / LB,
    freeSpeed: wf / o.gear * r * o.rig / IN,
    topSpeed: ok ? wf * (1 - load / m.stallTorque) / o.gear * r * o.rig / IN : 0,
    // Seconds to move `inches` from rest at full power, with no slowing down at the end. 1 ms steps.
    time(inches) {
      if (inches <= 0) return 0;
      if (!ok) return null;
      let v = 0, x = 0, t = 0; const dt = 0.001, goal = inches * IN;
      while (t < 60) {
        v += (force(v) / mass - pull) * dt;
        const nx = x + v * dt; t += dt;
        if (nx >= goal) return t - dt * (nx - goal) / (nx - x);
        x = nx;
      }
      return null;
    },
  };
}

return { centreX, robotSide, sizeIn, pieces, launchTargets, reachTargets, heightOf, solidsFor, defaultDir, shotCfg, customTarget, passJudge, rimJudge, edgeName, halfDepth, isPass, flatArm, tiltAt, tilted, isSide, shiftFor, path, shoot, hits, windows, aim, search, best, grid, steady, steadyRanges, wobbleGrid, wheelSpeed, travel, tipHeight, reachAt, travelFor, MOTORS, lift };
})();
if (typeof module !== 'undefined') module.exports = MM;
