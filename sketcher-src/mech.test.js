// Hand checkable tests for site/mechmath.js. Run: node sketcher-src/mech.test.js
const assert = require('assert'), KM = require('./model.js'), MM = require('../site/mechmath.js');
let n = 0; const near = (a, b, e, m) => { n++; assert(Math.abs(a - b) <= e, `${m}: got ${a}, want ${b}`); }, ok = (v, m) => { n++; assert(v, m); };
const G = 32.174, D2R = Math.PI / 180;

// 1 no drag, 45 deg, 30 ft/s from the floor: range v^2 sin(2a) / g = 900 / 32.174 = 27.973 ft,
//   apex v^2 sin^2(a) / (2 g) = 450 / 64.348 = 6.993 ft
{ const p = MM.path({ y0: 0, dir: 1, drag: 0, r: 0 }, 45, 30, 0.001);
  near(p.at(-1).x / 12, 27.973, 0.05, 'range'); near(Math.max(...p.map(q => q.y)) / 12, 6.993, 0.001, 'apex'); }

// A no drag shot at a 40 in wide top opening, rim 72 in, released at 24 in, ball radius 3 in, 60 deg, 26 ft/s.
// vx = 13 ft/s, vy = 22.517 ft/s, rise to the rim 4 ft: t = (22.517 + sqrt(507 - 257.392)) / 32.174 = 1.19091 s
// so the ball falls through the rim height 13 * 1.19091 = 15.482 ft = 185.78 in from the release.
const T = { kind: 'target', x: 0, y: 71, w: 40, h: 1 }, cfg = { t: T, r: 3, drag: 0, y0: 24, dir: 1, solids: [] };
const cross = (v, a) => { const vx = v * Math.cos(a * D2R), vy = v * Math.sin(a * D2R); return 12 * vx * (vy + Math.sqrt(vy * vy - 2 * G * 4)) / G; };
near(cross(26, 60), 185.78, 0.02, 'crossing');
// 2 hit: 170 in from the near edge the ball is 15.78 in into the opening; room to the near edge is 15.78 - 3 = 12.78
{ const s = MM.shoot(cfg, 60, 26, 170); ok(s.result.hit, 'hit'); near(s.result.margin, 12.78, 0.05, 'margin'); }
// 3 miss: 190 in away the ball centre falls 190 - 185.78 = 4.22 in before the near edge
{ const r = MM.shoot(cfg, 60, 26, 190).result; ok(!r.hit && r.why === 'short', r.why); near(r.off, 4.22, 0.05, 'short by'); }
// 4 windows. Far edge: the centre crosses 40 - 3 = 37 in past the near edge, so dist = 185.78 - 37 = 148.78.
//   Near edge: the ball comes down at atan(15.80 / 13) = 50.55 deg, so the edge is 3 sin(50.55) from the path
//   when the centre crosses 3 in past it. The model calls it a hit down to 2.95 clear: 2.95 / sin = 3.82 in,
//   so dist = 185.78 - 3.82 = 181.96. Speed and angle windows end at the same two places.
const rimRoom = (v, a) => 2.95 / Math.sin(Math.atan(Math.sqrt((v * Math.sin(a * D2R)) ** 2 - 2 * G * 4) / (v * Math.cos(a * D2R))));
near(rimRoom(26, 60), 3.82, 0.01, 'rim room');
{ const w = MM.windows(cfg, 60, 26, 170);
  near(w.dist[0], 148.78, 0.1, 'closer'); near(w.dist[1], 181.96, 0.1, 'farther');
  near(cross(w.speed[0], 60) - rimRoom(w.speed[0], 60), 170, 0.15, 'slow edge'); near(cross(w.speed[1], 60), 207, 0.15, 'fast edge');
  // at 26 ft/s no angle carries past 190 in (45 deg gives 187.5), so both angle edges are the near edge:
  // a steep one that falls short and a flat one that comes down short too
  for (const a of w.angle) near(cross(26, a) - rimRoom(26, a), 170, 0.7, 'angle edge ' + a);
  ok(w.angle[0] < 45 && w.angle[1] > 60, 'both sides of 45');
  ok(MM.windows(cfg, 60, 26, 300) === null, 'no window on a miss'); }
// 5 left and right: 30 in wide, ball radius 3: atan((15 - 3) / (100 + 20)) = atan(0.1) = 5.7106 deg
near(MM.aim({ ...T, acrossIn: 30 }, 3, 100), 5.7106, 1e-4, 'aim');
ok(MM.aim(T, 3, 100) === null && MM.aim({ ...T, acrossIn: 5 }, 3, 100) === 0, 'aim unknown or too wide');
// 6 best shot scores, sits inside its own windows, and beats the 60 deg shot from the same place
{ const b = MM.best(cfg, 170), w = MM.windows(cfg, b.angle, b.speed, 170), now = MM.windows(cfg, 60, 26, 170);
  const score = (v, a, s) => Math.min(Math.min(v - s.speed[0], s.speed[1] - v) / v * 100, Math.min(a - s.angle[0], s.angle[1] - a));
  ok(w && score(b.speed, b.angle, w) >= score(26, 60, now), 'best'); near(score(b.speed, b.angle, w), b.score, 0.15, 'score'); }
// 7 the map marks the cell holding the good shot and not one far outside
{ const o = { mode: 'angle', speed: 26, dmax: 360, y0: 10, y1: 85, cols: 72, rows: 75 }, g = MM.grid(cfg, o);
  ok(g[50 * 72 + 34], 'row 50 is 60.5 deg, column 34 is 172.5 in'); ok(!g[50 * 72 + 60], 'far column');
  const v = MM.grid(cfg, { ...o, mode: 'speed', angle: 60, y0: 10, y1: 80, rows: 70 }); ok(v[16 * 72 + 34] && !v[40 * 72 + 34], 'speed map'); }
// 8 side opening: the ball must pass the near face between y + r and y + h - r
{ const S = { kind: 'target', open: 'side', x: 0, y: 40, w: 2, h: 30 }, c = { ...cfg, t: S };
  const vx = 30 * Math.cos(30 * D2R), t = 8 / vx, h = 24 + 12 * (30 * 0.5 * t - G * t * t / 2); // 8 ft away
  ok(Math.abs(h - 61.12) < 0.01 && MM.shoot(c, 30, 30, 96).result.hit, 'side hit at ' + h); }
// 9 a shape drawn inside the opening is left out, one under it stays
{ const shapes = [{ kind: 'rect', x: 10, y: 60, w: 10, h: 12 }, { kind: 'rect', x: 0, y: 0, w: 40, h: 71 }, T];
  const s = MM.solidsFor([...shapes, { kind: 'rect', x: 5, y: 0, w: 1, h: 99, group: 'OTHER' }], T); ok(s.solids.length === 1 && s.skipped.length === 1 && s.others.length === 1, 'solids'); }
// 10 piece sizes, reach heights and target choice
near(MM.sizeIn('11 7/8 in long, 4 in inside diameter, 4 1/2 in outside diameter'), 4.5, 1e-9, 'coral');
near(MM.sizeIn('5.91 in diameter foam ball'), 5.91, 1e-9, 'fuel');
{ const sh = [KM.cleanShape({ kind: 'target', x: 0, y: 76, w: 48, h: 25, use: 'launch', acrossIn: 40 }), KM.cleanShape({ kind: 'target', x: 0, y: 70, w: 2, h: 2, use: 'place', standoffIn: 7 }), KM.cleanShape({ kind: 'circle', x: 0, y: 27, r: 1, use: 'nonsense' })];
  ok(sh[0].acrossIn === 40 && sh[1].standoffIn === 7 && sh[2].use === undefined, 'cleanShape keeps the new fields');
  ok(MM.launchTargets(sh).length === 1 && MM.reachTargets(sh).length === 1 && MM.heightOf(sh[1]) === 72, 'by use');
  ok(MM.reachTargets([sh[2]]).length === 1, 'untagged bar'); }

// ---------- elevators ----------
const E = { bottom: 2, tip: 6, tilt: 0, arm: 0, armAngle: 0, setBack: 6 };
// 11 H = 30, overlap 4: travel 26 n; tip = 2 + 26 n + 4 + 6 = 38, 64, 90, 116
[38, 64, 90, 116].forEach((h, i) => near(MM.tipHeight(E, MM.travel(30, i + 1, 4)), h, 1e-9, 'n=' + (i + 1)));
near(MM.reachAt(E, 26), -6, 1e-9, 'upright reach is minus the set back');
near(MM.travelFor(E, 64), 52, 1e-9, 'travel for a height');
// 12 tilt 30 deg, n = 2: along = 52 + 10 = 62; height 2 + 62 cos30 = 55.694; reach 62 / 2 - 6 = 25
{ const e = { ...E, tilt: 30 }; near(MM.tipHeight(e, 52), 55.694, 1e-3, 'tilt height'); near(MM.reachAt(e, 52), 25, 1e-9, 'tilt reach'); near(MM.travelFor(e, 55.694), 52, 2e-3, 'tilt inverse'); }
// 13 arm 10 in at 30 deg above flat, n = 1: height 2 + 36 + 5 = 43; reach 8.660 - 6 = 2.660
{ const e = { ...E, arm: 10, armAngle: 30 }; near(MM.tipHeight(e, 26), 43, 1e-9, 'arm height'); near(MM.reachAt(e, 26), 2.6603, 1e-4, 'arm reach'); }
// 14 agrees with the Sketcher's forward kinematics: arm mounted (4 / 2 + tip) above the carriage middle,
//    its joint = angle + tilt because the Sketcher measures it from the tilted elevator
for (const [tilt, armAngle] of [[0, 30], [20, 0], [35, -25]]) {
  const e = { ...E, tilt, arm: 12, armAngle }, s = 52, noseX = 14 + 3.25;
  const d = KM.clean({ parts: [KM.make('frame', { id: 'f' }), KM.make('elevator', { id: 'e', x: noseX - e.setBack, y: e.bottom, h: 30, stages: 1, travel: s, tilt }), KM.make('arm', { id: 'a', parent: 'e', x: 0, y: KM.CARRIAGE / 2 + e.tip, len: 12 })],
    poses: [{ id: 'p', x: 0, j: { e: s, a: armAngle + tilt } }] });
  const end = KM.fk(d, d.poses[0]).ends.a; near(end.y, MM.tipHeight(e, s), 1e-9, 'fk height'); near(end.x - noseX, MM.reachAt(e, s), 1e-9, 'fk reach');
}
// ---------- motors ----------
// 15 one Kraken X60, 10:1, 2 in spool, 40 A, no losses: torque 7.157 / 374.383 * 40 = 0.76467 N m,
//    force 0.76467 * 10 / 0.0254 = 301.05 N = 67.68 lbf; free speed 6065 / 60 / 10 * pi * 2 in = 63.51 in/s
const o = { motor: MM.MOTORS[0], count: 1, gear: 10, spoolD: 2, weight: 15, amps: 40, eff: 1, rig: 1, tilt: 0 };
{ const l = MM.lift(o); near(l.stallForceLb, 67.68, 0.02, 'stall force'); near(l.holdLb, 67.68, 0.02, 'hold'); near(l.freeSpeed, 63.51, 0.01, 'free speed');
  // loaded top speed: load torque 15 lb = 66.72 N * 0.0254 / 10 = 0.16948 N m, speed 63.51 (1 - 0.16948 / 7.157) = 62.01
  near(l.topSpeed, 62.01, 0.02, 'top speed');
  // below the current cap the whole way up to w = wf (1 - cap / stall), so a = 301.05 / 6.804 - 9.807 = 34.44 m/s^2
  near(l.time(2), Math.sqrt(2 * 0.0508 / 34.44), 0.002, 'short move');
  // cascade with 2 sections: twice the speed, half the force
  const c = MM.lift({ ...o, rig: 2 }); near(c.freeSpeed, 127.02, 0.02, 'cascade speed'); near(c.holdLb, 33.84, 0.02, 'cascade force'); }
ok(MM.lift({ ...o, weight: 40 }).time(48) > MM.lift(o).time(48), 'heavier is slower');
{ const l = MM.lift({ ...o, weight: 70 }); ok(!l.ok && l.time(10) === null && l.topSpeed === 0, 'too heavy to lift'); }
// 16 one wheel 4 in at 3000 rpm: pi * 4 * 3000 / 60 / 12 = 52.36 ft/s
near(MM.wheelSpeed(4, 3000), 52.36, 0.01, 'wheel');
// ---------- real packs ----------
const pack = y => require('../packs/' + y + '.json');
const setup = (y, name, rel) => { const p = pack(y), sh = KM.fromPack(p).shapes, t = sh.find(s => s.label.startsWith(name)); return MM.shotCfg(sh, t, MM.pieces(p).find(q => !q.long), rel, MM.defaultDir(t), true); };
// 17 the TOWER rungs are another field element, so they do not block a HUB shot from 10 ft
{ const c = setup(2026, 'HUB opening', 24); ok(c.dir === 1 && c.solids.every(s => s.group === 'HUB'), 'robot between the wall and the HUB');
  const b = MM.best(c, 120); ok(b.angle >= 55 && b.angle <= 70 && b.speedPct > 4, 'HUB from 10 ft ' + JSON.stringify(b)); }
// 18 a NOTE flies flat: 2 in up and down, 14 in across, and there is a SPEAKER shot from 6 ft
{ const q = MM.pieces(pack(2024))[0]; ok(q.flat && q.d === 2 && q.wide === 14 && q.name === 'NOTE, flat, 2 in thick', 'flat piece');
  const c = setup(2024, 'SPEAKER', 24); ok(c.dir === -1 && c.aimR === 7 && MM.best(c, 72), 'SPEAKER from 6 ft'); }
// ---------- what it takes to reach ----------
// 19 2023 top cone node: 46 high, 39.75 past the bumper, start 54, bottom 2, overlap 4, tip 6, frame 30.
//    Mounted 33.25 back: X = 39.75 + 33.25 = 73, Y = 44, tilt atan(73 / 44) = 58.92, length hypot = 85.23,
//    travel 75.23, frame min(52 / cos, 30 / sin) = min(100.7, 35.03), sections ceil(75.23 / 31.0) = 3
const C = { h: 46, stand: 39.75, start: 54, bottom: 2, overlap: 4, tip: 6, back: 6, length: 30, bumper: 3.25 };
{ const a = MM.tiltAt(C, 33.25); near(a.X, 73, 1e-9, 'X'); near(a.Y, 44, 1e-9, 'Y'); near(a.tilt, 58.92, 0.01, 'tilt'); near(a.along, 85.23, 0.01, 'length'); near(a.travel, 75.23, 0.01, 'travel'); near(a.frame, 35.0, 1e-9, 'frame'); ok(a.sections === 3, 'sections'); }
// the chooser takes the least tilt that still needs 3: at 26 back, frame 22.75 / sin 56.22 = 27.3 and
// travel 69.1 <= 3 * 23.3; at 25 back the frame is 26.2 and 3 * 22.2 = 66.6 < travel 68.3
{ const t = MM.tilted(C); ok(t.best.back === 26 && t.best.sections === 3, JSON.stringify(t)); ok(MM.tiltAt(C, 25).sections === 4, '25 back'); }
// way 1: arm 39.75 + 6 = 45.75, travel 46 - 2 - 4 - 6 = 34, one section slides 52 - 4 = 48
{ const a = MM.flatArm(C); near(a.arm, 45.75, 1e-9, 'arm'); near(a.travel, 34, 1e-9, 'travel'); ok(a.n === 1 && a.folds, 'n'); }
// both ways put the tip on the target in the elevator formulas
{ const a = MM.flatArm(C), e = { bottom: 2, tip: 6, tilt: 0, arm: a.arm, armAngle: 0, setBack: 6 }; near(MM.tipHeight(e, a.travel), 46, 1e-9, 'way 1 height'); near(MM.reachAt(e, a.travel), 39.75, 1e-9, 'way 1 reach');
  const b = MM.tilted(C).best, e2 = { ...e, arm: 0, tilt: b.tilt, setBack: b.back }; near(MM.tipHeight(e2, b.travel), 46, 1e-9, 'way 2 height'); near(MM.reachAt(e2, b.travel), 39.75, 1e-9, 'way 2 reach'); }
ok(MM.tilted({ ...C, length: 10 }).best === null && MM.flatArm({ ...C, h: 300 }).n === null, 'nothing fits');
// ---------- passing and custom targets ----------
// 20 no drag, from the floor, 45 deg, 20 ft/s, r = 0: lands at v^2 / g = 400 / 32.174 = 12.432 ft = 149.19 in,
//    apex v^2 / (4 g) = 3.108 ft = 37.30 in, which it passes halfway, at 74.59 in
{ const Z = MM.customTarget('pass', { length: 100 }), c = { t: Z, r: 0, drag: 0, y0: 0, dir: 1, solids: [], pass: {} };
  const go = (dist, pass) => MM.shoot({ ...c, pass: pass || {} }, 45, 20, dist, 0.001).result;
  const hit = go(100); ok(hit.hit, 'in zone'); near(hit.margin, 49.19, 0.05, 'margin'); near(hit.at.x - MM.shiftFor(c, 100), 149.19, 0.05, 'lands at v^2/g'); near(hit.entry, 45, 0.1, 'comes down at 45');
  near(go(160).off, 10.81, 0.05, 'short'); ok(go(160).why === 'short' && go(30).why === 'long', 'short and long'); near(go(30).off, 19.19, 0.05, 'long by');
  ok(go(100, { ceil: 38 }).hit && go(100, { ceil: 36 }).why === 'ceiling', 'ceiling'); near(go(100, { ceil: 36 }).off, 1.30, 0.02, 'over by');
  ok(go(100, { wall: 37, at: 74.59 }).hit && go(100, { wall: 38, at: 74.59 }).why === 'wall', 'wall'); ok(go(100, { wall: 500, at: 400 }).hit, 'a wall past the landing does not matter');
  const w = MM.windows(c, 45, 20, 100); near(w.dist[0], 49.19, 0.1, 'zone closer'); near(w.dist[1], 149.19, 0.1, 'zone farther');
  const lob = { ...c, y0: 24, r: 3, pass: { ceil: 120, wall: 60, at: 60 } }, b = MM.best(lob, 180); ok(b && MM.hits(lob, b.angle, b.speed, 180), 'best pass');
  ok(MM.grid(c, { mode: 'angle', speed: 20, dmax: 360, y0: 10, y1: 85, cols: 72, rows: 75 })[35 * 72 + 20], 'pass map');
  ok(MM.aim(Z, 3, 100) === null, 'no aim for a pass'); }
{ const h = MM.customTarget('high', { rim: 72, length: 30, across: 40 }), s = MM.customTarget('slot', { bottom: 30, height: 6, across: 20 });
  ok(h.y + h.h === 72 && h.w === 30 && h.acrossIn === 40 && !MM.isSide(h) && MM.isSide(s) && s.y === 30 && s.h === 6, 'custom targets');
  ok(MM.launchTargets([h, { ...h, label: 'wider second', w: 99 }])[0] === h, 'pack order is kept'); }
// ---------- slanted opening (2024 SPEAKER) ----------
// Rim (0, 78) to (18, 82.875): length sqrt(18^2 + 4.875^2) = 18.648 in, tilt atan(4.875 / 18) = 15.15 deg.
// NOTE flat, 2 in thick, r = 1. Robot to the right. No drag, fast and nearly straight: from (78, 20) aimed at
// the middle (9, 80.44): 69 across, 60.44 up, 41.22 deg. At 2000 ft/s gravity bends it under 0.001 in.
// Angle to the rim = 41.22 + 15.15 = 56.37 deg, so clearance = 9.324 * sin 56.37 - 1 = 6.76 in.
{ const S2 = { kind: 'target', label: 'SPEAKER opening', x: 0, y: 78, w: 18, h: 4.875, open: 'side', acrossIn: 41.375, use: 'launch', group: 'SPEAKER', rim: { x1: 0, y1: 78, x2: 18, y2: 82.875 } };
  const wall = { kind: 'rect', label: 'wall', x: -1, y: 0, w: 1, h: 78, group: 'SPEAKER' }, note = { d: 2, wide: 14, weight: 0.52 };
  const dragged = MM.shotCfg([S2, wall], S2, note, 20, -1, true), c = { ...dragged, drag: 0 }, deg = (up, across) => Math.atan(up / across) * 180 / Math.PI;
  const at = (angle, v = 2000, d = 60, dt = 0.0002) => MM.shoot(c, angle, v, d, dt).result;
  const mid = at(deg(60.4375, 69)); ok(mid.hit, 'through the middle'); near(mid.entry, 56.37, 0.1, 'angle to the rim'); near(mid.margin, 6.76, 0.05, 'clearance');
  // aimed 4 in above the lip at x = 18 (60 across, 66.875 up): crosses the rim line past the lip
  const over = at(deg(66.875, 60)); ok(!over.hit && over.why === 'outside' && over.edge === 1, 'above the lip');
  ok(MM.edgeName(S2, 1) === 'the edge at 82.9 in' && MM.edgeName({ ...S2, rimLabels: ['top of the wall', 'hood lip'] }, 1) === 'the hood lip', 'edge names');
  // aimed at the wall at 70 in: 78 across, 50 up
  const low = at(deg(50, 78)); ok(!low.hit && low.why === 'blocked', 'the wall blocks');
  ok(at(deg(50, 78), 300, 60, 0.02).why === 'blocked', 'a coarse step does not jump the thin wall');
  // over the corner at (0, 78) by half an inch: 78 across, 58.5 up
  ok(at(deg(58.5, 78)).why === 'blocked' || at(deg(58.5, 78)).why === 'edge', 'clips the top of the wall');
  near(MM.aim(S2, 7, 48, -1), Math.atan2(41.375 / 2 - 7, 57) * 180 / Math.PI, 1e-9, 'aim to the middle of the rim');
  const b = MM.best(dragged, 48); ok(b && b.speedPct > 4 && b.angleDeg > 4, 'the close shot is forgiving');
  const o = { mode: 'angle', speed: 30, dmax: 240, y0: 10, y1: 85, cols: 40, rows: 30 }, cells = MM.grid(c, o); let bad = 0, good = 0;
  for (let j = 0; j < o.rows; j++) for (let i = 0; i < o.cols; i++) { const h = MM.shoot(c, 10 + 75 * (j + 0.5) / 30, 30, (i + 0.5) * 6, 0.02).result.hit; good += h; bad += h !== !!cells[j * 40 + i]; }
  ok(good > 20 && bad === 0, 'map matches: ' + good + ' scoring, ' + bad + ' differ');
  const hood = MM.customTarget('hood', { low: 78, high: 82.875, out: 18, across: 40 }, 1); ok(hood.rim.x2 === 382 && hood.x === 382 && hood.w === 18, 'custom hood faces the robot');
  // the same custom hood from either side scores the same shots
  const from = dir => MM.best(MM.shotCfg([], MM.customTarget('hood', { low: 78, high: 83, out: 18, across: 36 }, dir), { d: 7, weight: 0.6 }, 24, dir, true), 120);
  ok(from(1) && from(-1) && Math.abs(from(1).angle - from(-1).angle) < 0.01, 'custom hood from either side');
  const kept = KM.cleanShape({ ...S2, rimLabels: ['a', 'b'] }); ok(kept.rim.y2 === 82.875 && kept.rimLabels[1] === 'b' && KM.cleanShape({ ...S2, rim: { x1: 0 } }).rim === undefined, 'cleanShape keeps rim'); }
// ---------- wobble ----------
// The pass shot above (45 deg, 20 ft/s, no drag) with 3% speed and 1 deg angle wobble lands between
// 149.19 * 0.97^2 * sin 92 = 140.29 and 149.19 * 1.03^2 * sin 92 = 158.18 in. A 100 in zone holds both
// when it starts between 58.18 and 140.29 in.
{ const Z = MM.customTarget('pass', { length: 100 }), c = { t: Z, r: 0, drag: 0, y0: 0, dir: 1, solids: [], pass: {} }, w = { speed: 3, angle: 1 };
  const got = MM.steadyRanges(c, 45, 20, w, 360); ok(got.length === 1, 'one stretch'); near(got[0][0], 58.18, 0.1, 'from'); near(got[0][1], 140.29, 0.1, 'to');
  ok(MM.steady(c, 45, 20, 100, w) && !MM.steady(c, 45, 20, 50, w) && MM.hits(c, 45, 20, 50), 'steady or only perfect');
  ok(MM.steadyRanges(c, 45, 20, { speed: 20, angle: 1 }, 360).length === 0, 'nowhere');
  const o = { mode: 'speed', angle: 45, dmax: 360, y0: 10, y1: 80, cols: 36, rows: 35 }, g = MM.wobbleGrid(c, o, w), plain = MM.grid(c, o);
  ok(g.some(v => v === 2) && g.some(v => v === 1) && plain.every((v, i) => !!v === !!g[i]), 'two shades over the same cells'); }
// ---------- hand-off to the Sketcher ----------
const HANDOFF = require('./handoff.js');
const tipOf = (d, side) => { const ps = d.poses.find(p => p.id === 'sc'), p = KM.toField(ps, KM.fk(d, ps).ends.end), edge = KM.frameOf(d).L / 2 + KM.frameOf(d).bumper; return { y: p.y, past: side * (p.x - (ps.x + side * edge)) }; };
const goalText = d => KM.poseChecks(d, d.poses.find(p => p.id === 'sc')).filter(c => c.key === 'reach' || c.key === 'shot').map(c => c.level + ' ' + c.text).join(' ');
{ // 2025 L4 way 1 from a 42 in start: straight 2 section elevator, flat arm.
  const p = pack(2025), F = KM.fromPack(p), t = F.shapes.find(s => s.label === 'L4 branch top'), h = MM.heightOf(t), cx = MM.centreX(t);
  const o = { h, stand: t.standoffIn, start: 42, bottom: 2, overlap: 4, tip: 6, back: 6, length: 30, bumper: 3.25 }, a = MM.flatArm(o);
  const dir = MM.robotSide(F.shapes.filter(s => s.group === t.group && KM.isSolid(s)), cx, o.stand, 30, 3.25, F.length);
  ok(dir === 1 && Math.abs(cx - o.stand - 144) < 0.1, 'REEF: robot on the left, bumper at the base');
  const inputs = { h, stand: o.stand, start: 42, max: null, ext: 18, frame: a.frame, bottom: 2, overlap: 4, tip: 6, tilt: 0, arm: a.arm, armAngle: 0, back: 6, n: a.n, length: 30, dir };
  const { design } = HANDOFF.build({ v: 1, kind: 'reach', packKey: '2025', year: 2025, game: p.game, target: { label: t.label }, inputs }, p);
  const got = tipOf(design, dir), e = { bottom: 2, tip: 6, tilt: 0, arm: a.arm, armAngle: 0, setBack: 6 }, s = MM.travelFor(e, h);
  near(got.y, MM.tipHeight(e, s), 0.1, 'L4 tip height'); near(got.past, MM.reachAt(e, s), 0.1, 'L4 reach');
  ok(/^ok .*lands in L4 branch top/.test(goalText(design)) && design.name === 'From the Hub: L4 branch top', 'Sketcher agrees: ' + goalText(design));
  const stow = design.poses.find(q => q.start); ok(!KM.poseChecks(design, stow).some(c => c.level === 'bad' && ['ext', 'height'].includes(c.key)), 'stowed inside the box');
  // The same target, way 2: tilted, no arm. The tip box stands in for the arm.
  const b = MM.tilted(o).best, e2 = { bottom: 2, tip: 6, tilt: b.tilt, arm: 0, armAngle: 0, setBack: b.back };
  const two = HANDOFF.build({ v: 1, kind: 'reach', packKey: '2025', year: 2025, target: { label: t.label }, inputs: { ...inputs, frame: b.frame, tilt: b.tilt, arm: 0, back: b.back, n: b.sections } }, p).design;
  const s2 = MM.travelFor(e2, h); near(tipOf(two, 1).y, MM.tipHeight(e2, s2), 0.1, 'way 2 tip height'); near(tipOf(two, 1).past, MM.reachAt(e2, s2), 0.1, 'way 2 reach');
}
{ // 2023: the robot stands right of the GRID, and a shelf line gets a target box of its own.
  const p = pack(2023), F = KM.fromPack(p);
  for (const name of ['top cone node', 'top cube shelf']) {
    const t = F.shapes.find(s => s.label === name), h = MM.heightOf(t), cx = MM.centreX(t), stand = t.standoffIn;
    const dir = MM.robotSide(F.shapes.filter(s => s.group === t.group && KM.isSolid(s)), cx, stand, 30, 3.25, F.length);
    ok(dir === -1, name + ': robot on the right');
    const a = MM.flatArm({ h, stand, start: 54, bottom: 2, overlap: 4, tip: 6, back: 6, length: 30, bumper: 3.25 });
    const { design } = HANDOFF.build({ v: 1, kind: 'reach', packKey: '2023', target: { label: name }, inputs: { h, stand, start: 54, max: 78, ext: 48, frame: 52, bottom: 2, overlap: 4, tip: 6, tilt: 0, arm: a.arm, armAngle: 0, back: 6, n: a.n || 1, length: 30, dir } }, p);
    ok(/^ok /.test(goalText(design)), name + ' in the Sketcher: ' + goalText(design));
  }
}
{ // 2026 HUB, best shot from 10 ft.
  const p = pack(2026), F = KM.fromPack(p), t = MM.launchTargets(F.shapes)[0], piece = MM.pieces(p)[0], dir = MM.defaultDir(t);
  const cfg = MM.shotCfg(F.shapes, t, piece, 24, dir, true), best = MM.best(cfg, 120), angle = Math.round(best.angle * 2) / 2, speed = Math.round(best.speed * 10) / 10;
  const hub = MM.shoot(cfg, angle, speed, 120).result; ok(hub.hit, 'Hub scores');
  const h = { v: 1, kind: 'shot', packKey: '2026', target: { label: t.label }, piece, inputs: { rel: 24, angle, speed, dist: 120, dir, drag: true, length: 27.5, skip: MM.solidsFor(F.shapes, t).skipped.map(s => s.label) } };
  const { design } = HANDOFF.build(h, p), ps = design.poses.find(q => q.id === 'sc'), got = KM.shoot(design, ps, 'sh', design.field.shapes.find(s => s.id === ps.target));
  ok(got.result.hit, 'Sketcher scores: ' + goalText(design)); near(got.result.entry, hub.entry, 0.5, 'same entry angle');
}
{ // A pass keeps its ceiling and wall, and bad hand-offs are refused.
  const z = MM.customTarget('pass', { length: 120 }), h = { v: 1, kind: 'shot', target: { label: 'the zone', shape: z }, piece: { d: 6, weight: 0.5 }, inputs: { rel: 24, angle: 45, speed: 28, dist: 180, dir: 1, drag: false, length: 28, pass: { ceil: 150, wall: 60, at: 90 } } };
  const d = HANDOFF.build(h).design; ok(d.field.shapes.length === 3 && d.air.cd === 0, 'pass field');
  const no = bad => { try { HANDOFF.build(bad); return null; } catch (e) { return e; } };
  ok(no(null) && no({ v: 1 }) && no({ ...h, inputs: {} }) && no({ ...h, v: 2 }).newer === true, 'bad hand-offs refused');
}
console.log(n + ' shots and reach checks passed');
