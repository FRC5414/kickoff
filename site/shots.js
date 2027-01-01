"use strict";
// The Hub's "Shots and reach" tab. The math is in mechmath.js (MM) and model.js (KM); this file draws it.
// Loaded before app.js and uses its helpers (S, PACK, KEY, panel, esc, save) only when called.
const vShots = (() => {
const NOTE = "A side view sketch, not a promise. Check sizes against the manual and field drawings.";
const leftOut = '<details class="sh-leftout"><summary>What this leaves out</summary><ul><li>Spin and lift on a ball.</li><li>Squeeze and slip in the shooter.</li><li>Pieces that vary in size and weight.</li><li>Shooting while the robot moves.</li><li>Defenders.</li><li>Pieces that bounce out after they go in.</li><li>How stiff a tall elevator or a long arm really is.</li></ul></details>';
const wobble = () => ({ speed: val(L().wv, 3, 0, 20), angle: val(L().wa, 1, 0, 15) });
const ELEV = ["Carriage only", "2 sections", "3 sections", "4 sections"];
const USES = [["place", "Place"], ["load", "Load"], ["climb", "Climb"]];
const KINDS = [["high", "High goal, piece drops in the top", "For a goal with its opening facing up."], ["wall", "Wall goal, piece flies in the side", "For an opening in a wall that faces your robot."],
  ["slot", "Slot for a flat piece", "A thin wall opening for a disc or ring."], ["hood", "Hood or angled opening", "A tilted mouth under a lip. The piece comes up into it from the field."], ["pass", "Pass: land it in a zone on the floor", "For throwing pieces to your side of the field."]];
const MAX_OWN = 6, SEEDERS = ["dir", "hl", "hh", "ho", "target", "piece", "kind", "shape", "ch", "cl", "cwid", "cb", "coh", "csh", "pl", "pc", "pw", "pwd", "th", "wd", "d"];
let F = null, cur = null, mapCache = null, gen = 0, cmpGen = 0, motorOpen = false, barsOpen = false;
const timers = {};
const q = s => document.querySelector(s);
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const obj = (o, k) => (isObj(o[k]) ? o[k] : (o[k] = {}));
const state = () => { if (!isObj(S.shots)) S.shots = {}; return obj(S.shots, KEY); };
const L = () => obj(state(), "l");
const R = () => obj(state(), "r");
const val = (v, d, lo = -1e4, hi = 1e4) => { const n = v === "" || v === null || v === undefined ? NaN : Number(v); return KM.clamp(Number.isFinite(n) ? n : d, lo, hi); };
const f0 = v => String(Math.round(v));
const f1 = v => String(Math.round(v * 10) / 10);
const short = s => String(s || "Target").replace(/\s*\([^)]*\)/g, "").replace(/,.*$/, "").replace(/\s+\d+(\.\d+)? in$/, "").trim();
// A pack label is trimmed for display. A name the student typed is shown as typed.
const title = s => (s.own ? s.label : short(s.label));
const approx = s => s.approx || /approximate/i.test(s.label) ? ' <span class="badge b-warn">approximate</span>' : "";
const names = shapes => [...new Set(shapes.map(x => short(x.label)))].join(", ");
const later = (name, ms, fn) => { clearTimeout(timers[name]); timers[name] = setTimeout(fn, ms); };
const colour = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function field() {
  try { return KM.fromPack(PACK); } catch (e) { return { shapes: [], limits: {}, length: null }; }
}
const num_ = (attr, key, label, value, extra = "") => `<label class="field">${label}<input type="number" inputmode="decimal" step="any" id="sh-${attr}-${key}" data-${attr}="${key}" value="${esc(value)}" ${extra}></label>`;
const sel = (attr, key, label, options, value, cls = "") => `<label class="field ${cls}">${label}<select id="sh-${attr}-${key}" data-${attr}="${key}">${options.map(([v, name]) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;

// ---------- launching: settings ----------
function launchSetup() {
  const l = L(), list = MM.launchTargets(F.shapes), bits = MM.pieces(PACK);
  const tKey = l.target === "custom" || list.some(t => t.label === l.target) ? l.target : list[0] ? list[0].label : "custom";
  const pKey = l.piece === "custom" || bits.some(p => p.name === l.piece) ? l.piece : (bits.find(p => !p.long) || bits[0] || { name: "custom" }).name;
  const custom = tKey === "custom", kind = KINDS.some(k => k[0] === l.kind) ? l.kind : "high", pass = custom && kind === "pass", slot = kind === "slot";
  const cu = { rim: val(l.ch, 72, 6, 200), length: pass ? val(l.pl, 72, 6, 600) : val(l.cl, 30, 3, 120), across: val(l.cwid, 30, 3, 200), bottom: val(l.cb, 48, 0, 200), height: slot ? val(l.csh, 6, 1, 60) : val(l.coh, 18, 2, 120),
    low: val(l.hl, 78, 0, 200), high: val(l.hh, 83, 0, 220), out: val(l.ho, 18, 0, 120) };
  const t = custom ? MM.customTarget(kind, cu, l.dir === "-1" ? -1 : 1) : list.find(x => x.label === tKey);
  const known = bits.find(p => p.name === pKey);
  const shape = l.shape === "ball" || l.shape === "flat" ? l.shape : custom && slot ? "flat" : "ball";
  const ball = val(l.d, 6, 0.5, 40), thick = val(l.th, 2, 0.25, 12), across = val(l.wd, 14, 1, 48);
  const piece = known ? { ...known } : { name: "custom piece", flat: shape === "flat", d: shape === "flat" ? thick : ball, wide: shape === "flat" ? across : ball, weight: val(l.w, 0.5, 0.01, 20) };
  if (known && known.guess) piece.weight = val(l.w, 0.5, 0.01, 20);
  const len = custom ? null : F.length;
  const space = dir => !len ? 360 : dir > 0 ? t.x : len - t.x - t.w;
  const autoDir = custom ? 1 : MM.defaultDir(t);
  const dir = (l.dir === "1" || l.dir === "-1") && space(Number(l.dir)) >= 24 ? Number(l.dir) : autoDir;
  const dmax = KM.clamp(space(dir), 48, 360);
  const { skipped, others } = custom ? { skipped: [], others: [] } : MM.solidsFor(F.shapes, t);
  const drag = l.drag !== false;
  const cfg = MM.shotCfg(custom ? [] : F.shapes, t, piece, val(l.rel, 24, 0, 150), dir, drag);
  const opt = v => (v === undefined || v === "" ? null : val(v, 0, 0, 900) || null);
  if (pass) cfg.pass = { ceil: opt(l.pc), wall: opt(l.pw), at: opt(l.pwd) };
  return { list, bits, tKey, pKey, custom, kind, pass, cu, shape, t, piece, known, dir, dmax, skipped, others, drag, cfg };
}
const distKey = c => (c.pass ? "pz" : "dist");
const shotNow = c => { const l = L(); return { angle: val(l.angle, c.pass ? 45 : 65, 1, 89), speed: val(l.speed, 25, 1, 100), dist: val(l[distKey(c)], c.pass ? 180 : Math.min(96, c.dmax), 0, 900) }; };
// Until the student types an angle or a speed, the first best shot found for a target is filled in.
const needsSeed = () => !L().typed && !L().seeded;
function seedShot(b) {
  const l = L();
  l.seeded = true;
  if (b) { l.angle = Math.round(b.angle * 2) / 2; l.speed = Math.round(b.speed * 10) / 10; } else { delete l.angle; delete l.speed; }
  for (const id of ["angle", "speed"]) { const box = q("#sh-shl-" + id); if (box && box !== document.activeElement) box.value = shotNow(cur)[id]; }
  updateShot(); drawMap();
}

function launchHtml() {
  const c = cur, l = L(), s = shotNow(c);
  const tOpts = c.list.map(t => [t.label, short(t.label) + (t.approx ? " (approximate)" : "")]).concat([["custom", "Custom target"]]);
  const pOpts = c.bits.map(p => [p.name, p.flat ? p.name : `${p.name}, ${f1(p.d)} in`]).concat([["custom", "Custom piece"]]);
  let h = `<div class="sh-inputs">${sel("shl", "target", "Target", tOpts, c.tKey, "wide")}`;
  if (c.custom) {
    h += sel("shl", "kind", "Kind", KINDS.map(k => [k[0], k[1]]), c.kind, "wide") + `<p class="small muted wide">${KINDS.find(k => k[0] === c.kind)[2]}</p>`;
    if (c.kind === "high") h += num_("shl", "ch", "Rim height, in", c.cu.rim) + num_("shl", "cl", "Opening length along the shot, in", c.cu.length) + num_("shl", "cwid", "Width across, in", c.cu.across);
    else if (c.kind === "hood") h += num_("shl", "hl", "Low edge height, in", c.cu.low) + num_("shl", "hh", "High edge height, in", c.cu.high) + num_("shl", "ho", "High edge sticks out, in", c.cu.out) + num_("shl", "cwid", "Width across, in", c.cu.across);
    else if (!c.pass) h += num_("shl", "cb", "Bottom edge height, in", c.cu.bottom) + num_("shl", c.kind === "slot" ? "csh" : "coh", "Opening height, in", c.cu.height) + num_("shl", "cwid", "Width across, in", c.cu.across);
    else h += num_("shl", "pz", "Zone starts this far away, in", s.dist) + num_("shl", "pl", "Zone length, in", c.cu.length) + num_("shl", "pc", "Must stay under, in", l.pc ?? "", 'placeholder="optional"')
      + num_("shl", "pw", "Must clear, in", l.pw ?? "", 'placeholder="optional"') + num_("shl", "pwd", "At distance, in", l.pwd ?? "", 'placeholder="optional"');
  }
  h += sel("shl", "piece", "Game piece", pOpts, c.pKey, "wide");
  if (!c.known) {
    h += sel("shl", "shape", "Custom piece is", [["ball", "A ball"], ["flat", "Flat, like a disc or ring"]], c.shape, "wide");
    h += (c.shape === "flat" ? num_("shl", "th", "Thickness, in", c.piece.d) + num_("shl", "wd", "Width across, in", c.piece.wide) : num_("shl", "d", "Diameter, in", c.piece.d)) + num_("shl", "w", "Weight, lb", c.piece.weight);
  } else if (c.known.guess) h += num_("shl", "w", "Weight, lb (a guess)", c.piece.weight);
  h += num_("shl", "rel", "Release height, in", c.cfg.y0) + (c.pass ? "" : num_("shl", "dist", "Distance to opening, in", s.dist)) + num_("shl", "speed", "Exit speed, ft/s", s.speed) + num_("shl", "angle", "Launch angle, deg", s.angle)
    + sel("shl", "dir", "Robot stands", [["1", "left of the target in the drawing"], ["-1", "right of the target in the drawing"]], c.dir, "wide")
    + `<label class="field check"><span>Air drag</span><input type="checkbox" id="sh-shl-drag" data-shl="drag" ${c.drag ? "checked" : ""}></label></div>`;
  const notes = [];
  if (c.known && c.known.long) notes.push("This piece is long. It is treated as a ball of the size shown, so real flight will differ.");
  if (!c.custom) notes.push("Distance is measured along the floor from where the piece leaves the robot to the near edge of the opening.");
  if (c.pass) notes.push("Scores when the piece first touches the floor inside the zone. Every distance is measured along the floor from where the piece leaves the robot.");
  if (c.t.rim) notes.push("The opening is slanted. The piece has to pass between its two edges. Distance is to the edge nearest the robot.");
  if (c.piece.flat) notes.push("Treated as flying flat. Air drag on a flat piece is a rough guess.");
  if (c.skipped.length) notes.push(`${names(c.skipped)}: drawn inside the opening in the side view, so not counted as something to hit. It is really beside or behind the opening.`);
  const mouth = c.t.rim ? Math.hypot(c.t.rim.x2 - c.t.rim.x1, c.t.rim.y2 - c.t.rim.y1) : MM.isSide(c.t) ? c.t.h : c.t.w;
  if (!c.pass && 2 * c.cfg.r >= mouth) notes.push("Drawn as a ball, this piece is bigger than the opening, so no shot can score here. For a flat piece such as a disc, pick Custom piece and type its thickness as the diameter.");
  h += notes.map(n => `<p class="small muted">${esc(n)}</p>`).join("");
  h += `<canvas id="sh-side" role="img" aria-label="Side view of the shot"></canvas><p class="small muted">${c.custom ? esc(c.t.label) : esc(short(c.t.label))}${c.custom ? "" : approx(c.t)}</p><p class="small muted" id="sh-others"></p><p id="sh-result" class="sh-result" aria-live="polite"></p>`;
  const accuracyPanel = panel("How accurate does it have to be", `<div id="sh-acc"></div>`);
  const mapPanel = panel("Where it works", `<p class="small">How repeatable is your shooter?</p><div class="sh-inputs">${num_("shl", "wv", "Speed wobble, plus or minus %", wobble().speed)}${num_("shl", "wa", "Angle wobble, plus or minus deg", wobble().angle)}</div><div class="row">${sel("shl", "map", "Up the side", [["angle", "Launch angle (speed held)"], ["speed", "Exit speed (angle held)"]], l.map === "speed" ? "speed" : "angle")}</div>
    <canvas id="sh-map" role="img" aria-label="Map of distances and angles or speeds that score. The same answer is in the text above."></canvas>
    <p class="small muted"><span class="sh-key"></span> scores even with your wobble. <span class="sh-key pale"></span> scores only when perfect. The ring is your shot. Tap the map to move it.</p>
    <p id="sh-wob" class="small" aria-live="polite"></p>`);
  const wheel = `<div class="sh-inputs">${num_("shl", "wheel", "Wheel diameter, in", val(l.wheel, 4, 0.5, 20))}${num_("shl", "rpm", "Wheel speed, rpm", val(l.rpm, 3000, 0, 20000))}<label class="field wide">Share of wheel speed the piece leaves with, percent (one wheel and a hood)<input type="number" inputmode="decimal" step="any" id="sh-shl-share" data-shl="share" value="${val(l.share, 50, 1, 100)}"></label></div><p id="sh-wheel"></p>`;
  const games = INDEX.filter(i => !i.pending).map(i => [i.key, `${i.year} ${i.game}`]);
  const cmpPanel = panel("Compare with another target", `<div class="sh-inputs">${sel("shl", "cmpGame", "Game", [["", "None"]].concat(games), l.cmpGame || "", "wide")}<label class="field wide" id="sh-cmpwrap" hidden>Target<select id="sh-shl-cmpTarget" data-shl="cmpTarget"></select></label></div>`);
  return `<h2 class="sh-head" id="sh-launch">Launching</h2><p class="muted small">For pieces that are shot or thrown.</p>
    ${questions(["From where on the field can one fixed shot score?", "What is the hard part: speed, angle or left and right aim?", "Does a higher release point make it easier?"])}
    <div class="grid2"><div>${panel("Your shot", h)}${accuracyPanel}</div><div>${mapPanel}${panel("Best shot from here", `<div id="sh-best"><p class="muted">Working...</p></div>`)}${cmpPanel}<div id="sh-cmp" hidden></div>${panel("Wheel speed helper", wheel)}</div></div>
    ${handButton("shot")}<p class="small muted">${NOTE}</p>${leftOut}`;
}
const questions = list => `<section class="panel sh-ask"><h3>Questions to answer</h3><ul>${list.map(x => `<li>${x}</li>`).join("")}</ul></section>`;

// ---------- launching: drawing ----------
function setup(cv, height) {
  const w = cv.clientWidth, dpr = window.devicePixelRatio || 1;
  cv.style.height = height + "px";
  cv.width = Math.round(w * dpr); cv.height = Math.round(height * dpr);
  const g = cv.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.font = "12px system-ui, sans-serif";
  return { g, w, h: height };
}
function drawSide(shot, s) {
  const cv = q("#sh-side"); if (!cv || !cv.clientWidth) return;
  const c = cur, t = c.t, pts = shot.path.slice(0, shot.result.end + 1).map(p => ({ x: p.x + shot.shift, y: p.y }));
  if (shot.result.at) pts[pts.length - 1] = shot.result.at;
  const pass = c.pass ? c.cfg.pass : null, wallX = pass && pass.wall && pass.at ? shot.shift + c.dir * pass.at : null;
  const xs = pts.map(p => p.x).concat(t.x, t.x + t.w, wallX ?? []), x0 = Math.min(...xs) - 14, x1 = Math.max(...xs) + 14;
  const y1 = Math.max(t.y + t.h, pass?.ceil || 0, wallX === null ? 0 : pass.wall, ...pts.map(p => p.y)) + 14;
  const cw = cv.clientWidth, scale = Math.min(cw / (x1 - x0), 320 / y1), { g, w, h } = setup(cv, Math.max(110, Math.ceil(y1 * scale) + 16));
  const ox = (w - (x1 - x0) * scale) / 2, X = x => ox + (x - x0) * scale, Y = y => h - 16 - y * scale;
  g.lineJoin = "round";
  g.strokeStyle = colour("--muted"); g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke();
  const outline = shape => { const p = KM.shapePoly(shape); g.beginPath(); p.forEach((v, i) => g[i ? "lineTo" : "moveTo"](X(v.x), Y(v.y))); if (p.length > 2) g.closePath(); };
  g.fillStyle = colour("--soft"); g.lineWidth = 1;
  // Shapes that do not count are drawn faint.
  g.globalAlpha = 0.4; g.setLineDash([3, 3]);
  for (const shape of c.others.concat(c.skipped)) { outline(shape); g.stroke(); }
  g.globalAlpha = 1; g.setLineDash([]);
  for (const shape of c.cfg.solids) { outline(shape); g.fill(); g.stroke(); }
  const near = c.others.filter(o => KM.shapePoly(o).some(p => p.x > x0 && p.x < x1));
  q("#sh-others").textContent = near.length ? `Not counted as in the way: ${names(near)}, because a side view cannot tell if they are in line with the shot.` : "";
  if (pass) {
    g.strokeStyle = colour("--bad"); g.lineWidth = 2;
    if (pass.ceil) { g.setLineDash([6, 4]); g.beginPath(); g.moveTo(0, Y(pass.ceil)); g.lineTo(w, Y(pass.ceil)); g.stroke(); g.setLineDash([]); }
    if (wallX !== null) { g.beginPath(); g.moveTo(X(wallX), Y(0)); g.lineTo(X(wallX), Y(pass.wall)); g.stroke(); }
  }
  // The opening: a bright line where the piece has to pass.
  g.strokeStyle = colour("--accent"); g.lineWidth = 5; g.beginPath();
  if (t.rim) { g.moveTo(X(t.rim.x1), Y(t.rim.y1)); g.lineTo(X(t.rim.x2), Y(t.rim.y2)); }
  else if (MM.isSide(t)) { const x = c.dir > 0 ? t.x : t.x + t.w; g.moveTo(X(x), Y(t.y)); g.lineTo(X(x), Y(t.y + t.h)); }
  else { const y = c.pass ? 0 : t.y + t.h; g.moveTo(X(t.x), Y(y)); g.lineTo(X(t.x + t.w), Y(y)); }
  g.stroke();
  const tone = colour(shot.result.hit ? "--good" : "--bad");
  g.strokeStyle = tone; g.lineWidth = 2.5; g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](X(p.x), Y(p.y))); g.stroke();
  const end = pts[pts.length - 1];
  g.lineWidth = 1.5; g.beginPath(); g.arc(X(end.x), Y(end.y), Math.max(3, c.cfg.r * scale), 0, 7); g.stroke();
  g.fillStyle = colour("--ink"); g.beginPath(); g.arc(X(pts[0].x), Y(pts[0].y), 5, 0, 7); g.fill();
  g.textAlign = c.dir > 0 ? "left" : "right"; g.fillText(`${f1(s.dist / 12)} ft away`, X(pts[0].x), h - 3);
}
function updateShot() {
  if (!q("#sh-result")) return;
  const c = cur, s = shotNow(c), shot = MM.shoot(c.cfg, s.angle, s.speed, s.dist), r = shot.result, el = q("#sh-result");
  if (needsSeed()) { el.className = "sh-result b-plain"; el.textContent = "Finding a shot that scores..."; drawSide(shot, s); q("#sh-acc").innerHTML = ""; return; }
  el.className = "sh-result " + (r.hit ? "b-good" : "b-bad");
  el.textContent = c.pass ? passText(r, c.cfg.pass) : c.t.rim ? rimText(r, c.t) : r.hit ? `Goes in. It ${MM.isSide(c.t) ? "arrives" : "drops in"} at ${f0(r.entry)} degrees with ${f1(r.margin)} in to spare to the edge.`
    : "Misses. " + KM.missText(r, { label: "the opening" });
  drawSide(shot, s);
  q("#sh-acc").innerHTML = accuracy(s);
  updateWheel();
}
function rimText(r, t) {
  if (r.hit) return `Goes in. It comes in at ${f0(r.entry)} degrees to the opening with ${f1(r.margin)} in to spare to the edge.`;
  if (r.why === "blocked") return "Misses. " + KM.missText(r, { label: "the opening" });
  return { never: "Misses. Never gets to the opening.", behind: "Misses. It reaches the opening from the back.", edge: `Misses. Hits ${MM.edgeName(t, r.edge)}.`,
    outside: `Misses. Passes ${f1(r.off)} in outside ${MM.edgeName(t, r.edge)}.` }[r.why];
}
function passText(r, p) {
  if (r.hit) return `Lands in the zone, ${f1(r.margin)} in from the nearer end, coming down at ${f0(r.entry)} degrees.`;
  return { short: `Misses. Lands ${f1(r.off)} in short of the zone.`, long: r.off ? `Misses. Lands ${f1(r.off)} in past the zone.` : "Misses. Still in the air after 5 seconds.",
    ceiling: `Misses. Goes ${f1(r.off)} in too high: it has to stay under ${f1(p.ceil)} in.`, wall: `Misses. Passes ${f1(r.off)} in too low to clear ${f1(p.wall)} in.` }[r.why];
}
function updateWheel() {
  const l = L(), d = val(l.wheel, 4, 0, 20), rpm = val(l.rpm, 3000, 0, 20000), full = MM.wheelSpeed(d, rpm);
  const share = val(l.share, 50, 1, 100), both = Math.min(100, share * 2);
  q("#sh-wheel").innerHTML = `One wheel and a fixed hood (${f0(share)}%): about <b>${f1(full * share / 100)} ft/s</b>. Wheels on both sides (${f0(both)}%): about <b>${f1(full * both / 100)} ft/s</b>. <span class="muted small">The share drops when the wheel slips or barely squeezes the piece. Measure a real shooter before you trust it.</span>`;
}
function accuracy(s) {
  const c = cur, w = MM.windows(c.cfg, s.angle, s.speed, s.dist);
  if (!w) return `<p>This shot misses, so there is no room to measure yet. Change it, tap a green part of the map, or use the best shot.</p>`;
  const side = (v, now) => ({ lo: now - v[0], hi: v[1] - now, min: Math.min(now - v[0], v[1] - now), max: Math.max(now - v[0], v[1] - now) });
  const a = side(w.angle, s.angle), v = side(w.speed, s.speed), d = side(w.dist, s.dist), aim = MM.aim(c.t, c.cfg.aimR, s.dist, c.cfg.dir);
  const pct = x => x / s.speed * 100;
  const parts = [
    { score: pct(v.min), text: `Speed must stay within ${f1(pct(v.min))}% (${f1(v.min)} ft/s).` },
    { score: a.min, text: `Angle must stay within ${f1(a.min)} degrees.` },
    { score: d.min / Math.max(s.dist, 12) * 100, text: c.pass ? `The zone must be within ${f0(d.min)} in of this distance.` : `The robot must be within ${f0(d.min)} in of this distance.` },
  ];
  if (aim !== null) parts.push({ score: aim, text: aim ? `Aim left and right must stay within ${f1(aim)} degrees.` : "The piece is wider than the opening." });
  const tight = parts.reduce((x, y) => (y.score < x.score ? y : x));
  const edgy = [a, v, d].some(x => x.min < 0.25 * x.max);
  const rows = [
    ["Angle", `${f1(a.lo)} deg lower, ${f1(a.hi)} deg higher`],
    ["Speed", `${f1(v.lo)} ft/s slower (${f1(pct(v.lo))}%), ${w.speed[1] >= 119.9 ? "and any faster speed tried" : `${f1(v.hi)} ft/s faster (${f1(pct(v.hi))}%)`}`],
    ["Distance", `${f0(d.lo)} in closer, ${f0(d.hi)} in farther`],
    ["Left and right", c.pass ? "Not checked for a pass" : aim === null ? "Not checked: this pack gives no opening width" : `${f1(aim)} deg each way`],
  ];
  return `<p class="sh-tight"><b>${tight.text} That is the hard part of this shot.</b></p>${table(["Change only this", "Still scores"], rows)}
    ${edgy ? `<p class="small muted">This shot sits near one edge of what works. The best shot has room on both sides.</p>` : ""}
    <p class="small muted">Each row holds everything else still. To compare them, 1 degree counts like 1 percent.</p>`;
}

// ---------- launching: map ----------
const mapRange = () => (L().map === "speed" ? { mode: "speed", y0: 10, y1: 80, unit: "ft/s" } : { mode: "angle", y0: 10, y1: 85, unit: "deg" });
const PAD = { l: 30, r: 8, t: 6, b: 30 };
function drawMap() {
  const cv = q("#sh-map"); if (!cv || !cv.clientWidth) return;
  const c = cur, s = shotNow(c), m = mapRange(), { g, w, h } = setup(cv, 300), pw = w - PAD.l - PAD.r, ph = h - PAD.t - PAD.b;
  const o = { ...m, angle: s.angle, speed: s.speed, dmax: c.dmax, cols: Math.min(72, Math.round(pw / 5)), rows: Math.round(ph / 5) };
  const wob = wobble(), key = JSON.stringify([c.cfg, o.mode, o.mode === "speed" ? s.angle : s.speed, o.dmax, o.cols, wob]);
  if (!mapCache || mapCache.key !== key) { const t0 = performance.now(), cells = MM.wobbleGrid(c.cfg, o, wob); mapCache = { key, cells }; cv.dataset.ms = f0(performance.now() - t0); }
  const cw = pw / o.cols, ch = ph / o.rows;
  g.fillStyle = colour("--soft"); g.fillRect(PAD.l, PAD.t, pw, ph);
  g.fillStyle = colour("--good");
  for (const level of [1, 2]) {
    g.globalAlpha = level === 2 ? 1 : 0.35;
    // Whole pixels, so the pale cells do not overlap into stripes.
    for (let j = 0; j < o.rows; j++) for (let i = 0; i < o.cols; i++) if (mapCache.cells[j * o.cols + i] === level) {
      const x = Math.round(PAD.l + i * cw), y = Math.round(PAD.t + ph - (j + 1) * ch);
      g.fillRect(x, y, Math.round(PAD.l + (i + 1) * cw) - x, Math.round(PAD.t + ph - j * ch) - y);
    }
  }
  g.globalAlpha = 1;
  g.fillStyle = colour("--muted"); g.strokeStyle = colour("--line"); g.lineWidth = 1;
  g.textAlign = "center";
  const step = c.dmax > 200 ? 5 : c.dmax > 96 ? 2 : 1;
  for (let ft = 0; ft * 12 <= c.dmax; ft += step) { const x = PAD.l + ft * 12 / c.dmax * pw; g.fillText(ft, x, h - 17); g.beginPath(); g.moveTo(x, PAD.t); g.lineTo(x, PAD.t + ph); g.stroke(); }
  g.fillText("distance, feet", PAD.l + pw / 2, h - 3);
  g.textAlign = "right";
  for (let v = 20; v <= m.y1; v += m.mode === "speed" ? 10 : 15) { const y = PAD.t + ph - (v - m.y0) / (m.y1 - m.y0) * ph; g.fillText(v, PAD.l - 4, y + 4); g.beginPath(); g.moveTo(PAD.l, y); g.lineTo(PAD.l + pw, y); g.stroke(); }
  g.textAlign = "left"; g.fillText(m.unit, 1, 11);
  const mx = PAD.l + KM.clamp(s.dist / c.dmax, 0, 1) * pw, my = PAD.t + ph - KM.clamp(((m.mode === "speed" ? s.speed : s.angle) - m.y0) / (m.y1 - m.y0), 0, 1) * ph;
  for (const [tone, width] of [["--panel", 5], ["--ink", 2]]) { g.strokeStyle = colour(tone); g.lineWidth = width; g.beginPath(); g.arc(mx, my, 7, 0, 7); g.stroke(); }
  cv.dataset.marked = mapCache.cells[Math.min(o.rows - 1, Math.floor((PAD.t + ph - my) / ch)) * o.cols + Math.min(o.cols - 1, Math.floor((mx - PAD.l) / cw))] ? "scores" : "misses";
  updateWobble();
}
function updateWobble() {
  const el = q("#sh-wob"); if (!el) return;
  if (needsSeed()) { el.textContent = ""; return; }
  const c = cur, s = shotNow(c), ranges = MM.steadyRanges(c.cfg, s.angle, s.speed, wobble(), c.dmax);
  const ft = v => f1(v / 12), span = ([a, b]) => b >= c.dmax - 0.5 ? `from ${ft(a)} ft out to at least ${ft(b)} ft` : `from ${ft(a)} ft to ${ft(b)} ft`;
  const shot = `${f1(s.angle)} degrees and ${f1(s.speed)} ft/s`;
  el.innerHTML = !ranges.length ? `With this wobble this shot (${shot}) is not reliable anywhere.`
    : c.pass ? `With this wobble, ${shot} lands in the zone when the zone starts ${ranges.map(span).join(" and ")} away.`
    : `With this wobble, one fixed shot at ${shot} scores ${ranges.map(span).join(" and ")}.`;
}
function tapMap(e) {
  const cv = e.target, box = cv.getBoundingClientRect(), m = mapRange();
  const fx = KM.clamp((e.clientX - box.left - PAD.l) / (box.width - PAD.l - PAD.r), 0, 1), fy = KM.clamp(1 - (e.clientY - box.top - PAD.t) / (box.height - PAD.t - PAD.b), 0, 1);
  const v = m.y0 + fy * (m.y1 - m.y0);
  setShot({ dist: Math.round(fx * cur.dmax), [m.mode]: m.mode === "angle" ? Math.round(v * 2) / 2 : Math.round(v * 10) / 10 });
}
function setShot(values) {
  const l = L();
  Object.assign(l, { angle: shotNow(cur).angle, speed: shotNow(cur).speed }, values, { typed: true });
  if (values.dist !== undefined && cur.pass) { l.pz = values.dist; delete l.dist; }
  for (const k of Object.keys(values)) { const el = q("#sh-shl-" + (k === "dist" ? distKey(cur) : k)); if (el) el.value = values[k]; }
  save(); updateShot(); drawMap(); later("best", 300, refresh);
}

// ---------- launching: best shot ----------
const bestCache = new Map();
// Runs the search in short slices. Returns undefined if a newer search has started.
async function bestAt(cfg, dist, stale) {
  const key = JSON.stringify([cfg, dist]);
  if (bestCache.has(key)) return bestCache.get(key);
  const it = MM.search(cfg, dist);
  let t0 = performance.now(), s;
  while (!(s = it.next()).done) {
    if (performance.now() - t0 < 30) continue;
    await rest();
    if (stale()) return undefined;
    t0 = performance.now();
  }
  if (bestCache.size > 60) bestCache.clear();
  bestCache.set(key, s.value);
  return s.value;
}
const rest = () => new Promise(r => setTimeout(r, 10));
const FEET = [4, 8, 12, 16, 20];
const aimText = (cfg, dist) => { const a = MM.aim(cfg.t, cfg.aimR, dist, cfg.dir); return a === null ? "" : `&plusmn;${f1(a)}`; };
const refresh = () => { updateBest(); updateCompare(); };
async function updateBest() {
  const el = q("#sh-best"); if (!el) return;
  const c = cur, s = shotNow(c), run = ++gen, stale = () => run !== gen || !el.isConnected;
  const feet = FEET.filter(ft => ft * 12 <= c.dmax), hasAim = c.t.acrossIn > 0, arrive = c.pass ? "Lands at" : c.t.rim ? "To opening" : MM.isSide(c.t) ? "Arrives at" : "Drops in at";
  el.setAttribute("aria-busy", "true");
  await rest();
  if (stale()) return;
  const b = await bestAt(c.cfg, s.dist, stale);
  if (stale()) return;
  if (needsSeed()) seedShot(b);
  const faster = b && b.open ? ` Faster also scores: anything from ${f1(b.slow)} ft/s up to the 60 tried, so the speed given is just the middle.` : "";
  const head = b ? `<p>From ${f1(s.dist / 12)} ft: <b>${f1(b.angle)} degrees at ${f1(b.speed)} ft/s</b>. Room for error: speed ${f1(b.speedPct)}%, angle ${f1(b.angleDeg)} degrees each way.${faster}</p>
    <p><button type="button" class="btn" data-shuse="${f1(b.angle)}:${(Math.round(b.speed * 100) / 100)}">Use this</button></p>`
    : `<p>No angle and speed scores from ${f1(s.dist / 12)} ft with this release height. Try another distance.</p>`;
  const cap = rc.max !== null ? rc.max : 84, heights = [...new Set([12, 24, 36, 48, 60, 72, 84, 96, 108, 120].filter(h => h <= cap).concat(c.cfg.y0))].sort((x, y) => x - y);
  const rows = [], tall = [];
  const cells = r => [f1(r.angle), f1(r.speed), `&plusmn;${f1(r.speedPct)}%`, `&plusmn;${f1(r.angleDeg)}`];
  const show = () => {
    const cols = ["Angle", "Speed ft/s", "Speed room", "Angle room"];
    el.innerHTML = head + `<h4>Other distances</h4>` + table(["From"].concat(cols, hasAim ? ["Aim room"] : [], [arrive, "Safe with wobble"]), rows, "sh-compact sh-dist")
      + `<h4>Other release heights</h4><p class="small">Lifting the release point usually means a slower, easier shot. This is the trade between a tall robot and a strong shooter.</p>
      <p class="small muted">All from ${f1(s.dist / 12)} ft.${rc.max !== null ? ` Heights stop at the ${f1(rc.max)} in limit, except the one you typed.` : ""}</p>` + table(["Release in"].concat(cols), tall, "sh-compact");
  };
  show();
  for (const ft of feet) {
    await rest();
    const r = await bestAt(c.cfg, ft * 12, stale);
    if (stale()) return;
    rows.push([`${ft} ft`].concat(r ? cells(r) : ["no shot", "", "", ""], hasAim ? [aimText(c.cfg, ft * 12)] : [], [r ? f0(r.entry) : "", r ? (MM.steady(c.cfg, r.angle, r.speed, ft * 12, wobble()) ? "yes" : "no") : ""]));
    show();
  }
  for (const h of heights) {
    await rest();
    const r = await bestAt({ ...c.cfg, y0: h }, s.dist, stale);
    if (stale()) return;
    const label = h === c.cfg.y0 ? `<b>${f1(h)} (yours)</b>` : f1(h);
    tall.push([label].concat(r ? cells(r) : ["no shot", "", "", ""]));
    show();
  }
  el.setAttribute("aria-busy", "false");
}

// ---------- launching: side by side with another target ----------
function harderSentence(a, b, feet) {
  if (!a.r || !b.r) {
    const miss = [a, b].filter(x => !x.r).map(x => `the ${x.name}`);
    return `From ${feet} ft there is no scoring shot at ${miss.join(" or ")} with this release height.`;
  }
  const room = x => Math.min(x.r.speedPct, x.r.angleDeg, x.aim === null ? Infinity : x.aim);
  const [hard, easy] = room(a) <= room(b) ? [a, b] : [b, a];
  const parts = [["speed", hard.r.speedPct, easy.r.speedPct], ["launch angle", hard.r.angleDeg, easy.r.angleDeg], ["left and right aim", hard.aim, easy.aim]]
    .filter(([, h, e]) => h > 0 && e !== null && e / h >= 1.35)
    .map(([what, h, e]) => `${what} held about ${e / h < 2.75 ? f1(Math.round(e / h * 2) / 2) : f0(e / h)} times tighter`);
  if (!parts.length) return `From ${feet} ft the two are about as hard as each other, with the ${hard.name} a little tighter.`;
  return `From ${feet} ft the ${hard.name} needs ${parts.length > 2 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts.join(" and ")} than the ${easy.name}.`;
}
async function updateCompare() {
  const out = q("#sh-cmp"), wrap = q("#sh-cmpwrap"); if (!out) return;
  const l = L(), c = cur, run = ++cmpGen, stale = () => run !== cmpGen || !out.isConnected, game = INDEX.find(i => i.key === l.cmpGame && !i.pending);
  if (!game) { out.hidden = true; wrap.hidden = true; out.innerHTML = ""; return; }
  const say = html => { out.hidden = false; out.innerHTML = panel("Room for error, side by side", html); };
  out.setAttribute("aria-busy", "true");
  let pack, shapes;
  try { pack = await loadPack(game.key); shapes = KM.fromPack(pack).shapes; }
  catch (e) { if (!stale()) { wrap.hidden = true; say("<p>That game did not load. Check your connection and pick it again.</p>"); out.setAttribute("aria-busy", "false"); } return; }
  if (stale()) return;
  const list = MM.launchTargets(shapes);
  if (!list.length) { wrap.hidden = true; say("<p>That game pack has no target to shoot at.</p>"); out.setAttribute("aria-busy", "false"); return; }
  const other = list.find(t => t.label === l.cmpTarget) || list[0];
  wrap.hidden = false;
  q("#sh-shl-cmpTarget").innerHTML = list.map(t => `<option value="${esc(t.label)}" ${t === other ? "selected" : ""}>${esc(short(t.label))}</option>`).join("");
  const own = p => MM.pieces(p).find(x => !x.long) || MM.pieces(p)[0] || { name: "6 in ball", d: 6, weight: 0.5 };
  const mine = c.custom ? c.piece : own(PACK), theirs = own(pack), dist = shotNow(c).dist, y0 = c.cfg.y0;
  const sides = [
    { year: PACK.year, t: c.t, piece: mine, cfg: c.custom ? c.cfg : MM.shotCfg(F.shapes, c.t, mine, y0, c.dir, c.drag), max: c.dmax },
    { year: pack.year, t: other, piece: theirs, cfg: MM.shotCfg(shapes, other, theirs, y0, MM.defaultDir(other), c.drag), max: 360 },
  ];
  for (const x of sides) x.name = `${x.year} ${x.t === c.t && c.custom ? (c.pass ? "pass" : "custom target") : short(x.t.label)}`;
  const dists = [...new Set(FEET.map(ft => ft * 12).filter(d => d <= c.dmax).concat(dist))].sort((a, b) => a - b);
  say("<p class='muted'>Working...</p>");
  let html = "", now = [];
  for (const x of sides) {
    const rows = [];
    for (const d of dists) {
      await rest();
      const r = d <= x.max ? await bestAt(x.cfg, d, stale) : null;
      if (stale()) return;
      const aim = MM.aim(x.t, x.cfg.aimR, d), label = `${f1(d / 12)} ft`;
      if (d === dist) now.push({ name: x.name, r, aim });
      rows.push([d === dist ? `<b>${label}</b>` : label].concat(r ? [`&plusmn;${f1(r.speedPct)}%`, `&plusmn;${f1(r.angleDeg)}`] : ["no shot", ""], [aim === null ? "not given" : `&plusmn;${f1(aim)}`]));
    }
    html += `<h4>${esc(x.name)}</h4><p class="small muted">${esc(x.piece.name)}${x.t.approx ? ", size or place approximate" : ""}</p>` + table(["From", "Speed room", "Angle room", "Aim room"], rows, "sh-compact");
    say(html);
  }
  say(`<p class="sh-tight" id="sh-harder"><b>${esc(harderSentence(now[0], now[1], f1(dist / 12)))}</b></p>` + html
    + `<p class="small muted">Best shot for each, released at ${f1(y0)} in, with each game's own game piece. Angle and aim are in degrees each way.</p>`);
  out.setAttribute("aria-busy", "false");
}

// ---------- reaching ----------
function reachSetup() {
  const r = R(), lim = F.limits, shapes = MM.reachTargets(F.shapes).concat(ownShapes()).sort((a, b) => MM.heightOf(a) - MM.heightOf(b));
  const start = val(r.start, lim.startH ?? 48, 6, 200), max = r.max === "" ? null : val(r.max, lim.maxH ?? NaN), ext = r.ext === "" ? null : val(r.ext, lim.ext ?? NaN);
  const e = { bottom: val(r.bottom, 2, 0, 40), overlap: val(r.overlap, 4, 0, 30), tip: val(r.tip, 6, -20, 60), tilt: val(r.tilt, 0, 0, 75), arm: val(r.arm, 0, 0, 100), armAngle: val(r.armAngle, 0, -90, 90), setBack: val(r.back, 6, -20, 60) };
  const H = val(r.frame, start - e.bottom, 1, 200), bumper = KM.DEF.frame.bumper;
  const tipAt = n => MM.tipHeight(e, MM.travel(H, n, e.overlap));
  const within = h => (Number.isFinite(max) ? Math.min(h, max) : h);
  // "Highest target" means the highest place to score. Bars to climb are never picked for the student.
  const tagged = shapes.some(s => s.use);
  const goals = [s => s.use === "place", s => s.use === "load", s => s.use !== "climb"].map(f => shapes.filter(f)).find(a => a.length) || [];
  const high = [...shapes].reverse(), listed = [...USES.slice(0, 2).flatMap(([u]) => high.filter(s => s.use === u)), ...high.filter(s => !USES.some(u => u[0] === s.use)), ...high.filter(s => s.use === "climb")];
  const length = val(r.length, lim.perimeter ? lim.perimeter / 4 : 28, 10, 60);
  const goal = shapes.find(s => s.label === r.goal) || goals[goals.length - 1] || null;
  const highest = Math.max(0, ...goals.map(MM.heightOf).filter(h => within(1e9) >= h - 0.05));
  const auto = goals.length ? [1, 2, 3, 4].find(n => tipAt(n) >= highest - 0.05) || 4 : 2;
  const n = [1, 2, 3, 4].includes(Number(r.n)) ? Number(r.n) : auto;
  return { shapes, goals, listed, tagged, goal, length, start, max: Number.isFinite(max) ? max : null, ext: Number.isFinite(ext) ? ext : null, e, H, n, auto, bumper, tipAt, within, typedFrame: r.frame !== undefined && r.frame !== "" };
}
let rc = null;
// Targets the student typed in. They count as places to score.
function ownList() { const r = R(); if (!Array.isArray(r.own)) r.own = []; return r.own.filter(o => isObj(o) && Number.isFinite(Number(o.h))).slice(0, MAX_OWN); }
function ownShapes() {
  const seen = new Set(F.shapes.map(s => s.label));
  return ownList().map(o => {
    const base = String(o.name || "My target").slice(0, 30); let label = base;
    for (let i = 2; seen.has(label); i++) label = `${base} ${i}`;
    seen.add(label);
    return { kind: "target", use: "place", own: true, label, x: 0, y: val(o.h, 0, 0, 300), w: 0.1, h: 0, standoffIn: val(o.stand, 0, -50, 200) };
  });
}
function ownPanel() {
  const own = ownShapes(), full = own.length >= MAX_OWN;
  const rows = own.map((s, i) => `<li><b>${esc(s.label)}</b>: ${f1(s.y)} in high, ${f1(s.standoffIn)} in past your bumper <button type="button" class="btn ghost sm" data-shdel="${i}" aria-label="Remove ${esc(s.label)}">Remove</button></li>`).join("");
  return panel("Add your own target", `<p class="small muted">For a new game, or a spot the pack does not have. Up to ${MAX_OWN}. Standoff is how far past your bumper it is.</p>${own.length ? `<ul class="sh-own">${rows}</ul>` : ""}
    ${full ? "<p class='small'>Remove one to add another.</p>" : `<div class="sh-inputs"><label class="field wide">Name<input type="text" id="sh-new-name" maxlength="30" placeholder="Top shelf"></label>
    <label class="field">Height, in<input type="number" inputmode="decimal" step="any" id="sh-new-h"></label><label class="field">Standoff, in<input type="number" inputmode="decimal" step="any" id="sh-new-stand" placeholder="0"></label>
    <button type="button" class="btn" data-shadd>Add target</button></div>`}`);
}
function addOwn() {
  const h = q("#sh-new-h").value;
  if (h === "" || !(Number(h) > 0)) { toast("Type the height of the target first."); return q("#sh-new-h").focus(); }
  R().own = ownList().concat({ name: q("#sh-new-name").value.trim() || `My target ${ownList().length + 1}`, h: Number(h), stand: Number(q("#sh-new-stand").value) || 0 });
  save(); keepScroll(view);
}
function reachHtml() {
  const r = R(), c = rc, e = c.e, lim = F.limits;
  const shown = (k, d) => (r[k] !== undefined ? r[k] : d);
  const inputs = `<div class="sh-inputs">${num_("shr", "start", "Starting height limit, in", shown("start", c.start))}${num_("shr", "max", "Height limit after start, in", shown("max", lim.maxH ?? ""), 'placeholder="none"')}${num_("shr", "ext", "Extension limit, in", shown("ext", lim.ext ?? ""), 'placeholder="none"')}
    ${num_("shr", "frame", "Elevator frame height, in", shown("frame", ""), `placeholder="${f1(c.start - e.bottom)}"`)}${num_("shr", "bottom", "Elevator bottom above floor, in", e.bottom)}${num_("shr", "overlap", "Stage overlap, in", e.overlap)}
    ${num_("shr", "tip", "Tip above carriage top, in", e.tip)}${num_("shr", "tilt", "Tilt from straight up, deg", e.tilt)}${num_("shr", "back", "Behind front bumper edge, in", e.setBack)}
    ${num_("shr", "length", "Robot frame length, in", shown("length", f1(c.length)))}${num_("shr", "arm", "Arm on carriage, in", e.arm)}${num_("shr", "armAngle", "Arm angle above flat, deg", e.armAngle)}${sel("shr", "n", "Elevator to look at", [["", "Pick for me"]].concat(ELEV.map((name, i) => [i + 1, name])), [1, 2, 3, 4].includes(Number(r.n)) ? r.n : "")}</div>
    <p class="small muted">Each moving section (stage or carriage) slides the frame height minus the overlap. Tip height = elevator bottom + cos(tilt) &times; (travel + 4 in carriage + tip) + arm &times; sin(arm angle).</p>`;
  const m = (k, d) => (r[k] !== undefined ? r[k] : d);
  const motor = `<details class="panel" id="sh-motor" ${motorOpen ? "open" : ""}><summary><h2>How fast</h2></summary>
    <div class="sh-inputs">${sel("shr", "motor", "Motor", MM.MOTORS.map(x => [x.name, x.name]), m("motor", MM.MOTORS[0].name), "wide")}${sel("shr", "count", "Motors", [1, 2, 3, 4].map(x => [x, x]), m("count", 2))}${num_("shr", "gear", "Gear reduction", m("gear", 10))}${num_("shr", "spool", "Spool or sprocket diameter, in", m("spool", 1.75))}${num_("shr", "weight", "Moving weight, lb", m("weight", 15))}${num_("shr", "amps", "Current limit per motor, A", m("amps", 40))}${num_("shr", "eff", "Efficiency, %", m("eff", 85))}${sel("shr", "rig", "Rigging", [["continuous", "Continuous"], ["cascade", "Cascade"]], m("rig", "continuous"))}</div>
    <div id="sh-fast"></div><p class="small muted">Motor numbers from <a href="https://www.reca.lc" rel="noopener">ReCalc (reca.lc)</a>, MIT license, copyright Justin Tervay. Use reca.lc for the real design. This is only a first look.</p></details>`;
  const pick = (c.goal ? [] : [["", "Pick a target"]]).concat(c.listed.map(s => [s.label, `${title(s)}, ${f1(MM.heightOf(s))} in`]));
  return `<h2 class="sh-head" id="sh-reach">Reaching</h2><p class="muted small">For pieces placed by hand, and bars to grab.</p>
    ${questions(["What is the fewest moving sections that gets to the top target?", "Is the reach inside the extension limit?", "Tilt the elevator or add an arm?"])}
    ${panel("Your elevator", inputs)}
    ${ownPanel()}
    <section class="panel" id="sh-takes"><h2>What it takes to reach</h2>${c.listed.length ? `<div class="sh-inputs">${sel("shr", "goal", "Target", pick, c.goal ? c.goal.label : "", "wide")}</div>` : "<p>Add your own target above to see what it takes.</p>"}
      <canvas id="sh-rside" role="img" aria-label="Side view of the robot and elevator. The sentence under it says whether the tip gets to the target."></canvas>
      <p class="small muted">Dashed box: the starting box. Dotted outline and ring: the elevator all the way down. The arm is left off there, since it can fold.</p><p id="sh-rs" class="sh-result" aria-live="polite"></p>
      ${c.listed.length ? `<div id="sh-ways"></div>` : ""}</section>
    ${panel("How high can each elevator get", `<div id="sh-table"></div>`)}
    <div class="grid2"><div>${panel("Height drawing", `<canvas id="sh-heights" role="img" aria-label="Heights of each elevator against the targets. The table above has the same numbers."></canvas>${c.tagged ? `<p class="small">Label colours: ${USES.filter(([u]) => c.shapes.some(s => s.use === u)).map(([u, name]) => `<span class="sh-use-${u}">${name}</span>`).join(", ")}.</p>` : ""}`)}</div>
    <div>${panel("Targets", `<div id="sh-targets"></div>`)}${motor}</div></div>
    ${handButton("reach")}<p class="small muted">${NOTE}</p>${leftOut}`;
}
function heightTable() {
  const c = rc, e = c.e;
  const rows = [...new Set([18, 24, 30, 36, 42, 48].filter(h => h < c.start).concat(c.start))].filter(h => h - e.bottom > e.overlap).sort((a, b) => a - b);
  if (!rows.length) return `<p>The frame is shorter than the overlap, so it cannot slide.</p>`;
  const cell = (H, n) => {
    const tip = MM.tipHeight(e, MM.travel(H, n, e.overlap)), over = c.max !== null && tip > c.max + 0.05;
    const got = c.goals.filter(s => MM.heightOf(s) <= c.within(tip) + 0.05).pop();
    return `<b>${f1(tip)} in</b><br><span class="small">${got ? esc(title(got)) : c.goals.length ? "no target" : ""}</span>${over ? `<br><span class="badge b-warn">over the height limit</span>` : ""}`;
  };
  return table(["Start height"].concat(ELEV), rows.map(h => [`<b>${f1(h)} in</b>`].concat([1, 2, 3, 4].map(n => cell(h - e.bottom, n)))), "sh-heights")
    + `<p class="small muted">Each row is a robot that starts that tall, with an elevator frame ${f1(e.bottom)} in shorter. ${c.goals.length ? `Under each height is the highest ${c.tagged ? "place to score" : "target"} it gets to${c.max !== null ? `, staying under the ${f1(c.max)} in limit` : ""}.` : "Add your own target above to see which ones each elevator gets to."}</p>`;
}
function drawHeights() {
  const cv = q("#sh-heights"); if (!cv || !cv.clientWidth) return;
  const c = rc, { g, w, h } = setup(cv, 340), tips = [1, 2, 3, 4].map(c.tipAt);
  const top = Math.max(...tips, ...c.shapes.map(MM.heightOf), c.max || 0, c.start, 1) * 1.06, Y = v => h - 22 - v / top * (h - 32);
  const left = 26, barsW = Math.min(w * 0.46, 260), labelX = left + barsW + 12;
  g.strokeStyle = colour("--line"); g.fillStyle = colour("--muted"); g.textAlign = "right"; g.lineWidth = 1;
  for (let v = 0; v <= top; v += top > 130 ? 48 : 24) { g.fillText(v, left - 4, Y(v) + 4); g.beginPath(); g.moveTo(left, Y(v)); g.lineTo(left + barsW, Y(v)); g.stroke(); }
  const slot = barsW / 4;
  tips.forEach((tip, i) => {
    const x = left + i * slot + slot * 0.18, bw = slot * 0.64, frame = c.e.bottom + c.H * Math.cos(c.e.tilt * Math.PI / 180);
    g.fillStyle = colour("--accent"); g.fillRect(x, Y(tip), bw, Y(0) - Y(tip));
    g.fillStyle = colour("--brand"); g.fillRect(x, Y(Math.min(frame, tip)), bw, Y(0) - Y(Math.min(frame, tip)));
    if (i + 1 === c.n) { g.strokeStyle = colour("--ink"); g.lineWidth = 2; g.strokeRect(x - 2, Y(tip) - 2, bw + 4, Y(0) - Y(tip) + 4); }
    g.fillStyle = colour("--muted"); g.textAlign = "center"; g.fillText(i ? `${i + 1} sec.` : "carr.", x + bw / 2, h - 7);
  });
  const tones = { place: "--ink", load: "--warn", climb: "--muted" };
  const marks = c.shapes.map(s => ({ v: MM.heightOf(s), text: `${f0(MM.heightOf(s))}  ${title(s)}`, tone: tones[s.use] || "--ink", faint: s.use === "climb" }));
  if (c.max !== null) marks.push({ v: c.max, text: `${f0(c.max)}  height limit`, tone: "--bad" });
  marks.sort((a, b) => b.v - a.v);
  // Labels keep 13 px apart: push down from the top, then back up from the floor.
  let last = -Infinity;
  for (const m of marks) { m.ly = Math.max(Y(m.v), last + 13, 8); last = m.ly; }
  let next = Y(0) + 13;
  for (const m of [...marks].reverse()) { m.ly = Math.min(m.ly, next - 13); next = m.ly; }
  g.textAlign = "left";
  for (const m of marks) {
    g.globalAlpha = m.faint ? 0.55 : 1;
    g.strokeStyle = colour(m.tone === "--bad" ? "--bad" : "--muted"); g.lineWidth = 1; g.setLineDash(m.tone === "--bad" ? [5, 4] : m.faint ? [2, 3] : []);
    g.beginPath(); g.moveTo(left, Y(m.v)); g.lineTo(left + barsW, Y(m.v)); g.lineTo(labelX - 2, m.ly); g.stroke();
    g.setLineDash([]); g.fillStyle = colour(m.tone);
    let text = m.text;
    while (text.length > 6 && g.measureText(text).width > w - labelX - 2) text = text.slice(0, -2);
    g.fillText(text === m.text ? text : text.trimEnd() + ".", labelX, m.ly + 4);
    g.globalAlpha = 1;
  }
}
const standKey = s => s.label;
const standOf = s => (s.standoffIn !== undefined ? s.standoffIn : val(obj(R(), "stand")[standKey(s)], 0, -50, 200));
const badge = (kind, text) => `<span class="badge b-${kind}">${text}</span>`;
// An upright elevator with no arm cannot reach forward at all. Say that once instead of on every row.
const noReach = () => rc.e.arm === 0 && rc.e.tilt === 0;
function verdict(s) {
  const c = rc, e = c.e, h = MM.heightOf(s), full = MM.travel(c.H, c.n, e.overlap), tip = c.tipAt(c.n), need = standOf(s);
  const height = c.max !== null && h > c.max + 0.05 ? badge("bad", "above the height limit") : tip >= h - 0.05 ? badge("good", "height: reaches") : badge("bad", `height: short by ${f1(h - tip)} in`);
  // Where the carriage is when the tip is at this height. Matters only for a tilted elevator.
  const at = KM.clamp(MM.travelFor(e, h), 0, full), reach = MM.reachAt(e, at), over = c.ext === null ? 0 : need + c.bumper - c.ext;
  const forward = over > 0.05 ? badge("bad", `over the extension limit by ${f1(over)} in`) : noReach() ? "" : reach >= need - 0.05 ? badge("good", "forward: OK") : badge("warn", `needs ${f1(need - reach)} in more reach`);
  return height + (forward ? "<br>" + forward : "");
}
function targetsHtml() {
  const c = rc;
  if (!c.shapes.length) return `<p>No targets yet. Add your own above. The height table still shows how high each elevator gets.</p><p class="small" id="sh-noreach"></p>`;
  const row = (s, i) => {
    const stand = s.standoffIn !== undefined ? `${f1(s.standoffIn)} in` : `<input type="number" inputmode="decimal" step="any" id="sh-st-${i}" data-shst="${esc(standKey(s))}" value="${esc(obj(R(), "stand")[standKey(s)] ?? "")}" placeholder="0" aria-label="Standoff for ${esc(title(s))}, inches">`;
    return `<tr><td><b>${esc(title(s))}</b>${approx(s)}<br><span class="small muted">${f1(MM.heightOf(s))} in high</span></td><td>${stand}</td><td><span data-shv="${i}"></span></td></tr>`;
  };
  const table_ = rows => `<div class="scroll"><table class="sh-compact sh-targets"><thead><tr><th>Target</th><th>Standoff</th><th>This elevator</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  let last = null, rows = "", bars = "";
  c.listed.forEach((s, i) => {
    if (s.use === "climb") { bars += row(s, i); return; }
    if (c.tagged && s.use !== last) rows += `<tr><th colspan="3">${(USES.find(u => u[0] === s.use) || [0, "Other"])[1]}</th></tr>`;
    last = s.use;
    rows += row(s, i);
  });
  return `<p class="small">Looking at: <b>${ELEV[c.n - 1]}</b>, frame ${f1(c.H)} in${Number(R().n) ? "" : " (picked for you)"}.</p><p class="small" id="sh-noreach"></p>
    ${rows ? table_(rows) : "<p class='small'>No placing targets here. Add your own above.</p>"}
    ${bars ? `<details id="sh-bars" ${barsOpen ? "open" : ""}><summary>Bars and climbing</summary>${table_(bars)}</details>` : ""}
    <p class="small muted">Standoff is how far the target is past the outside of your bumper when the robot is as close as it can get. Extension is counted from the frame, so it adds ${f1(c.bumper)} in of bumper.</p><div id="sh-warn"></div>`;
}
function updateVerdicts() {
  const c = rc;
  document.querySelectorAll("[data-shv]").forEach(el => { el.innerHTML = verdict(c.listed[Number(el.dataset.shv)]); });
  updateWays();
  drawReach();
  const box = q("#sh-warn"); if (!box) return;
  const e = c.e, full = MM.travel(c.H, c.n, e.overlap), tip = c.tipAt(c.n), out = MM.reachAt(e, full) + c.bumper, low = MM.tipHeight(e, 0), warn = [];
  const more = Math.max(0, ...c.listed.filter(s => s.use !== "climb").map(s => standOf(s) - MM.reachAt(e, 0)));
  q("#sh-noreach").innerHTML = noReach() && more > 0.05 ? `This elevator does not reach forward yet: it needs up to ${f1(more)} in more reach. See <button type="button" class="chip" data-shgo="sh-takes">What it takes to reach</button>` : "";
  if (c.max !== null && tip > c.max + 0.05) warn.push(`All the way up, the tip is at ${f1(tip)} in. Stop it at ${f1(c.max)} in.`);
  if (c.ext !== null && out > c.ext + 0.05) warn.push(`All the way up, this sticks out ${f1(out)} in past the frame. The limit is ${f1(c.ext)} in.`);
  if (Math.max(low, e.bottom + c.H * Math.cos(e.tilt * Math.PI / 180)) > c.start + 0.05) warn.push(`All the way down, this is taller than the ${f1(c.start)} in starting limit.`);
  box.innerHTML = warn.map(t => `<p class="flag">${esc(t)}</p>`).join("");
}
// ---------- reaching: what it takes ----------
const waysInput = () => ({ h: MM.heightOf(rc.goal), stand: standOf(rc.goal), start: rc.start, bottom: rc.e.bottom, overlap: rc.e.overlap, tip: rc.e.tip, back: rc.e.setBack, length: rc.length, bumper: rc.bumper });
const sectionsText = n => (n === 1 ? "the carriage alone (1 moving section)" : `${n} moving sections`);
function updateWays() {
  const el = q("#sh-ways"); if (!el) return;
  if (!rc.goal) { el.innerHTML = "<p>Bars are not picked for you. Choose one from the list, or add your own target above.</p>"; return; }
  const c = rc, o = waysInput(), past = o.stand + o.bumper, a = MM.flatArm(o), t = MM.tilted(o);
  const limit = c.ext === null ? badge("plain", "no limit found") : past > c.ext + 0.05 ? badge("bad", `over the ${f1(c.ext)} in limit by ${f1(past - c.ext)} in`) : badge("good", `fine, limit ${f1(c.ext)} in`);
  let h = `<p class="small">${f1(o.h)} in high, ${f1(o.stand)} in past your bumper, starting ${f1(o.start)} in tall.</p>
    <p><b>Past the frame:</b> ${f1(past)} in (with ${f1(o.bumper)} in of bumper). ${limit}</p>`;
  if (c.max !== null && o.h > c.max + 0.05) h += `<p class="flag">This target is above the ${f1(c.max)} in height limit.</p>`;
  h += `<h4>Way 1: straight elevator with a flat arm</h4><ul><li>Arm: <b>${f1(a.arm)} in</b> long</li><li>Carriage travel: <b>${f1(a.travel)} in</b></li>
    <li>${a.n ? `Needs <b>${sectionsText(a.n)}</b> with a ${f1(a.frame)} in frame` : "<b>Even 4 moving sections is not enough</b> at this starting height"}</li></ul>`;
  if (a.tooLow) h += `<p class="small">This target is lower than the tip ever gets, so the arm would have to point down.</p>`;
  if (a.folds) h += `<p class="small">An arm this long has to fold or swing up to start inside the frame.</p>`;
  if (a.n) h += `<p><button type="button" class="btn ghost" data-shway="1">Use way 1</button></p>`;
  h += `<h4>Way 2: tilted elevator, no arm</h4>`;
  const b = t.best;
  h += b ? `<ul><li>Tilt: <b>${f1(b.tilt)} degrees</b> from straight up</li><li>Mounted <b>${f1(b.back)} in</b> behind the front bumper edge</li><li>Frame up to <b>${f1(b.frame)} in</b> long, carriage travel ${f1(b.travel)} in</li><li>Needs <b>${sectionsText(b.sections)}</b></li></ul>
      <p><button type="button" class="btn ghost" data-shway="2">Use way 2</button></p>`
    : `<p>No tilted elevator of up to 4 moving sections fits. ${Number.isFinite(t.fewest) ? `The best mount would need ${t.fewest} sections: starting inside the frame keeps the elevator too short.` : "There is not enough room behind it for any frame longer than the overlap."}</p>`;
  h += `<p class="small muted">A swinging arm with no elevator is a third way. <a href="sketcher.html">Draw it in the Sketcher</a>.</p>`;
  el.innerHTML = h;
}
function useWay(way) {
  const r = R(), o = waysInput(), round = v => Math.round(v * 1000) / 1000;
  if (way === 1) { const a = MM.flatArm(o); Object.assign(r, { tilt: 0, arm: round(a.arm), armAngle: 0, back: o.back, frame: "", n: a.n }); }
  else { const b = MM.tilted(o).best; Object.assign(r, { tilt: round(b.tilt), arm: 0, armAngle: 0, back: round(b.back), frame: b.frame, n: b.sections }); }
  r.goal = rc.goal.label;
  save();
  for (const k of ["tilt", "arm", "armAngle", "back", "frame", "n"]) q("#sh-shr-" + k).value = r[k];
  updateReach();
  toast(`Way ${way} is filled in. The tables below use it.`);
}
function updateFast() {
  const el = q("#sh-fast"); if (!el) return;
  const r = R(), c = rc, motor = MM.MOTORS.find(m => m.name === r.motor) || MM.MOTORS[0];
  const o = { motor, count: val(r.count, 2, 1, 4), gear: val(r.gear, 10, 1, 200), spoolD: val(r.spool, 1.75, 0.25, 12), weight: val(r.weight, 15, 0.5, 200), amps: val(r.amps, 40, 5, 200), eff: val(r.eff, 85, 10, 100) / 100, rig: r.rig === "cascade" ? c.n : 1, tilt: c.e.tilt };
  const m = MM.lift(o), full = MM.travel(c.H, c.n, c.e.overlap);
  const secs = d => { const t = m.time(d); return t === null ? "cannot" : t === 0 ? "already there" : `${(Math.round(t * 100) / 100).toFixed(2)} s`; };
  const rows = [["Top speed with this weight", m.ok ? `${f1(m.topSpeed)} in/s` : "cannot lift it"], ["Can hold at the current limit", `${f0(m.holdLb)} lb`], [`All the way up (${f1(full)} in of travel)`, secs(full)]];
  for (const s of c.listed.filter(x => x.use !== "climb")) { const d = MM.travelFor(c.e, MM.heightOf(s)); rows.push([`To ${esc(title(s))}`, d > full + 0.05 ? "out of reach" : secs(d)]); }
  el.innerHTML = `<p class="small">For the ${ELEV[c.n - 1].toLowerCase()} elevator.</p>${m.ok ? "" : `<p class="flag">This cannot lift ${f1(o.weight)} lb. Use more reduction, more motors or a higher current limit.</p>`}<div class="scroll"><table class="sh-compact"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join("")}</tbody></table></div>
    <p class="small muted">Times are best case: a real elevator must slow down at the top. The weight that can be held ignores any counterbalance spring.</p>`;
}
function updateReach(keepTargets) {
  rc = reachSetup();
  if (!q("#sh-table")) return;
  q("#sh-table").innerHTML = heightTable();
  drawHeights();
  if (!keepTargets) q("#sh-targets").innerHTML = targetsHtml();
  updateVerdicts();
  updateFast();
}

// ---------- reaching: side view ----------
// Where the drawing puts things, in inches along the field. The robot's front bumper face is `stand` short of the target.
function reachScene() {
  const c = rc, t = c.goal, own = !t || t.own, cx = own ? 0 : MM.centreX(t);
  const solids = own || !t.group ? [] : F.shapes.filter(s => s.group === t.group && s !== t && KM.isSolid(s));
  const stand = t ? standOf(t) : 0;
  const dir = own ? 1 : MM.robotSide(solids, cx, stand, c.length, c.bumper, F.length);
  return { t, own, cx, solids, stand, dir, face: cx - dir * stand };
}
function drawReach() {
  const cv = q("#sh-rside"); if (!cv || !cv.clientWidth) return;
  const c = rc, e = c.e, { t, own, cx, solids, stand, dir, face } = reachScene();
  const h = t ? MM.heightOf(t) : null, full = MM.travel(c.H, c.n, e.overlap), travel = t ? KM.clamp(MM.travelFor(e, h), 0, full) : full;
  const tilt = e.tilt * Math.PI / 180, aim = e.armAngle * Math.PI / 180, carriage = KM.CARRIAGE;
  // A point on the elevator `along` inches up its axis, and the tip for a given carriage travel.
  const on = along => ({ x: face + dir * (-e.setBack + Math.sin(tilt) * along), y: e.bottom + Math.cos(tilt) * along });
  const pivot = s => on(s + carriage + e.tip);
  const tipOf = s => { const p = pivot(s); return { x: p.x + dir * e.arm * Math.cos(aim), y: p.y + e.arm * Math.sin(aim) }; };
  const tip = tipOf(travel), rear = face - dir * (c.length + 2 * c.bumper);
  const limitX = c.ext === null ? null : face + dir * (c.ext - c.bumper);
  const others = c.shapes.filter(s => s !== t && s.use === "place" && (s.own ? own : !own && s.group === t.group))
    .map(s => ({ s, x: s.own ? face + dir * standOf(s) : MM.centreX(s), y: MM.heightOf(s) }));
  const xs = [rear, face, tip.x, on(c.H).x, on(travel + c.H).x, tipOf(0).x, t ? face + dir * stand : face, limitX ?? face];
  const x0 = Math.min(...xs) - 9, x1 = Math.max(...xs) + 9;
  const y1 = Math.max(c.start, c.max || 0, h || 0, tip.y, on(travel + c.H).y, ...others.map(o => o.y)) + 9;
  const scale = Math.min(cv.clientWidth / (x1 - x0), 380 / y1), { g, w, h: ch } = setup(cv, Math.ceil(y1 * scale) + 18);
  const ox = (w - (x1 - x0) * scale) / 2, X = x => ox + (x - x0) * scale, Y = y => ch - 16 - y * scale;
  const line = (a, b, tone, width, dash = []) => { g.strokeStyle = colour(tone); g.lineWidth = width; g.setLineDash(dash); g.beginPath(); g.moveTo(X(a.x), Y(a.y)); g.lineTo(X(b.x), Y(b.y)); g.stroke(); g.setLineDash([]); };
  const box = (a, b) => [Math.min(X(a.x), X(b.x)), Math.min(Y(a.y), Y(b.y)), Math.abs(X(b.x) - X(a.x)), Math.abs(Y(b.y) - Y(a.y))];
  const used = [];
  // Text with a halo, kept inside the canvas, and dropped if it would sit on another label.
  const text = (str, x, y, tone, align = "left", must = true) => {
    const wd = g.measureText(str).width, lx = KM.clamp(align === "right" ? x - wd : align === "center" ? x - wd / 2 : x, 2, Math.max(2, w - wd - 2));
    let ly = KM.clamp(y, 10, ch - 3);
    const hit = v => used.some(u => lx < u[0] + u[2] && lx + wd > u[0] && Math.abs(v - u[1]) < 13);
    if (hit(ly)) { if (!must) return; for (const d of [14, -14, 28, -28, 42]) if (!hit(ly + d) && ly + d > 9 && ly + d < ch - 2) { ly += d; break; } }
    used.push([lx, ly, wd]);
    g.textAlign = "left"; g.lineJoin = "round"; g.strokeStyle = colour("--panel"); g.lineWidth = 3; g.strokeText(str, lx, ly); g.fillStyle = colour(tone); g.fillText(str, lx, ly);
  };
  line({ x: x0 - 500, y: 0 }, { x: x1 + 500, y: 0 }, "--muted", 2);
  g.lineWidth = 1; g.fillStyle = colour("--soft"); g.strokeStyle = colour("--muted");
  for (const s of solids) { const p = KM.shapePoly(s); g.beginPath(); p.forEach((v, i) => g[i ? "lineTo" : "moveTo"](X(v.x), Y(v.y))); if (p.length > 2) g.closePath(); g.fill(); g.stroke(); }
  // Starting box, over the frame.
  const front = face - dir * c.bumper, back = rear + dir * c.bumper;
  g.setLineDash([4, 4]); g.strokeStyle = colour("--muted"); g.strokeRect(...box({ x: back, y: 0 }, { x: front, y: c.start })); g.setLineDash([]);
  // Frame and bumpers.
  g.fillStyle = colour("--soft"); g.strokeStyle = colour("--ink"); g.lineWidth = 1.5;
  const frameBox = box({ x: back, y: 1.5 }, { x: front, y: 7.5 }); g.fillRect(...frameBox); g.strokeRect(...frameBox);
  const lo = F.limits.bumpLo ?? 2.5;
  g.fillStyle = colour("--brand");
  for (const [a, b] of [[front, face], [rear, back]]) g.fillRect(...box({ x: a, y: lo }, { x: b, y: lo + 3.25 }));
  // Fixed frame, then each moving section a little thinner, then the carriage.
  const wide = i => Math.max(2.5, (3.6 - i * 0.6) * scale);
  g.lineCap = "butt";
  for (let i = 0; i <= c.n - 1; i++) { const off = c.n > 1 ? travel * i / c.n : 0; line(on(off), on(off + c.H), i % 2 ? "--accent" : "--brand", wide(i)); }
  line(on(travel), on(travel + carriage), "--ink", wide(0) + 2);
  line(on(travel + carriage), pivot(travel), "--ink", 2);
  const p = pivot(travel);
  if (e.arm > 0) { g.lineCap = "round"; line(p, tip, "--ink", Math.max(3, 1.6 * scale)); g.fillStyle = colour("--ink"); g.beginPath(); g.arc(X(p.x), Y(p.y), 3.5, 0, 7); g.fill(); }
  // Outline of the elevator all the way down: how tall and how far forward it is at the start.
  const topDown = Math.max(c.H, carriage + e.tip), half = wide(0) / 2 + 3, nx = dir * Math.cos(tilt), ny = -Math.sin(tilt);
  const corners = [[0, -1], [topDown, -1], [topDown, 1], [0, 1]].map(([along, k]) => { const v = on(along); return [X(v.x) + k * half * nx, Y(v.y) - k * half * ny]; });
  g.strokeStyle = colour("--ink"); g.lineWidth = 1; g.globalAlpha = 0.7; g.setLineDash([2, 3]); g.beginPath(); corners.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.closePath(); g.stroke(); g.setLineDash([]);
  const gp = pivot(0); g.beginPath(); g.arc(X(gp.x), Y(gp.y), 4, 0, 7); g.stroke(); g.globalAlpha = 1;
  // Limits.
  if (c.max !== null) { line({ x: x0 - 500, y: c.max }, { x: x1 + 500, y: c.max }, "--bad", 1.5, [7, 5]); text(`height limit ${f1(c.max)}`, dir > 0 ? 2 : w - 2, Y(c.max) - 4, "--bad", dir > 0 ? "left" : "right"); }
  if (limitX !== null) { line({ x: limitX, y: 0 }, { x: limitX, y: y1 }, "--bad", 1.5, [3, 4]); text(`extension limit ${f1(c.ext)}`, X(limitX) + (dir > 0 ? 3 : -3), 11, "--bad", dir > 0 ? "left" : "right"); }
  text(`start box ${f1(c.start)}`, X(rear) + dir * 2, Y(c.start) - 4, "--muted", dir > 0 ? "left" : "right");
  // Targets.
  g.globalAlpha = 0.55;
  for (const o of others) { g.strokeStyle = colour("--muted"); g.lineWidth = 1.5; g.beginPath(); g.arc(X(o.x), Y(o.y), 4, 0, 7); g.stroke(); }
  g.globalAlpha = 1;
  const gap = t ? Math.hypot(tip.x - cx, tip.y - h) : 0, onIt = !t || gap <= 1;
  if (t) {
    const m = { x: X(cx), y: Y(h) };
    if (!onIt) line(tip, { x: cx, y: h }, "--warn", 2, [5, 3]);
    g.strokeStyle = colour("--ink"); g.lineWidth = 2; g.beginPath(); g.arc(m.x, m.y, 7, 0, 7); g.moveTo(m.x - 11, m.y); g.lineTo(m.x + 11, m.y); g.moveTo(m.x, m.y - 11); g.lineTo(m.x, m.y + 11); g.stroke();
  }
  g.fillStyle = colour(t ? (onIt ? "--good" : "--warn") : "--accent"); g.beginPath(); g.arc(X(tip.x), Y(tip.y), 5, 0, 7); g.fill();
  if (t) {
    let name = title(t); if (name.length > 24) name = name.slice(0, 23).trimEnd() + ".";
    text(`${name}, ${f1(h)} in`, X(cx) + dir * 10, Y(h) - 16, "--ink", dir > 0 ? "left" : "right");
    if (!onIt) text(`${f1(gap)} in gap`, X((tip.x + cx) / 2), Y((tip.y + h) / 2) + 16, "--warn", "center");
  }
  for (const o of others) text(title(o.s), X(o.x) + dir * 7, Y(o.y) - 6, "--muted", dir > 0 ? "left" : "right", false);
  reachSentence(t, h, travel, full, tip, stand, dir, face);
}
function reachSentence(t, h, travel, full, tip, stand, dir, face) {
  const c = rc, el = q("#sh-rs"), past = dir * (tip.x - face);
  const say = (tone, str) => { el.className = "sh-result b-" + tone; el.textContent = str; };
  if (!t) return say("plain", `No target picked. All the way up, the tip is ${f1(tip.y)} in high and ${past < 0 ? `${f1(-past)} in behind` : `${f1(past)} in past`} the outside of your bumper.`);
  const bad = [], over = c.ext === null ? 0 : stand + c.bumper - c.ext;
  if (c.max !== null && h > c.max + 0.05) bad.push(`above the height limit by ${f1(h - c.max)} in`);
  if (h - tip.y > 0.05 && travel >= full - 0.001) bad.push(`short in height by ${f1(h - tip.y)} in`);
  if (tip.y - h > 0.05 && travel <= 0.001) bad.push(`the tip cannot get that low, by ${f1(tip.y - h)} in`);
  // Reach is judged with the carriage as near the right height as it gets.
  if (stand - past > 0.05) bad.push(`needs ${f1(stand - past)} in more reach`);
  if (over > 0.05) bad.push(`over the extension limit by ${f1(over)} in`);
  if (bad.length) { const s = bad.join("; "); return say("bad", `Not yet: ${s}.`); }
  if (past - stand > 1) return say("warn", `Reaches it from farther back: this close, the tip goes ${f1(past - stand)} in past it.`);
  say("good", "Reaches it.");
}

// ---------- the hand-off to the Sketcher ----------
function handOff(kind) {
  cur = launchSetup(); rc = reachSetup();
  const hosted = INDEX.some(i => i.key === KEY && !i.pending) && F.shapes.length > 0;
  let target, inputs, piece;
  if (kind === "reach") {
    const t = rc.goal;
    if (!t) { toast("Pick a target under What it takes to reach first."); return; }
    const e = rc.e, at = reachScene();
    target = { label: t.label, ...(t.own || !hosted ? { shape: {} } : {}) };
    inputs = { h: MM.heightOf(t), stand: at.stand, start: rc.start, max: rc.max, ext: rc.ext, frame: rc.H, bottom: e.bottom, overlap: e.overlap, tip: e.tip, tilt: e.tilt, arm: e.arm, armAngle: e.armAngle, back: e.setBack, n: rc.n, length: rc.length, dir: at.dir };
    const first = cur.bits[0];
    piece = first ? { name: first.name, d: first.d, weight: first.weight } : { name: "Ball", d: 6, weight: 0.5 };
  } else {
    const c = cur, s = shotNow(c);
    target = { label: c.t.label, ...(c.custom || !hosted ? { shape: c.t } : {}) };
    inputs = { rel: c.cfg.y0, angle: s.angle, speed: s.speed, dist: s.dist, dir: c.dir, drag: c.drag, length: rc.length, skip: c.skipped.map(x => x.label), pass: c.cfg.pass || null };
    piece = { name: c.piece.name, d: c.piece.d, weight: c.piece.weight, flat: !!c.piece.flat };
  }
  const h = { v: 1, kind, packKey: KEY, year: PACK.year, game: PACK.game, target, piece, inputs };
  try { localStorage.setItem("kickoff.handoff", JSON.stringify(h)); }
  catch (e) { toast("This browser is not keeping data, so the numbers cannot be passed to the Sketcher."); return; }
  location.href = "sketcher.html#hub";
}
const handButton = kind => `<p><button type="button" class="btn" data-shhand="${kind}">Draw this robot in the Sketcher</button></p>`;

// ---------- the tab ----------
function view() {
  F = field();
  cur = launchSetup();
  gen++; cmpGen++;
  rc = reachSetup();
  mapCache = null;
  const bare = PACK.pending || !F.shapes.length;
  main.innerHTML = `<div class="row sh"><button type="button" class="btn ghost sm" data-shgo="sh-launch">Launching</button><button type="button" class="btn ghost sm" data-shgo="sh-reach">Reaching</button></div>
    ${bare ? `<p class="sh-result b-warn">No field sizes for this game yet. Type them in from the manual.</p>` : ""}
    <div class="sh">${launchHtml()}</div><div class="sh">${reachHtml()}</div>`;
  updateShot();
  updateWheel();
  updateReach();
  later("map", 30, drawMap);
  later("best", 60, refresh);
}
const redraw = () => { if (cur && q("#sh-side")) { updateShot(); drawMap(); drawHeights(); drawReach(); } };

function change(e) {
  const el = e.target, d = el.dataset;
  if (d.shl) {
    const l = L(), k = d.shl;
    l[k] = el.type === "checkbox" ? el.checked : el.value;
    if (k === "angle" || k === "speed") l.typed = true;
    if (k === "target" || k === "piece") delete l.dir;
    if (SEEDERS.includes(k)) delete l.seeded;
    if (k === "cmpGame") delete l.cmpTarget;
    save();
    if (["target", "piece", "kind", "shape"].includes(k) || (k === "dir" && cur.custom)) return keepScroll(view);
    if (k === "cmpGame" || k === "cmpTarget") return void updateCompare();
    later("launch", el.tagName === "SELECT" || el.type === "checkbox" ? 0 : 250, () => {
      cur = launchSetup();
      for (const id of ["angle", "speed"]) { const box = q("#sh-shl-" + id); if (box && box !== document.activeElement) box.value = shotNow(cur)[id]; }
      updateShot();
      later("map", 150, drawMap);
      if (!["angle", "speed", "wheel", "rpm", "share", "map"].includes(k)) later("best", 400, refresh);
    });
  } else if (d.shr) {
    R()[d.shr] = el.value; save();
    if (d.shr === "max") later("best", 400, refresh);
    later("reach", el.tagName === "SELECT" ? 0 : 250, () => updateReach());
  } else if (d.shst !== undefined) {
    obj(R(), "stand")[d.shst] = el.value; save();
    updateVerdicts();
  }
}
document.addEventListener("input", e => { if (e.target.tagName === "INPUT" && e.target.type === "number") change(e); });
document.addEventListener("change", e => { if (e.target.tagName === "SELECT" || e.target.type === "checkbox") change(e); });
document.addEventListener("click", e => {
  if (e.target.id === "sh-map") return tapMap(e);
  const el = e.target.closest("[data-shuse], [data-shgo], [data-shway], [data-shadd], [data-shdel], [data-shhand]");
  if (!el) return;
  if (el.dataset.shhand) return handOff(el.dataset.shhand);
  if (el.hasAttribute("data-shadd")) return addOwn();
  if (el.dataset.shdel !== undefined) { R().own = ownList().filter((_, i) => i !== Number(el.dataset.shdel)); save(); return keepScroll(view); }
  if (el.dataset.shway) return useWay(Number(el.dataset.shway));
  if (el.dataset.shgo) return document.getElementById(el.dataset.shgo)?.scrollIntoView({ block: "start" });
  const [angle, speed] = el.dataset.shuse.split(":").map(Number);
  setShot({ angle, speed });
  q("#sh-side").scrollIntoView({ block: "center" });
});
document.addEventListener("toggle", e => { if (e.target.id === "sh-motor") motorOpen = e.target.open; if (e.target.id === "sh-bars") barsOpen = e.target.open; }, true);
let lastWidth = window.innerWidth;
window.addEventListener("resize", () => { if (window.innerWidth !== lastWidth) { lastWidth = window.innerWidth; later("resize", 200, redraw); } });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);
return view;
})();
