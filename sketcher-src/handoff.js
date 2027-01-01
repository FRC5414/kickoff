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
if (typeof module !== 'undefined') module.exports = HANDOFF;
