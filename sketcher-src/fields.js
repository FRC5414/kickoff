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
if (typeof module !== 'undefined') module.exports = { FIELDS, EXAMPLES };
