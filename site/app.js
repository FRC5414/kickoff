"use strict";
// Pearadox Kickoff Hub. Everything about a game comes from packs/<key>.json and packs/<key>.rules.json,
// listed in packs/index.json. Adding a game needs no change here.
// Everything a visitor types is kept in this browser's localStorage only.

const TABS = [["overview", "Overview"], ["worksheet", "Worksheet"], ["rules", "Rules"], ["score", "Score calculator"], ["shots", "Shots and reach"],
  ["robots", "Robots"], ["past", "Past games"], ["quiz", "Quiz"]];

const BUILDS = [
  { id: "kitbot", name: "KitBot", date: "Driving by Jan 16", tier: "basic", note: "The kit of parts robot." },
  { id: "mvr", name: "MVR", date: "Done or dropped by Jan 20", tier: "basic", note: "Minimum viable robot: the fastest thing that scores and runs autos." },
  { id: "everybot", name: "EveryBot", date: "Starts about Jan 19, driving by Feb 15", tier: "basic", note: "Low resource build from public plans." },
  { id: "pearallel", name: "Pearallel", date: "Largely assembled Feb 15", tier: "good", note: "Inspired by Robot in 3 Days designs. A simpler robot, built in parallel." },
  { id: "alpha", name: "Alpha", date: "Assembled Feb 20", tier: "good", note: "Intended robot for the first competition." },
  { id: "beta", name: "Beta", date: "Assembled Mar 28", tier: "good", note: "Later competitions." },
];

const STORE = "pearadox-kickoff-v1";
const $ = (s, el = document) => el.querySelector(s);
const main = $("#main");
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = v => (Math.round(v * 10) / 10).toLocaleString("en-US");

let INDEX = [], PACK = null, KEY = null, WORKSHEET = null;
const packCache = {}, rulesCache = {};

// ---------- saved state (this browser only) ----------
const blank = () => ({ v: 1, updatedAt: 0, key: null, calc: {}, robots: {}, work: {}, quiz: {}, shots: {} });
// Older saved files can hold fields this site no longer has. Drop them.
function tidy(data) {
  const s = Object.assign(blank(), data);
  for (const game of Object.values(s.robots || {})) for (const col of Object.values(game || {})) if (col) delete col.staff;
  return s;
}
let S = blank();
try { const raw = JSON.parse(localStorage.getItem(STORE)); if (raw && raw.v === 1) S = tidy(raw); } catch (e) { /* storage may be missing */ }
let warned = false;
function save() {
  S.updatedAt = Date.now();
  try { localStorage.setItem(STORE, JSON.stringify(S)); }
  catch (e) { if (!warned) { warned = true; toast("This browser is not keeping your work. Use My saved work to save a file."); } }
}

// ---------- loading ----------
async function getJSON(path) {
  const r = await fetch(path, { cache: "no-cache" });
  if (!r.ok) throw new Error(path + " returned " + r.status);
  return r.json();
}
const loadPack = key => packCache[key] || (packCache[key] = getJSON("packs/" + key + ".json").catch(e => { delete packCache[key]; throw e; }));
const loadRules = key => rulesCache[key] || (rulesCache[key] = (INDEX.find(i => i.key === key)?.hasRules ? getJSON("packs/" + key + ".rules.json") : Promise.resolve([])).catch(() => { delete rulesCache[key]; return []; }));

async function selectGame(key) {
  KEY = key;
  $("#year").value = key;
  PACK = await loadPack(key);
  loadRules(key);
  closeDrawer();
  render();
}

async function start() {
  try {
    [INDEX, WORKSHEET] = await Promise.all([getJSON("packs/index.json"), getJSON("worksheet.json")]);
    INDEX.forEach(i => { i.key = i.key || String(i.year); });
    if (!INDEX.length) throw new Error("the pack list is empty");
    $("#year").innerHTML = INDEX.map(i => `<option value="${esc(i.key)}">${esc(i.year)} ${esc(i.game)}${i.lite && !i.pending ? " (summary)" : ""}</option>`).join("");
    // A newly added newest game wins over the remembered one, so kickoff day needs no clicks.
    const newest = INDEX[0].key;
    const first = S.key && INDEX.some(i => i.key === S.key) && S.newestSeen === newest ? S.key : newest;
    S.newestSeen = newest;
    await selectGame(first);
  } catch (e) {
    main.innerHTML = `<div class="panel"><h2>The game packs did not load</h2><p>Reload the page. If it keeps happening, tell a mentor: ${esc(e.message)}.</p></div>`;
  }
}
$("#year").addEventListener("change", e => { S.key = e.target.value; save(); selectGame(e.target.value).catch(err => toast("Could not load that game: " + err.message)); });

// ---------- navigation ----------
const tab = () => { const h = location.hash.slice(1); return TABS.some(t => t[0] === h) ? h : "overview"; };
window.addEventListener("hashchange", () => { closeDrawer(); render(); window.scrollTo(0, 0); });
function renderTabs() {
  const strip = $("#tabs");
  strip.innerHTML = TABS.map(([id, name]) => `<button type="button" data-tab="${id}" ${id === tab() ? 'aria-current="page"' : ""}>${name}</button>`).join("");
  const on = $("[aria-current]", strip);
  if (on) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
}
function render() {
  renderTabs();
  document.body.classList.remove("printing");
  if (!PACK) return;
  ({ overview: vOverview, worksheet: vWorksheet, rules: vRules, score: vScore, shots: vShots, robots: vRobots, past: vPast, quiz: vQuiz })[tab()]();
}

// ---------- small pieces ----------
const chip = r => r ? `<button type="button" class="chip" data-rule="${esc(r)}">${esc(r)}</button>` : "";
const chips = list => (list || []).map(chip).join("");
const panel = (title, body, cls = "") => `<section class="panel ${cls}">${title ? `<h2>${esc(title)}</h2>` : ""}${body}</section>`;
const table = (head, rows, cls = "") => `<div class="scroll"><table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const known = (v, unit = "") => v === null || v === undefined || v === "" ? "Not stated" : esc(v) + unit;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 3500); }
function modal(title, html) { $("#modal-title").textContent = title; $("#modal-body").innerHTML = html; $("#modal").hidden = false; }
const closeModal = () => { $("#modal").hidden = true; };

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied"); }
  catch (e) { modal("Copy this text", `<p>Select everything in the box and copy it.</p><textarea id="copybox" rows="12" readonly></textarea>`); $("#copybox").value = text; $("#copybox").select(); }
}
function saveFile(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type: type + ";charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 9000);
  toast("Saving " + filename);
}

// ---------- rules drawer and search ----------
function findRule(rules, ref) {
  const r = String(ref).trim().toLowerCase();
  let hit = rules.find(x => x.id.toLowerCase() === r);
  if (hit) return [hit];
  const base = r.replace(/^(section\s+)/, "").replace(/^([a-z]\d{3})[.\s-].*$/, "$1");
  hit = rules.find(x => x.id.toLowerCase() === base);
  return hit ? [hit] : [];
}
async function openRule(ref) {
  const key = KEY;
  const d = $("#drawer"), body = $("#drawer-body");
  $("#drawer-title").textContent = ref;
  body.textContent = "Loading...";
  d.hidden = false;
  $("[data-close]", d).focus();
  const rules = await loadRules(key);
  let found = findRule(rules, ref), note = "";
  if (!found.length) {
    const re = new RegExp(String(ref).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\d])", "i");
    found = rules.filter(x => re.test(x.title + " " + x.text)).slice(0, 6);
    note = found.length ? `${ref} has no entry of its own. These entries mention it:` : (rules.length ? `${ref} is not in the search text. Look it up in the manual (tables and figures often are only there).` : "This game has no rule text loaded.");
    if (!found.length && /^\d+(\.\d+)+$/.test(ref)) {
      const parent = findRule(rules, ref.replace(/\.\d+$/, ""));
      if (parent.length) { found = parent; note = `Showing the parent section of ${ref}:`; }
    }
  }
  body.innerHTML = (note ? `<p class="muted">${esc(note)}</p>` : "") + found.map(x => `<h3>${esc(x.id)} ${esc(x.title !== x.id ? x.title : "")}</h3><p class="muted small">${x.section ? "Section " + esc(x.section) : ""}${x.page ? ", page " + esc(x.page) : ""}</p><div>${esc(x.text)}</div>`).join("<hr>");
  body.scrollTop = 0;
}
function closeDrawer() { $("#drawer").hidden = true; }

function searchRules(rules, query) {
  const q = query.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const r of rules) {
    const id = r.id.toLowerCase(), title = (r.title || "").toLowerCase(), text = (r.text || "").toLowerCase();
    let score = 0, matched = 0;
    for (const w of words) {
      const inText = text.split(w).length - 1;
      if (id === w) score += 100; else if (id.startsWith(w)) score += 20;
      if (title.includes(w)) score += 10;
      score += Math.min(inText, 5);
      if (inText || title.includes(w) || id.includes(w)) matched++;
    }
    if (matched < words.length) continue;
    if (text.includes(q)) score += 15;
    out.push({ r, score: score + matched * 12 });
  }
  return out.sort((a, b) => b.score - a.score).map(x => x.r);
}
function snippet(r, words) {
  const text = r.text || "", low = text.toLowerCase();
  let at = -1;
  for (const w of words) { const i = low.indexOf(w); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const from = Math.max(0, at - 60);
  let s = esc((from ? "..." : "") + text.slice(from, from + 220) + (text.length > from + 220 ? "..." : ""));
  const pat = words.map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter(Boolean).join("|");
  if (pat) s = s.replace(new RegExp("(" + pat + ")(?![^&;]{0,5};)", "gi"), "<mark>$1</mark>");
  return s;
}

let query = "";
async function vRules() {
  main.innerHTML = panel("Search the manual", `<input type="search" id="search" placeholder="Try: bumper height, pin, G407" aria-label="Search the rules" value="${esc(query)}"><p class="muted small" id="count"></p><div id="hits"></div>`);
  const key = KEY;
  const rules = await loadRules(key);
  if (tab() !== "rules" || key !== KEY || !$("#search")) return;
  const run = () => {
    query = $("#search").value;
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = searchRules(rules, query);
    $("#count").textContent = !rules.length ? "This game has no rule text loaded." : !words.length ? rules.length + " entries from the manual. Type to search." : hits.length + " matches" + (hits.length > 40 ? ", showing the best 40" : "");
    $("#hits").innerHTML = hits.slice(0, 40).map(r => `<div class="hit"><button type="button" data-rule="${esc(r.id)}"><b>${esc(r.id)}</b> ${esc(r.title !== r.id ? r.title : "")}<br><span class="small muted">${snippet(r, words)}</span></button></div>`).join("");
  };
  $("#search").addEventListener("input", run);
  run();
}

// ---------- overview ----------
function vOverview() {
  const p = PACK, rr = p.robotRules || {}, periods = p.match?.periods || [];
  if (p.pending) { main.innerHTML = panel(`${p.year} ${p.game}`, `<p>${esc(p.summary)}</p><p class="row"><a class="btn" href="#rules">Search the rules</a><a class="btn ghost" href="#worksheet">Start the worksheet</a></p><p class="muted small">Reload this page later for the full pack. The manual wins every disagreement.</p>`); return; }
  let h = panel(`${p.year} ${p.game}`, `<p>${esc(p.summary)}</p><p class="muted small">${p.manualVersion ? "Manual version: " + esc(p.manualVersion) + ". " : ""}This page is a study aid. The manual wins every disagreement.</p>`);
  h += panel("Match timeline", `<div class="timeline">${periods.map(x => `<div data-flex="${Number(x.seconds) || 1}" title="${esc(x.name)}, ${esc(x.seconds)} s">${esc(x.seconds)}s</div>`).join("")}</div>`
    + table(["Period", "Seconds", "Notes", "Rules"], periods.map(x => [esc(x.name), esc(x.seconds), esc(x.notes), chips(x.rules)]))
    + (p.match?.totalSeconds ? `<p class="small muted">Total: ${esc(p.match.totalSeconds)} seconds</p>` : ""));
  h += panel("How you score", table(["Action", "When", "Points", "Notes", "Rules"], (p.scoring || []).map(s => [esc(s.action), esc(s.period), `<b>${esc(s.points)}</b> per ${esc(s.per)}`, esc(s.notes) + (s.cap ? ` Limit: ${esc(s.cap)}.` : ""), chips(s.rules)])));
  h += `<div class="grid2">`;
  h += panel("Game pieces", (p.gamePieces || []).map(g => `<h3>${esc(g.name)}</h3><p>${known(g.shape)}. ${known(g.dimensions)}. Weight: ${known(g.weightLb, " lb")}.</p><ul><li>Total on hand: ${known(g.totalAvailable)}</li><li>Preload: ${known(g.preload)}</li><li>Most you can hold: ${known(g.possessionLimit)}</li>${(g.startLocations || []).map(l => `<li>Starts: ${esc(l.count)} at ${esc(l.where)}</li>`).join("")}</ul>${g.notes ? `<p>${esc(g.notes)}</p>` : ""}<p>${chips(g.rules)}</p>`).join("") || "<p>None listed.</p>");
  h += panel("Robot limits", `<div class="stats">${[["Max weight", rr.weightLb, "lb"], ["Frame perimeter", rr.perimeterIn, "in"], ["Start height", rr.startHeightIn, "in"], ["Max height", rr.maxHeightIn, "in"], ["Extension", rr.extensionIn, "in"]].map(([n, v, u]) => `<div class="stat">${n}<b>${v === null || v === undefined ? "?" : esc(v)}</b><span class="small muted">${v === null || v === undefined ? "not stated" : u}</span></div>`).join("")}</div><ul>${rr.extensionNotes ? `<li><b>Extension:</b> ${esc(rr.extensionNotes)}</li>` : ""}${rr.bumpers ? `<li><b>Bumpers:</b> ${esc(rr.bumpers)}</li>` : ""}${rr.motors ? `<li><b>Motors:</b> ${esc(rr.motors)}</li>` : ""}${(rr.other || []).map(o => `<li>${chip(o.rule)} ${esc(o.summary)}</li>`).join("")}</ul><p>${chips(rr.rules)}</p>`);
  h += panel("Ranking points", (p.rankingPoints || []).map(r => `<h4>${esc(r.name)}${r.value ? ` (+${esc(r.value)})` : ""}</h4><p>${esc(r.condition)} ${r.notes ? `<span class="muted">${esc(r.notes)}</span>` : ""} ${chips(r.rules)}</p>`).join("") + ((p.tiebreakers || []).length ? `<h4>Tiebreakers, in order</h4><ol>${p.tiebreakers.map(t => `<li>${esc(t)}</li>`).join("")}</ol>` : "") + (p.playoffNotes ? `<p><b>Playoffs:</b> ${esc(p.playoffNotes)}</p>` : ""));
  h += panel("Gotchas", `<ul>${(p.gotchas || []).map(g => `<li>${chip(g.rule)} ${esc(g.summary)}</li>`).join("") || "<li>None listed.</li>"}</ul>`);
  h += panel("Open questions", `<ul>${(p.openQuestions || []).map(q => `<li>${esc(q.question)} ${chips(q.rules)}</li>`).join("") || "<li>None listed.</li>"}</ul>`);
  h += panel("What to simulate or prototype first", `<ol>${(p.simulate || []).map(s => `<li><b>${esc(s.what)}</b>: ${esc(s.why)}<br><span class="muted">How: ${esc(s.how)}${(s.inputs || []).length ? ". Numbers needed: " + esc(s.inputs.join(", ")) : ""}</span></li>`).join("") || "<li>None listed.</li>"}</ol>`);
  main.innerHTML = h + "</div>";
  // Set from script, because the security policy does not allow style attributes.
  main.querySelectorAll("[data-flex]").forEach(el => { el.style.flexGrow = el.dataset.flex; });
}

// ---------- worksheet ----------
let revealed = {};
const answerMap = () => Object.fromEntries((PACK.worksheet || []).map(a => [a.id, a]));
const confBadge = c => c === "low" ? `<span class="badge b-bad">Low confidence, check this</span>` : c === "medium" ? `<span class="badge b-warn">Medium confidence</span>` : `<span class="badge b-good">High confidence</span>`;
const noPack = what => panel(what, PACK.pending ? `<p>The ${esc(PACK.year)} study pack is still being written. Rule search works now. Reload later.</p>` : `<p>This game is a summary pack, so it has no ${what.toLowerCase()}. Pick a full game pack at the top.</p>`);
function vWorksheet() {
  const ans = answerMap();
  if (!Object.keys(ans).length && !PACK.pending) { main.innerHTML = noPack("Worksheet"); return; }
  const work = S.work[KEY] || {};
  const open = id => revealed[KEY + id];
  let h = panel("Worksheet", `<p>Try each question first. Write your answer, then reveal the key and check the rule it names. The key can be wrong.</p>${PACK.pending ? "<p><b>The answer key is not ready yet.</b> Your answers are saved, so start now.</p>" : ""}
    <p class="row noprint">${PACK.pending ? "" : `<button type="button" class="btn ghost" data-act="reveal-all">Reveal all</button><button type="button" class="btn ghost" data-act="hide-all">Hide all</button>`}<button type="button" class="btn ghost" data-act="ws-blank">Print blank worksheet</button>${PACK.pending ? "" : `<button type="button" class="btn ghost" data-act="ws-key">Print answer key</button>`}</p>`);
  for (const sec of WORKSHEET.sections) {
    h += panel(sec.title, sec.questions.map((q, i) => {
      const a = ans[q.id];
      return `<div class="q"><p><b>${i + 1}.</b> ${esc(q.q)}</p><textarea rows="2" id="w-${esc(q.id)}" data-work="${esc(q.id)}" placeholder="Your answer" aria-label="Your answer to question ${i + 1}">${esc(work[q.id])}</textarea>
      ${!a ? "" : open(q.id) ? `<div class="answer"><p>${esc(a.answer)}</p><p>${confBadge(a.confidence)} ${chips(a.rules)}</p>${a.verify ? `<p class="small muted">Verify: ${esc(a.verify)}</p>` : ""}</div>` : `<p class="noprint"><button type="button" class="btn ghost sm" data-reveal="${esc(q.id)}">Reveal answer</button></p>`}</div>`;
    }).join(""));
  }
  main.innerHTML = h;
}
// Builds a print-only copy of the worksheet and opens the print dialog.
function printWorksheet(withKey) {
  const ans = answerMap();
  const body = WORKSHEET.sections.map(s => `<h2>${esc(s.title)}</h2><ol>${s.questions.map(q => {
    const a = ans[q.id];
    return `<li><p>${esc(q.q)}</p>${withKey && a ? `<p><i>${esc(a.answer)}</i><br><small>Rules: ${esc((a.rules || []).join(", ") || "none")}. Confidence: ${esc(a.confidence)}${a.confidence === "low" ? " (CHECK THIS)" : ""}. ${a.verify ? "Verify: " + esc(a.verify) : ""}</small></p>` : `<div class="lines"></div>`}</li>`;
  }).join("")}</ol>`).join("");
  $("#printout").innerHTML = `<h1>${esc(PACK.year)} ${esc(PACK.game)}: ${withKey ? "answer key" : "worksheet"}</h1>${withKey ? "<p>The key can be wrong. Check the rule.</p>" : "<p>Name: ______________________ Group: ______</p>"}${body}`;
  document.body.classList.add("printing");
  window.print();
}

// ---------- scoring model ----------
const byId = () => Object.fromEntries(PACK.scoring.map(s => [s.id, s]));
function timing(p) {
  const per = p.match?.periods || [];
  const sum = re => per.filter(x => re(String(x.name))).reduce((a, x) => a + (Number(x.seconds) || 0), 0);
  const auto = sum(n => /auto/i.test(n)) || 15;
  let tele = sum(n => !/auto|delay|pause/i.test(n));
  if (p.match?.totalSeconds) tele = tele ? Math.min(tele, p.match.totalSeconds - auto) : p.match.totalSeconds - auto;
  tele = tele || 135;
  // Some games only let you score part of teleop. A pack says so with match.scoringSeconds,
  // or in a cycle assumption such as "About 90 s of active TELEOP time".
  const said = (p.cycleModel || []).map(c => String(c.assumptions || "").match(/(\d+) s of active/i)).find(Boolean);
  const scoring = Number(p.match?.scoringSeconds) || (said ? Number(said[1]) : 0);
  return { auto, tele, scoring: scoring && scoring < tele ? scoring : tele };
}
const modelFor = (p, id) => (p.cycleModel || []).find(c => c.scoringId === id);
const perPiece = s => /piece/i.test(s.per || "") || !!s.usesGamePiece && !/robot|alliance|match/i.test(s.per || "");
function kind(p, s) {
  if (s.period === "auto") return perPiece(s) || s.repeatable ? "autoCount" : "autoBonus";
  if (s.period === "endgame") return s.repeatable || perPiece(s) ? "endCount" : /robot/i.test(s.per) ? "endPick" : "bonus";
  if (modelFor(p, s.id) || (s.repeatable && s.usesGamePiece)) return "cycle";
  return s.repeatable ? "count" : "bonus";
}
const FALLBACK = { elite: { sec: 8, pcs: 1, rate: 0.9 }, good: { sec: 12, pcs: 1, rate: 0.75 }, basic: { sec: 18, pcs: 1, rate: 0.6 } };
function preset(p, s, tier) {
  const m = modelFor(p, s.id);
  if (!m) return { ...FALLBACK[tier], guess: true };
  return { sec: m.cycleSeconds[tier], pcs: perPiece(s) ? m.piecesPerCycle[tier] : 1, rate: m.successRate[tier] };
}
// Expected auto pieces for an auto action, from its own cycle model or one for the same game piece.
function autoEstimate(p, s, tier) {
  const m = modelFor(p, s.id) || (p.cycleModel || []).find(c => { const o = p.scoring.find(x => x.id === c.scoringId); return o && s.usesGamePiece && o.usesGamePiece === s.usesGamePiece; });
  if (!m) return 0;
  const n = timing(p).auto / m.cycleSeconds[tier] * (perPiece(s) ? m.piecesPerCycle[tier] : 1) * m.successRate[tier];
  return Math.min(Math.round(n * 10) / 10, s.cap ?? Infinity);
}
function emptyRobot(p) {
  const r = { acts: {}, auto: {}, bonus: {}, endgame: "", endRate: 100, reserve: 20, teleop: null };
  const first = p.scoring.find(s => kind(p, s) === "cycle" && modelFor(p, s.id)) || p.scoring.find(s => kind(p, s) === "cycle");
  if (first) r.acts[first.id] = { on: true, preset: "good" };
  return r;
}
// cfg is one robot. Returns expected points per match with a line of arithmetic per scoring action.
function compute(p, cfg) {
  const t = timing(p), lines = [];
  const teleSec = cfg.teleop ?? t.scoring;
  const pick = cfg.endgame && p.scoring.find(s => s.id === cfg.endgame && kind(p, s) === "endPick");
  const time = Math.max(0, teleSec - (pick ? cfg.reserve : 0));
  const on = p.scoring.filter(s => kind(p, s) === "cycle" && cfg.acts[s.id]?.on);
  const raw = on.map(s => cfg.acts[s.id].share ?? 100 / on.length);
  const total = raw.reduce((a, b) => a + b, 0);
  const scale = total > 100 ? 100 / total : 1;
  const add = (s, pieces, pts, math) => lines.push({ s, id: s.id, label: `${s.action} (${s.period})`, pieces, pts, math });
  on.forEach((s, i) => {
    const a = cfg.acts[s.id];
    const v = a.preset === "custom" ? { sec: a.sec, pcs: perPiece(s) ? a.pcs : 1, rate: a.rate } : preset(p, s, a.preset);
    const share = raw[i] * scale;
    if (!(v.sec > 0)) return add(s, 0, 0, "Cycle seconds must be more than 0.");
    const cycles = time * share / 100 / v.sec;
    let pieces = cycles * v.pcs * v.rate, capped = "";
    if (s.cap !== null && s.cap !== undefined && pieces > s.cap) { pieces = s.cap; capped = `, limited to ${s.cap}`; }
    add(s, pieces, pieces * s.points, `${num(time)} s x ${num(share)}% / ${num(v.sec)} s = ${num(cycles)} cycles x ${num(v.pcs)} x ${num(v.rate * 100)}% = ${num(pieces)}${capped}, x ${s.points} pts = ${num(pieces * s.points)}`);
  });
  for (const s of p.scoring) {
    const k = kind(p, s);
    if (k === "autoCount" || k === "endCount" || k === "count") {
      let n = Number(cfg.auto[s.id]) || 0;
      if (n <= 0) continue;
      if (s.cap !== null && s.cap !== undefined) n = Math.min(n, s.cap);
      add(s, n, n * s.points, `${num(n)} x ${s.points} pts = ${num(n * s.points)}`);
    } else if ((k === "autoBonus" || k === "bonus") && cfg.bonus[s.id]) add(s, 1, s.points, `${s.points} pts`);
  }
  if (pick) add(pick, cfg.endRate / 100, pick.points * cfg.endRate / 100, `${pick.points} pts x ${num(cfg.endRate)}% = ${num(pick.points * cfg.endRate / 100)}`);
  return { lines, total: lines.reduce((a, l) => a + l.pts, 0), shareTotal: total, time };
}
const best = (list, value) => list.reduce((b, x) => !b || value(x) > value(b) ? x : b, null);
// A robot can only finish auto in one climb or balance state, so keep the most valuable of those.
function oneClimb(list) {
  const isClimb = s => /dock|engage|climb|tower|balance|hang|cage/i.test(s.id + " " + s.action);
  const top = best(list.filter(isClimb), s => s.points);
  return list.filter(s => !isClimb(s)).concat(top ? [top] : []);
}
// The yardstick: the same kinds of scoring at elite speed, every auto bonus and the best endgame.
function eliteOf(p, cfg) {
  const r = { ...cfg, acts: {}, auto: {}, bonus: {}, endRate: 100 };
  for (const [id, a] of Object.entries(cfg.acts)) r.acts[id] = { ...a, preset: "elite" };
  const autos = p.scoring.filter(s => kind(p, s) === "autoCount");
  const top = best(autos, s => autoEstimate(p, s, "elite") * s.points);
  for (const s of autos) r.auto[s.id] = Number(cfg.auto[s.id]) || 0;
  if (top) r.auto[top.id] = Math.max(r.auto[top.id], autoEstimate(p, top, "elite"));
  for (const s of p.scoring) if (kind(p, s) === "endCount" || kind(p, s) === "count") r.auto[s.id] = cfg.auto[s.id];
  for (const s of oneClimb(p.scoring.filter(x => kind(p, x) === "autoBonus"))) r.bonus[s.id] = true;
  for (const s of p.scoring) if (kind(p, s) === "bonus" && cfg.bonus[s.id]) r.bonus[s.id] = true;
  r.endgame = best(p.scoring.filter(s => kind(p, s) === "endPick"), s => s.points)?.id || "";
  return r;
}

// Ranking points. The pack only gives words, so make a first guess at what counts and let the user change it.
function rpGuess(p, rp) {
  const text = [rp.name, rp.condition, rp.thresholdUnit].join(" ");
  const manual = rp.threshold === null || rp.threshold === undefined || /\bwin|\btie\b|opponent|coopertition|each level|on each|per level|each of|all three|all (non-bypassed )?robots|levels? each|different/i.test(text);
  const unit = String(rp.thresholdUnit || "").toLowerCase();
  const usePoints = unit.includes("point");
  let ids = [];
  const piece = (p.gamePieces || []).find(g => unit.includes(g.name.toLowerCase())) || (p.gamePieces || []).find(g => String(rp.condition).toLowerCase().includes(g.name.toLowerCase()));
  if (/climb|tower|barge|endgame|end game|cage|stage|hang|traversal|\bbar\b|charge station|dock/i.test(unit) || /climb|tower|barge|hang|traversal/i.test(rp.name)) ids = p.scoring.filter(s => s.period === "endgame" || /climb|tower|hang|cage|dock|engage|rung/i.test(s.action + s.id)).map(s => s.id);
  else if (piece) ids = p.scoring.filter(s => s.usesGamePiece === piece.name).map(s => s.id);
  else if (/auto|leave/i.test(unit)) ids = p.scoring.filter(s => s.period === "auto").map(s => s.id);
  else ids = p.scoring.map(s => s.id);
  return { ids, mode: usePoints ? "points" : "count", manual };
}
function allianceLines(robot) {
  return robot.lines.map(l => {
    const once = /alliance|match/i.test(l.s.per || "");
    const mult = once ? 1 : 3;
    let pieces = l.pieces * mult, pts = l.pts * mult;
    if (l.s.cap !== null && l.s.cap !== undefined && pieces > l.s.cap) { pts = pts * l.s.cap / pieces; pieces = l.s.cap; }
    return { ...l, pieces, pts, mult };
  });
}

function calcCfg() {
  if (!S.calc[KEY]) S.calc[KEY] = emptyRobot(PACK);
  const c = S.calc[KEY];
  c.acts ||= {}; c.auto ||= {}; c.bonus ||= {}; c.rp ||= {};
  return c;
}
const field = (label, attrs) => `<label class="field">${label}<input type="number" inputmode="decimal" min="0" step="any" ${attrs}></label>`;
function vScore() {
  const p = PACK, c = calcCfg(), t = timing(p);
  if (!p.scoring.length) { main.innerHTML = panel("Score calculator", "<p>This pack lists no scoring actions.</p>"); return; }
  const of = k => p.scoring.filter(s => kind(p, s) === k);
  let h = panel("Build a robot", `<p>Pick what your robot does and how fast. The points on the right are what you expect in an average match. Elite, good and basic are first guesses, not measurements.</p>`);
  const autoHtml = of("autoCount").map(s => `<div class="act">${field(`${esc(s.action)}: ${perPiece(s) ? "pieces scored" : "times"} in auto (${s.points} pts each)${autoEstimate(p, s, "good") ? `. A good robot: about ${num(autoEstimate(p, s, "good"))}` : ""}`, `id="a-${esc(s.id)}" data-auto="${esc(s.id)}" value="${esc(c.auto[s.id] ?? "")}" placeholder="0"`)}<p class="small muted">${esc(s.notes)} ${chips(s.rules)}</p></div>`).join("")
    + of("autoBonus").map(s => `<div class="act"><label class="row"><input type="checkbox" id="b-${esc(s.id)}" data-bonus="${esc(s.id)}" ${c.bonus[s.id] ? "checked" : ""}> <b>${esc(s.action)}</b> (${s.points} pts)</label><p class="small muted">${esc(s.notes)} ${chips(s.rules)}</p></div>`).join("");
  const cycleHtml = of("cycle").map(s => {
    const a = c.acts[s.id] || { on: false, preset: "good" }, m = modelFor(p, s.id);
    const v = a.preset === "custom" ? a : preset(p, s, a.preset);
    return `<div class="act"><label class="row"><input type="checkbox" id="on-${esc(s.id)}" data-on="${esc(s.id)}" ${a.on ? "checked" : ""}> <b>${esc(s.action)}</b> (${s.points} pts per ${esc(s.per)})</label>
    ${a.on ? `<div class="row"><label class="field">Speed<select id="p-${esc(s.id)}" data-preset="${esc(s.id)}">${["elite", "good", "basic", "custom"].map(x => `<option ${x === a.preset ? "selected" : ""}>${x}</option>`).join("")}</select></label>
    ${field("Share of teleop %", `id="s-${esc(s.id)}" data-num="share:${esc(s.id)}" value="${esc(a.share ?? "")}" placeholder="even"`)}
    ${a.preset === "custom" ? field("Cycle seconds", `id="c-${esc(s.id)}" data-num="sec:${esc(s.id)}" value="${esc(a.sec)}"`) + (perPiece(s) ? field("Pieces per cycle", `id="n-${esc(s.id)}" data-num="pcs:${esc(s.id)}" value="${esc(a.pcs)}"`) : "") + field("Success %", `id="r-${esc(s.id)}" data-num="rate:${esc(s.id)}" value="${esc(Math.round(a.rate * 100))}"`) : `<span class="small muted">${num(v.sec)} s per cycle, ${num(v.pcs)} per cycle, ${num(v.rate * 100)}% success${v.guess ? " (placeholder, no estimate in pack)" : ""}</span>`}</div>` : ""}
    <p class="small muted">${esc(s.notes)} ${chips(s.rules)}</p>${a.on && m?.assumptions ? `<p class="small muted">Assumes: ${esc(m.assumptions)}</p>` : ""}</div>`;
  }).join("");
  const picks = of("endPick");
  const endHtml = (picks.length ? `<div class="row"><label class="field">Endgame<select id="endgame" data-end><option value="">None</option>${picks.map(s => `<option value="${esc(s.id)}" ${c.endgame === s.id ? "selected" : ""}>${esc(s.action)} (${s.points})</option>`).join("")}</select></label>${field("Success %", `id="endrate" data-cfg="endRate" value="${esc(c.endRate)}"`)}${field("Seconds it costs", `id="reserve" data-cfg="reserve" value="${esc(c.reserve)}"`)}</div><p>${chips(picks.flatMap(s => s.rules || []).filter((r, i, a) => a.indexOf(r) === i))}</p>` : "")
    + of("endCount").map(s => `<div class="act">${field(`${esc(s.action)}: how many (${s.points} pts each)`, `id="a-${esc(s.id)}" data-auto="${esc(s.id)}" value="${esc(c.auto[s.id] ?? "")}" placeholder="0"`)}<p class="small muted">${esc(s.notes)} ${chips(s.rules)}</p></div>`).join("")
    + of("count").map(s => `<div class="act">${field(`${esc(s.action)}: how many times (${s.points} pts each)`, `id="a-${esc(s.id)}" data-auto="${esc(s.id)}" value="${esc(c.auto[s.id] ?? "")}" placeholder="0"`)}<p class="small muted">${esc(s.notes)} ${chips(s.rules)}</p></div>`).join("")
    + of("bonus").map(s => `<div class="act"><label class="row"><input type="checkbox" id="b-${esc(s.id)}" data-bonus="${esc(s.id)}" ${c.bonus[s.id] ? "checked" : ""}> <b>${esc(s.action)}</b> (${s.points} pts)</label><p class="small muted">${esc(s.notes)} ${chips(s.rules)}</p></div>`).join("");
  h += `<div class="grid2"><div>${panel("Auto", autoHtml || "<p class='muted'>No auto scoring listed.</p>")}${panel("Teleop", field(`Teleop seconds you can score (teleop is ${t.tele})`, `id="teleop" data-cfg="teleop" value="${esc(c.teleop ?? "")}" placeholder="${t.scoring}"`) + `<p class="small muted">${t.scoring < t.tele ? `The pack estimates scoring is open about ${t.scoring} of those seconds, so that is used unless you type another number.` : "Lower this if scoring is only open part of the time, or you expect defense."}</p>` + cycleHtml)}${panel("Endgame and bonuses", endHtml || "<p class='muted'>None listed.</p>")}<p><button type="button" class="btn ghost" data-act="calc-reset">Start this robot over</button></p></div><div id="results"></div></div>`;
  main.innerHTML = h;
  results();
}
function results() {
  const p = PACK, c = calcCfg(), el = $("#results");
  if (!el) return;
  const r = compute(p, c), elite = compute(p, eliteOf(p, c)), pct = elite.total ? Math.round(r.total / elite.total * 100) : 0;
  const al = allianceLines(r), alTotal = al.reduce((a, l) => a + l.pts, 0);
  let h = panel("One robot", `<div class="big">${num(r.total)}</div><p>expected points per match</p>
    <p><span class="badge ${pct >= 70 ? "b-good" : "b-warn"}">${pct}% of elite (${num(elite.total)})</span> A good target is about 70%.</p>
    <p class="small muted">Elite means the same kinds of scoring at elite speed, plus every auto bonus and the best endgame.</p>
    ${r.shareTotal > 100.5 ? `<p class="flag">Your teleop shares add to ${num(r.shareTotal)}%, so they were scaled down to 100%.</p>` : ""}
    ${r.lines.length ? r.lines.map(l => `<div class="act"><b>${esc(l.label)}: ${num(l.pts)}</b><p class="math">${esc(l.math)}</p></div>`).join("") : "<p>Turn on at least one way to score.</p>"}`);
  h += panel("Alliance of three of these", `<div class="big">${num(alTotal)}</div><p class="small muted">Three identical robots, with match limits applied. Penalties, defense and traffic are not counted, so real alliances score less.</p>`);
  h += panel("Ranking points", (p.rankingPoints || []).map((rp, i) => {
    const g = rpGuess(p, rp), ids = c.rp[rp.name] || g.ids;
    const val = al.filter(l => ids.includes(l.id)).reduce((a, l) => a + (g.mode === "points" ? l.pts : l.pieces), 0);
    const status = g.manual ? `<span class="badge b-warn">Check by hand</span>` : val >= rp.threshold ? `<span class="badge b-good">Met</span>` : `<span class="badge b-bad">Not met</span>`;
    return `<div class="act"><h4>${esc(rp.name)} ${status}</h4><p class="small">${esc(rp.condition)} ${chips(rp.rules)}</p>${rp.notes ? `<p class="small muted">${esc(rp.notes)}</p>` : ""}
    ${rp.threshold !== null && rp.threshold !== undefined ? `<p class="math">Alliance ${g.mode === "points" ? "points" : "count"} from the ticked actions: ${num(val)} / needs ${esc(rp.threshold)} ${esc(rp.thresholdUnit)}</p>
    <details data-rpd="${i}" ${openDetails.has(KEY + i) ? "open" : ""}><summary class="small">What counts toward this (a guess, check it)</summary>${p.scoring.map(s => `<label class="row small"><input type="checkbox" id="rp-${i}-${esc(s.id)}" data-rp="${i}" value="${esc(s.id)}" ${ids.includes(s.id) ? "checked" : ""}> ${esc(s.action)} (${esc(s.period)})</label>`).join("")}</details>` : ""}</div>`;
  }).join("") || "<p>None listed.</p>");
  el.innerHTML = h;
}
const openDetails = new Set();
document.addEventListener("toggle", e => { const d = e.target.dataset?.rpd; if (d !== undefined) openDetails[e.target.open ? "add" : "delete"](KEY + d); }, true);

// ---------- robots ----------
function robotsState() {
  if (!S.robots[KEY]) S.robots[KEY] = {};
  const st = S.robots[KEY];
  for (const b of BUILDS) {
    st[b.id] ||= { date: b.date, tier: b.tier, caps: {} };
    st[b.id].caps ||= {};
  }
  return st;
}
// A scoring action counts when the robot has one of the scoring or endgame capabilities that enable it,
// or, if none of its enablers is that kind, any enabler.
function canDo(p, caps, id) {
  const en = (p.capabilities || []).filter(c => (c.enables || []).includes(id));
  const main_ = en.filter(c => c.subsystem === "scoring" || c.subsystem === "endgame");
  return (main_.length ? main_ : en).some(c => caps[c.id]);
}
function buildEstimate(p, col) {
  const ok = p.scoring.filter(s => canDo(p, col.caps, s.id));
  const tier = col.tier;
  const cfg = { acts: {}, auto: {}, bonus: {}, endgame: "", endRate: 100, reserve: 20, teleop: null };
  const cyc = ok.filter(s => kind(p, s) === "cycle");
  const modelled = cyc.filter(s => modelFor(p, s.id));
  const top = best(modelled.length ? modelled : cyc, s => { const v = preset(p, s, tier); return s.points * v.pcs * v.rate / v.sec; });
  if (top) cfg.acts[top.id] = { on: true, preset: tier };
  const auto = best(ok.filter(s => kind(p, s) === "autoCount"), s => autoEstimate(p, s, tier) * s.points);
  if (auto) cfg.auto[auto.id] = autoEstimate(p, auto, tier);
  for (const s of oneClimb(ok.filter(s => kind(p, s) === "autoBonus")).concat(ok.filter(s => kind(p, s) === "bonus"))) cfg.bonus[s.id] = true;
  const pick = best(ok.filter(s => kind(p, s) === "endPick"), s => s.points);
  const rate = { elite: 100, good: 85, basic: 65 }[tier];
  let res = compute(p, cfg);
  if (pick) { const w = compute(p, { ...cfg, endgame: pick.id, endRate: rate }); if (w.total > res.total) res = w; }
  return res;
}
function vRobots() {
  const p = PACK, caps = p.capabilities || [], st = robotsState();
  if (!caps.length) { main.innerHTML = noPack("Robot plan"); return; }
  let h = panel("Which robot does what", `<p>Tick the capabilities each build takes on. Estimated points are for one robot in one match, so treat them as a way to compare, not a promise. Difficulty runs from 1 (KitBot level) to 5 (world class).</p>`);
  const head = ["Capability"].concat(BUILDS.map(b => `${esc(b.name)}`));
  const rows = [
    ["<b>Target date</b>"].concat(BUILDS.map(b => `<textarea rows="3" class="small cell" id="d-${b.id}" data-date="${b.id}" aria-label="${b.name} target date">${esc(st[b.id].date)}</textarea>`)),
    ["<b>About</b>"].concat(BUILDS.map(b => `<span class="small muted">${esc(b.note)}</span>`)),
    ["<b>Start from a concept</b>"].concat(BUILDS.map(b => `<select id="ar-${b.id}" data-arch="${b.id}" aria-label="Apply a concept to ${b.name}" class="cell"><option value="">Choose...</option>${(p.archetypes || []).map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join("")}</select>`)),
    ["<b>Driver and build skill</b>"].concat(BUILDS.map(b => `<select id="t-${b.id}" data-tier="${b.id}" aria-label="${b.name} speed level">${["basic", "good", "elite"].map(t => `<option ${st[b.id].tier === t ? "selected" : ""}>${t}</option>`).join("")}</select>`)),
  ];
  for (const c of caps) rows.push([`<b>${esc(c.name)}</b><br><span class="small muted">${esc(c.subsystem)}, difficulty ${esc(c.difficulty)}</span>`].concat(BUILDS.map(b => `<label class="tick"><input type="checkbox" id="k-${b.id}-${esc(c.id)}" data-cap="${b.id}:${esc(c.id)}" ${st[b.id].caps[c.id] ? "checked" : ""} aria-label="${b.name}: ${esc(c.name)}"></label>`)));
  rows.push(["<b>Estimated points</b>"].concat(BUILDS.map(b => `<span class="big est" data-est="${b.id}"></span>`)));
  rows.push(["<b>Total difficulty</b>"].concat(BUILDS.map(b => `<b data-diff="${b.id}"></b>`)));
  h += panel("", table(head, rows, "sticky"));
  h += panel("Capability notes", `<ul>${caps.map(c => `<li><b>${esc(c.name)}</b>: ${esc(c.notes)}</li>`).join("")}</ul><p class="small muted">How points are counted: an action counts when the column has a scoring or endgame capability that enables it (or, if there is none, any enabling one). All teleop time goes to the most valuable cycle action the robot can do. Endgame is added only if it beats scoring for those 20 seconds.</p>`);
  h += panel("Robot concepts from the pack", `<div class="grid2">${(p.archetypes || []).map(a => `<div class="act"><h4>${esc(a.name)}</h4><p>${esc(a.description)}</p><p class="small">Pack estimate: ${esc(a.estPointsPerMatch?.low)} to ${esc(a.estPointsPerMatch?.high)} points. Difficulty ${esc(a.buildDifficulty)}.</p><p class="small"><b>Good:</b> ${esc(a.strengths)}<br><b>Weak:</b> ${esc(a.weaknesses)}<br><b>Ranking points:</b> ${esc(a.rpPotential)}</p></div>`).join("")}</div>`);
  main.innerHTML = h;
  robotTotals();
}
function robotTotals() {
  const p = PACK, st = robotsState();
  for (const b of BUILDS) {
    const col = st[b.id];
    const est = $(`[data-est="${b.id}"]`);
    if (!est) return;
    est.textContent = num(buildEstimate(p, col).total);
    const on = (p.capabilities || []).filter(c => col.caps[c.id]);
    $(`[data-diff="${b.id}"]`).textContent = `${on.reduce((a, c) => a + c.difficulty, 0)} (${on.length} items)`;
  }
}
// ---------- past games ----------
async function vPast() {
  main.innerHTML = panel("Past games", "<p class='muted'>Loading every game...</p>");
  const all = (await Promise.all(INDEX.map(i => loadPack(i.key).catch(() => null)))).filter(x => x && !x.pending).sort((a, b) => b.year - a.year);
  if (tab() !== "past") return;
  const rows = [
    ["Game pieces", p => esc((p.gamePieces || []).map(g => `${g.name} (${g.shape})`).join(", "))],
    ["Scoring", p => `<ul>${(p.scoring || []).map(s => `<li>${esc(s.action)} (${esc(s.period)}): ${esc(s.points)}</li>`).join("")}</ul>`],
    ["Robot limits", p => { const r = p.robotRules || {}; return `Weight ${known(r.weightLb, " lb")}<br>Perimeter ${known(r.perimeterIn, " in")}<br>Start height ${known(r.startHeightIn, " in")}<br>Max height ${known(r.maxHeightIn, " in")}<br>Extension ${known(r.extensionIn, " in")}`; }],
    ["What won", p => esc(p.retrospective?.whatWon || "")],
    ["Simple effective robot", p => esc(p.retrospective?.mvpBot || "")],
    ["KitBot and EveryBot", p => esc(p.retrospective?.kitbotEverybot || "")],
    ["Elite cycles", p => esc(p.retrospective?.typicalEliteCycles || "") || (p.cycleModel || []).map(c => { const s = p.scoring.find(x => x.id === c.scoringId); return esc(`${s ? s.action + " (" + s.period + ")" : c.scoringId}: ${c.cycleSeconds.elite} s (estimate)`); }).join("<br>")],
    ["Surprises", p => esc(p.retrospective?.surprises || "")],
  ];
  const sim = PACK.similarGames || [];
  main.innerHTML = panel(`Games like ${PACK.game}`, sim.length ? sim.map(g => `<div class="act"><h4>${esc(g.year)} ${esc(g.game)}</h4><p>${esc(g.why)}</p><p><b>Lesson:</b> ${esc(g.lessons)}</p></div>`).join("") : "<p>None listed for this game.</p>")
    + panel("Side by side", `<p class="muted small">"What won" and similar rows are often written from memory, not from the manual. Check them before you rely on them.</p>` + table([""].concat(all.map(p => `${esc(p.year)} ${esc(p.game)}${p.retrospective?.fromMemory ? "<br><span class='badge b-warn'>History from memory</span>" : ""}`)), rows.map(([name, f]) => [`<b>${name}</b>`].concat(all.map(p => `<div class="pastcell">${f(p) || "<span class='muted'>Not listed</span>"}</div>`))), "sticky"));
}

// ---------- quiz ----------
function shuffled(n, seed) { // same order every visit for a given question
  const a = [...Array(n).keys()];
  let x = seed * 9301 + 49297;
  for (let i = n - 1; i > 0; i--) { x = (x * 9301 + 49297) % 233280; const j = Math.floor(x / 233280 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function vQuiz() {
  const qs = PACK.quiz || [];
  if (!qs.length) { main.innerHTML = noPack("Quiz"); return; }
  const got = S.quiz[KEY] || {};
  let h = panel("Rules quiz", `<div id="score"></div><p class="row noprint"><button type="button" class="btn ghost" data-act="quiz-reset">Start over</button><button type="button" class="btn ghost" data-act="quiz-csv">Export CSV</button><button type="button" class="btn ghost" data-act="quiz-portal">Export for team portal</button></p>`);
  h += panel("", qs.map((q, i) => `<div class="q" id="quiz-${i}">${quizItem(q, i, got[i])}</div>`).join(""));
  main.innerHTML = h;
  quizScore();
}
function quizItem(q, i, choice) {
  const done = choice !== undefined;
  return `<p><b>${i + 1}.</b> ${esc(q.q)} <span class="badge b-plain">${esc(q.difficulty)}</span></p>${shuffled(q.choices.length, i + 1).map(c => `<button type="button" class="choice ${done && c === q.answer ? "right" : done && c === choice ? "wrong" : ""}" ${done ? "disabled" : ""} data-q="${i}" data-c="${c}">${done && c === q.answer ? "Correct: " : done && c === choice ? "Your pick: " : ""}${esc(q.choices[c])}</button>`).join("")}${done ? `<div class="answer"><p>${choice === q.answer ? "<b>Right.</b>" : "<b>Not quite.</b>"} ${esc(q.explanation)} ${chip(q.rule)}</p></div>` : ""}`;
}
function quizScore() {
  const qs = PACK.quiz, got = S.quiz[KEY] || {};
  const answered = Object.keys(got).filter(i => qs[i]);
  const right = answered.filter(i => got[i] === qs[i].answer).length;
  $("#score").innerHTML = `<div class="big">${right} / ${qs.length}</div><p>${answered.length} of ${qs.length} answered${answered.length ? `, ${Math.round(right / answered.length * 100)}% right so far` : ""}.</p>`;
}
const csvCell = v => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
function quizCsv() {
  const rows = [["question", "choice_a", "choice_b", "choice_c", "choice_d", "correct_letter", "correct_answer", "explanation", "rule", "difficulty"]]
    .concat(PACK.quiz.map(q => [q.q, ...q.choices, "ABCD"[q.answer], q.choices[q.answer], q.explanation, q.rule, q.difficulty]));
  return rows.map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
// Matches the portal's pearadox-quiz-v1 import format. It has no rule or difficulty field, so the rule goes in the explanation.
function quizPortal() {
  return JSON.stringify({
    format: "pearadox-quiz-v1", exported_at: new Date().toISOString(),
    title: `${PACK.year} ${PACK.game} kickoff rules quiz`,
    description: "Kickoff weekend quiz on the game manual. Check the rule named in each explanation.",
    category: "Kickoff", passing_score: 80, shuffle_questions: false, shuffle_answers: true,
    questions: PACK.quiz.map(q => ({
      prompt: q.q, type: "single", image_url: null, shuffle: true,
      explanation: `${q.explanation} (Rule ${q.rule})`, review_note: null,
      options: q.choices, option_images: null, correct_option: q.answer, validation: null,
    })),
  }, null, 2);
}

// ---------- export and import of saved work ----------
function dataMenu() {
  modal("My saved work", `<p>Your calculator, shot and elevator numbers, robot plan, typed answers and quiz progress are saved only in this browser on this device. Save a file to move them or to keep a backup.</p>
    <p class="row"><button type="button" class="btn" data-act="export">Save as a file</button><button type="button" class="btn ghost" data-act="export-copy">Copy as text</button></p>
    <h4>Bring work back in</h4><p class="small muted">This replaces what is saved here.</p>
    <p><input type="file" id="importfile" accept=".json,application/json" aria-label="Choose a saved work file"></p>
    <textarea id="importtext" rows="4" placeholder="Or paste the text here" aria-label="Paste saved work"></textarea>
    <p><button type="button" class="btn ghost" data-act="import">Load pasted text</button></p>`);
  $("#importfile").onchange = async e => { const f = e.target.files[0]; if (f) importWork(await f.text()); };
}
function importWork(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { toast("That is not a saved work file."); return; }
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  if (!isObj(d) || d.v !== 1 || !["calc", "robots", "work", "quiz"].every(k => isObj(d[k]))) { toast("That is not a saved work file."); return; }
  S = Object.assign(tidy(d), { newestSeen: S.newestSeen });
  save(); closeModal();
  if (S.key && S.key !== KEY && INDEX.some(i => i.key === S.key)) selectGame(S.key).catch(() => render()); else render();
  toast("Saved work loaded");
}
$("#datamenu").addEventListener("click", dataMenu);

// ---------- events ----------
document.addEventListener("click", e => {
  const el = e.target.closest("button, [data-close], [data-close-modal]");
  if (e.target.id === "modal") return closeModal();
  document.body.classList.remove("printing");
  if (!el) return;
  const d = el.dataset;
  if (d.rule) return void openRule(d.rule);
  if (el.hasAttribute("data-close")) return closeDrawer();
  if (el.hasAttribute("data-close-modal")) return closeModal();
  if (d.tab) { if (location.hash.slice(1) === d.tab) return; location.hash = d.tab; return; }
  if (d.reveal) { revealed[KEY + d.reveal] = true; return keepScroll(vWorksheet); }
  if (d.q !== undefined) {
    (S.quiz[KEY] ||= {})[d.q] = Number(d.c); save();
    $("#quiz-" + d.q).innerHTML = quizItem(PACK.quiz[d.q], Number(d.q), Number(d.c));
    return quizScore();
  }
  const acts = {
    "reveal-all": () => { (PACK.worksheet || []).forEach(a => { revealed[KEY + a.id] = true; }); keepScroll(vWorksheet); },
    "hide-all": () => { revealed = {}; keepScroll(vWorksheet); },
    "ws-blank": () => printWorksheet(false),
    "ws-key": () => printWorksheet(true),
    "calc-reset": () => { delete S.calc[KEY]; save(); vScore(); },
    "quiz-reset": () => { delete S.quiz[KEY]; save(); vQuiz(); },
    "quiz-csv": () => saveFile(`quiz-${PACK.year}.csv`, quizCsv(), "text/csv"),
    "quiz-portal": () => saveFile(`quiz-${PACK.year}-portal.json`, quizPortal(), "application/json"),
    "export": () => saveFile("kickoff-hub-work.json", JSON.stringify(S, null, 2), "application/json"),
    "export-copy": () => copyText(JSON.stringify(S)),
    "import": () => importWork($("#importtext").value),
  };
  if (d.act) acts[d.act]?.();
});
function keepScroll(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeDrawer(); closeModal(); } });

// Text and number typing: save and update totals without redrawing the field being typed in.
document.addEventListener("input", e => {
  const el = e.target, d = el.dataset;
  if (d.work) { (S.work[KEY] ||= {})[d.work] = el.value; return save(); }
  if (d.date) { robotsState()[d.date].date = el.value; return save(); }
  const n = el.value === "" ? null : Math.max(0, Number(el.value) || 0);
  if (d.auto) { calcCfg().auto[d.auto] = n ?? ""; save(); return results(); }
  if (d.num) {
    const [k, id] = d.num.split(":"), a = calcCfg().acts[id];
    a[k] = k === "rate" ? Math.min(n ?? 0, 100) / 100 : k === "share" ? n : n ?? 0;
    save(); return results();
  }
  if (d.cfg) {
    const c = calcCfg();
    c[d.cfg] = d.cfg === "teleop" ? n : d.cfg === "endRate" ? Math.min(n ?? 0, 100) : n ?? 0;
    save(); return results();
  }
});
document.addEventListener("change", e => {
  const el = e.target, d = el.dataset;
  if (d.on || d.preset) {
    const id = d.on || d.preset, c = calcCfg(), s = byId()[id];
    const a = c.acts[id] ||= { on: false, preset: "good" };
    if (d.on) a.on = el.checked;
    else {
      if (el.value === "custom" && a.preset !== "custom") { const v = preset(PACK, s, a.preset); Object.assign(a, { sec: v.sec, pcs: v.pcs, rate: v.rate }); }
      a.preset = el.value;
    }
    save(); return keepScroll(vScore);
  }
  if (d.bonus) { calcCfg().bonus[d.bonus] = el.checked; save(); return results(); }
  if (el.hasAttribute("data-end")) { calcCfg().endgame = el.value; save(); return results(); }
  if (d.rp !== undefined) {
    const rp = PACK.rankingPoints[d.rp];
    calcCfg().rp[rp.name] = [...document.querySelectorAll(`[data-rp="${d.rp}"]:checked`)].map(x => x.value);
    save(); results(); return $("#" + CSS.escape(el.id))?.focus();
  }
  if (d.cap) {
    const [b, c] = d.cap.split(":");
    robotsState()[b].caps[c] = el.checked; save(); return robotTotals();
  }
  if (d.tier) { robotsState()[d.tier].tier = el.value; save(); return robotTotals(); }
  if (d.arch && el.value) {
    const col = robotsState()[d.arch], a = PACK.archetypes.find(x => x.id === el.value);
    col.caps = Object.fromEntries(a.capabilities.map(c => [c, true]));
    save();
    const sc = $(".scroll"), x = sc?.scrollLeft;
    keepScroll(vRobots);
    if ($(".scroll")) $(".scroll").scrollLeft = x;
    return toast(`${a.name} applied. You can still change each box.`);
  }
});

start();
