/* ================= activity 1: find your group ================= */
// Everyone gets a group of 3 to 5. Phones find each other by inaudible tones (or by sight),
// the shared screen draws a line for every encounter and lets the portraits slide together.

const GROUP_COLORS = ["#E07A5F", "#3D8B8A", "#E9B44C", "#7B6BB0", "#5A9E5B", "#D96C9B", "#4F7CB8", "#B5813B"];
const A1_TEXT = {
  title: "Somewhere in this room, connections are to be found.",
  body: "Search for them. Take a moment together and choose a name that holds all of you.",
  done: "You found each other.",
  doneBody: "Look closely at your portraits. What do you share? What surprises you? Give your group a name that holds all of you.",
};
const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
const myGroup = () => (S.groups || []).find(g => g.members.includes(myId));
const groupIndex = (g) => (S.groups || []).indexOf(g);
const nameOf = (id) => (S.live.get(id) || {}).name || "Someone";
function componentOf(g, id) {
  const adj = new Map(g.members.map(m => [m, []]));
  for (const [a, b] of g.found) { adj.get(a)?.push(b); adj.get(b)?.push(a); }
  const seen = new Set([id]), q = [id];
  while (q.length) for (const n of adj.get(q.shift()) || []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  return seen;
}
const searchByAll = (g) => S.allVisual || g.visual;
// at the bottom of the phone in every activity: find yourself on the shared screen (your portrait flashes yellow)
const whereBtn = () => `<div class="ph-actions ph-where"><button class="btn ghost" data-where>Where am I?</button></div>`;
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-where]")) { if (!send({ t: "ping", id: myId })) msg("No connection right now. Try again in a moment."); } });

/* ---------- the phone ---------- */
let a1Dismissed = null;   // a visual-search proposal this phone said "keep listening" to
function renderSearchPhone() {
  const g = myGroup(); if (!g) return false;
  const gi = groupIndex(g), color = GROUP_COLORS[gi % GROUP_COLORS.length];
  const mine = componentOf(g, myId);
  const portrait = (id, opt = {}) => portraitSVG({ ...S.live.get(id), seed: hashStr(id) }, identity, { label: nameOf(id), ...opt });
  const late = (S.late || []).includes(myId);
  let h = `<div class="ph-top"><span class="homelink">Hosting Data Portraits</span></div>`;

  if (late) {
    stopSound();
    h += `<h2 style="font-size:32px">You are here!</h2>
      <p class="ph-text">You joined while the others were already searching. Look for your group on the shared screen.</p>
      <div class="ph-actions"><button class="btn primary" id="aJoined">I found my group</button></div>`;
  } else if (g.complete) {
    stopSound();
    h += `<h2 style="font-size:30px">${A1_TEXT.done}</h2>
      <p class="ph-text">${A1_TEXT.doneBody}</p>
      <div class="a1-collection all">${g.members.map(id => `<figure class="pop">${portrait(id)}</figure>`).join("")}</div>
      ${g.name ? `<p class="a1-name">${esc(g.name)}</p><p class="ph-text">${g.nameBy && g.nameBy !== myId ? "Named by " + esc(nameOf(g.nameBy)) + ". " : ""}Everyone in the group can change it.</p>` : ""}
      <div class="a1-namebox"><input class="name-in" id="aName" maxlength="40" autocomplete="off" placeholder="${esc(g.placeholder)}" value="${esc(g.name || "")}"><button class="btn primary" id="aNameOk">${g.name ? "Change the name" : "This is our name"}</button></div>`;
  } else {
    const others = g.members.filter(x => x !== myId), found = others.filter(x => mine.has(x)), missing = others.filter(x => !mine.has(x));
    const visual = searchByAll(g);
    const proposal = !visual && g.proposal && g.proposal.by !== myId && a1Dismissed !== g.proposal.at ? g.proposal : null;
    h += `<h2 style="font-size:24px">${A1_TEXT.title}</h2><p class="ph-text">${A1_TEXT.body}</p>`;
    if (visual) {
      stopSound();
      // by sight: tap an empty circle for every group mate you find; the portraits appear when the group is complete
      const taps = Math.min(others.length, (g.taps && g.taps[myId]) || 0);
      h += `<p class="a1-switched">${g.visual && !S.allVisual ? "Your group decided to find each other by sight." : "Everyone searches by sight now."}<br>Look for this sign in others!</p>
        <div class="a1-beacon" style="background:${color}"><svg viewBox="0 0 24 24" aria-hidden="true" style="color:#fff">${signShape(gi % 8, 12, 12, 7)}</svg></div>
        <p class="ph-text" style="text-align:center">Found someone?<br>Tap a circle.</p>
        <div class="a1-collection">${others.map((_, i) => `<button class="a1-circle ${i < taps ? "on" : ""}" ${i < taps ? "disabled" : ""} aria-label="${i < taps ? "Found" : "Tap when you found someone"}"></button>`).join("")}</div>`;
    } else {
      h += `<div class="a1-collection">${found.map(id => `<figure class="pop">${portrait(id)}</figure>`).join("")}${missing.map(() => `<figure class="ghost"><span></span></figure>`).join("")}</div>`;
      if (proposal) h += `<div class="a1-proposal"><p><b>One of yours cannot hear!</b></p><div class="ph-actions"><button class="btn primary" id="aYes">Let's search by sight</button><button class="btn" id="aNo">Try a bit longer</button></div></div>`;
      h += `<div class="bubble-wrap" aria-hidden="true"><div class="bubble" id="aBubble"></div></div>`;
      // the facilitator explains the microphone, volume and silent mode out loud; the phone only starts
      if (!sound.on && sound.check !== "failed") h += `<div class="ph-actions"><button class="btn primary" id="aListen">Start</button></div>`;
      if (sound.check === "failed") h += `<div class="a1-check bad"><p><b>We couldn't hear your phone.</b></p><p>Is the volume up and silent mode off? Then try again. Or ask your group to search by sight.</p></div>
        <div class="ph-actions"><button class="btn primary" id="aListen">Try again</button></div>`;
      if (sound.on && sound.check === "checking") h += `<p class="a1-switched" id="aHint">Listening to itself…</p>`;
      if (sound.on && sound.check === "ok") h += `<p class="ph-text" id="aHint" style="text-align:center">Your phone works. Walk around: the bubble warms up as you come closer to your group.</p>`;
      const waiting = g.proposal && g.proposal.by === myId;
      h += `<div class="ph-actions"><button class="btn ghost" id="aPropose" ${waiting ? "disabled" : ""}>${waiting ? "Waiting for your group to agree…" : "My phone is a bit confused. Let's search by sight."}</button></div>`;
    }
  }
  h += whereBtn();
  // keep what someone is typing when the screen refreshes
  const typing = document.activeElement && document.activeElement.id === "aName" ? document.activeElement.value : null;
  phone.innerHTML = h;
  if (typing != null && document.getElementById("aName")) { const i = document.getElementById("aName"); i.value = typing; i.focus(); }
  const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
  on("aJoined", () => send({ t: "joined", id: myId }));
  on("aListen", () => { sound.check = "checking"; sound.checkMax = 0; startSound(); });
  on("aPropose", () => send({ t: "propose-visual", id: myId }));
  on("aYes", () => send({ t: "answer-visual", id: myId, yes: true }));
  on("aNo", () => { a1Dismissed = g.proposal && g.proposal.at; renderPhone(); });
  phone.querySelectorAll(".a1-circle:not(.on)").forEach(b => b.onclick = () => { b.classList.add("on"); b.disabled = true; send({ t: "tap", id: myId }); });
  const nameIn = document.getElementById("aName");
  const saveName = () => { const v = nameIn.value.trim(); if (v) send({ t: "group-name", id: myId, name: v }); };
  on("aNameOk", saveName); if (nameIn) nameIn.onkeydown = (e) => { if (e.key === "Enter") saveName(); };
  return true;
}

/* ---------- sound: three inaudible tones per phone, shared measurements ---------- */
// Member m of group g sends two tones (17.4–19.4 kHz). Group mates sit 200 Hz or more apart, so a phone's own
// loud tone never spills into the tone it listens for. Different groups sit close together: they are never compared.
const a1Tones = (g, m) => [0, 1].map(k => 17400 + k * 1100 + m * 200 + (g % 8) * 22);
const sound = { on: false, ctx: null, oscs: [], gain: null, analyser: null, data: null, stream: null, raf: 0, heard: {}, hold: [], smooth: 0, warmth: 0, hotSince: {}, lastSend: 0 };
async function startSound() {
  if (sound.on) return;
  try {
    try { if (navigator.audioSession) navigator.audioSession.type = "play-and-record"; } catch (e) {}
    sound.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const st = sound.stream.getAudioTracks()[0].getSettings ? sound.stream.getAudioTracks()[0].getSettings() : {};
    const AC = window.AudioContext || window.webkitAudioContext;
    try { sound.ctx = st.sampleRate ? new AC({ sampleRate: st.sampleRate }) : new AC(); } catch (e) { sound.ctx = new AC(); }
    await sound.ctx.resume();
    sound.gain = sound.ctx.createGain(); sound.gain.gain.value = 0; sound.gain.connect(sound.ctx.destination);
    sound.oscs = [0, 1].map(() => { const o = sound.ctx.createOscillator(), og = sound.ctx.createGain(); og.gain.value = 1 / 2; o.connect(og).connect(sound.gain); o.start(); return o; });
    sound.gain.gain.setTargetAtTime(0.85, sound.ctx.currentTime, 0.6);
    const src = sound.ctx.createMediaStreamSource(sound.stream);
    sound.analyser = sound.ctx.createAnalyser(); sound.analyser.fftSize = 16384; sound.analyser.smoothingTimeConstant = 0.5;
    src.connect(sound.analyser); sound.data = new Float32Array(sound.analyser.frequencyBinCount);
    sound.on = true; retune();
    try { sound.wake = await navigator.wakeLock?.request("screen"); } catch (e) {}
    renderPhone(); soundLoop();
  } catch (e) { msgA1("The microphone could not start. Allow it, or ask your group to search by sight."); }
}
function stopSound() {
  if (!sound.on) return;
  cancelAnimationFrame(sound.raf);
  sound.oscs.forEach(o => { try { o.stop(); } catch (e) {} }); sound.oscs = [];
  if (sound.stream) sound.stream.getTracks().forEach(t => t.stop());
  try { sound.ctx.close(); } catch (e) {}
  try { sound.wake && sound.wake.release(); } catch (e) {}
  Object.assign(sound, { on: false, ctx: null, analyser: null, stream: null, hold: [], smooth: 0, warmth: 0, hotSince: {} });
}
function retune() {
  const g = myGroup(); if (!sound.on || !g) return;
  const f = a1Tones(groupIndex(g), g.members.indexOf(myId));
  sound.oscs.forEach((o, i) => o.frequency.setTargetAtTime(f[i], sound.ctx.currentTime, 0.02));
}
function msgA1(t) { const el = document.getElementById("aHint"); if (el) el.textContent = t; else msg(t); }
function snrAtA1(f) {
  const b = Math.round(f / (sound.ctx.sampleRate / sound.analyser.fftSize)), d = sound.data;
  let peak = -Infinity; for (let i = b - 2; i <= b + 2; i++) if (Number.isFinite(d[i])) peak = Math.max(peak, d[i]);
  const side = []; for (let i = b - 50; i <= b + 50; i++) if (Math.abs(i - b) > 5 && Number.isFinite(d[i])) side.push(d[i]);
  if (!side.length || !Number.isFinite(peak)) return 0;
  side.sort((x, y) => x - y);
  return Math.max(0, peak - side[Math.floor(side.length / 2)]);
}
function snrOf(g, m) {
  const p = a1Tones(g, m).reduce((a, f) => a + Math.pow(10, snrAtA1(f) / 10), 0) / 2;
  return Math.max(0, 10 * Math.log10(p));
}
function soundLoop() {
  if (!sound.on) return;
  const g = myGroup();
  if (!g || S.phase !== "search" || g.complete || searchByAll(g)) { stopSound(); return; }
  sound.analyser.getFloatFrequencyData(sound.data);
  // the check: for two and a half seconds the phone only listens to its own tone
  if (sound.check === "checking") {
    sound.checkStart ||= performance.now();
    sound.checkMax = Math.max(sound.checkMax || 0, snrOf(groupIndex(g), g.members.indexOf(myId)));
    if (performance.now() - sound.checkStart > 2500) {
      const ok = sound.checkMax >= 15; sound.checkStart = 0;
      if (ok) { sound.check = "ok"; renderPhone(); }
      else { sound.check = "failed"; stopSound(); renderPhone(); return; }
    }
    sound.raf = requestAnimationFrame(soundLoop); return;
  }
  const gi = groupIndex(g), mine = componentOf(g, myId), lv = {}; let best = 0;
  const now = performance.now();
  g.members.forEach((id, mm) => {
    if (id === myId) return;
    const own = snrOf(gi, mm); lv[id] = Math.round(own);
    const rep = sound.heard[id] && now - sound.heard[id].at < 1500 ? (sound.heard[id].lv[myId] || 0) : 0;
    const link = Math.max(own, rep);
    if (!mine.has(id)) {
      best = Math.max(best, link);
      // found: close together for a moment
      if (link >= S.foundDb) { sound.hotSince[id] ||= now; if (now - sound.hotSince[id] > 2000) { send({ t: "found", id: myId, other: id }); sound.hotSince[id] = now + 5000; } }
      else delete sound.hotSince[id];
    }
  });
  if (now - sound.lastSend > 300) { send({ t: "hear", id: myId, lv }); sound.lastSend = now; }
  sound.hold.push(best); if (sound.hold.length > 70) sound.hold.shift();
  const held = sound.hold.slice().sort((x, y) => x - y)[Math.floor(sound.hold.length * 0.7)];
  sound.smooth += (held - sound.smooth) * (held > sound.smooth ? 0.25 : 0.04);
  const fade = Math.max(0, Math.min(1, (sound.smooth - 5) / 7));
  const w = Math.max(0, Math.min(1, ((sound.smooth - 8) / (S.foundDb - 8)) * fade));
  sound.warmth += (w - sound.warmth) * (w > sound.warmth ? 0.2 : 0.04);
  const bb = document.getElementById("aBubble");
  if (bb) { bb.style.background = warmColor(sound.warmth); bb.style.transform = `scale(${(0.62 + 0.68 * Math.pow(sound.warmth, 1.4)).toFixed(3)})`; }
  sound.raf = requestAnimationFrame(soundLoop);
}
// cold blue, soft beige, warm orange, hot red
const WARM = [[0, [143, 178, 212]], [0.45, [214, 204, 184]], [0.75, [232, 166, 78]], [1, [212, 85, 63]]];
function warmColor(t) {
  for (let i = 1; i < WARM.length; i++) if (t <= WARM[i][0]) {
    const [t0, a] = WARM[i - 1], [t1, b] = WARM[i], k = (t - t0) / (t1 - t0);
    return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(",")})`;
  }
  return "rgb(212,85,63)";
}

/* ---------- the shared screen ---------- */
// During the search the portraits stay in one mixed field. Everyone who has found each other moves
// next to each other in reading order, so connected portraits slide together without covering others.
function searchArrange(items) {
  const base = new Map(items.map((p, i) => [p.key, i]));
  const anchor = new Map();
  for (const g of S.groups || []) {
    const seen = new Set();
    for (const id of g.members) {
      if (seen.has(id)) continue;
      const comp = [...componentOf(g, id)]; comp.forEach(x => seen.add(x));
      if (comp.length < 2) continue;
      const a = Math.min(...comp.map(x => base.get("live-" + x) ?? 1e9));
      comp.forEach(x => anchor.set("live-" + x, a));
    }
  }
  return items.slice().sort((p, q) => ((anchor.get(p.key) ?? base.get(p.key)) - (anchor.get(q.key) ?? base.get(q.key))) || (base.get(p.key) - base.get(q.key)));
}
let linkAnim = 0;
function drawLinks() {
  // lines are redrawn for a moment while the portraits slide
  const until = performance.now() + 1100;
  cancelAnimationFrame(linkAnim);
  const frame = () => { paintLinks(); if (performance.now() < until) linkAnim = requestAnimationFrame(frame); };
  frame();
}
// Which lines show: during the search, this round's encounters (solid) and earlier rounds (dotted);
// on the overview all encounters stay, as one tangle; in activity 3 only when the facilitator brings them back.
function visibleLinks() {
  const out = [], seen = new Set();
  const add = (a, b, cls) => { const k = a < b ? a + "|" + b : b + "|" + a; if (seen.has(k) || !S.live.has(a) || !S.live.has(b)) return; seen.add(k); out.push([a, b, cls]); };
  // only when the portraits stand together: across sorted columns the lines would only confuse
  // during the search the lines are always there; afterwards the facilitator shows or hides them
  if (S.mode !== "together" || (S.phase !== "search" && !S.screenLinks)) return out;
  // a group that has found each other is connected all round, not only along the taps
  for (const g of S.groups || []) {
    const pairs = g.complete ? g.members.flatMap((a, i) => g.members.slice(i + 1).map(b => [a, b])) : g.found;
    for (const [a, b] of pairs) add(a, b, S.phase === "search" ? "link" : "link soft");
  }
  for (const h of S.history || []) if (h.found) add(h.a, h.b, S.phase === "search" ? "link old" : "link soft");
  return out;
}
// pairs who carry the same sign in a category whose sign and category both got a name; a category
// that everyone shares is left out, since it would link everyone with everyone
function signLinks() {
  const out = [], a3 = S.a3; if (!a3 || !a3.codes) return out;
  const ids = Object.keys(a3.codes).filter(id => S.live.has(id));
  a3.cats.forEach((c, ci) => {
    if (c.codes.length < 2 || !a3.labels.cats[ci]) return;
    c.codes.forEach((_, j) => {
      if (!a3.labels.codes[ci][j]) return;
      const same = ids.filter(id => a3.codes[id][ci] === j);
      same.forEach((a, i) => same.slice(i + 1).forEach(b => out.push([a, b])));
    });
  });
  return out;
}
function paintLinks() {
  const svg = document.getElementById("links"); if (!svg) return;
  svg.innerHTML = "";
  const st = stage.getBoundingClientRect();
  const center = (id) => { const el = cards.get("live-" + id); if (!el) return null; const b = el.getBoundingClientRect(); return [b.left - st.left + b.width / 2, b.top - st.top + b.width * 0.45]; };
  for (const [a, b, cls] of visibleLinks()) {
    const p = center(a), q = center(b); if (!p || !q) continue;
    // a straight line, drawn by hand: a tiny wobble in the middle, the same every time for this pair
    const h = hashStr(a < b ? a + b : b + a), len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len, w = ((h % 7) - 3) * 0.7;
    const m1 = [p[0] + (q[0] - p[0]) * 0.33 + nx * w, p[1] + (q[1] - p[1]) * 0.33 + ny * w];
    const m2 = [p[0] + (q[0] - p[0]) * 0.66 - nx * w * 0.6, p[1] + (q[1] - p[1]) * 0.66 - ny * w * 0.6];
    const l = document.createElementNS("http://www.w3.org/2000/svg", "path");
    l.setAttribute("d", `M${p[0].toFixed(1)} ${p[1].toFixed(1)} L${m1[0].toFixed(1)} ${m1[1].toFixed(1)} L${m2[0].toFixed(1)} ${m2[1].toFixed(1)} L${q[0].toFixed(1)} ${q[1].toFixed(1)}`);
    // pairs who found each other in more than one round get a firmer line
    const times = cls.includes("soft") ? (S.history || []).filter(x => x.found && ((x.a === a && x.b === b) || (x.a === b && x.b === a))).length : 0;
    // in the network after the search: lines within a close-knit group firmer, lines between groups fainter
    const ca = S.clusterOf && S.clusterOf.get("live-" + a), cb = S.clusterOf && S.clusterOf.get("live-" + b);
    const tie = ca == null || cb == null ? "" : ca === cb ? " within" : " between";
    l.setAttribute("class", cls + (times >= 3 ? " w3" : times === 2 ? " w2" : "") + (cls.includes("soft") ? tie : "")); svg.appendChild(l);
  }
}
// A group's name looks for a free spot: under its patch, above it, or beside it, wherever no line and no
// other portrait runs through it. Where every spot is taken it stays under the patch; its pale backing
// keeps it readable over the lines.
function placeLabelFree(lab, x0, x1, own) {
  const w = lab.offsetWidth, h = lab.offsetHeight, W = stage.clientWidth, Hs = stage.clientHeight;
  let y0 = Infinity, y1 = -Infinity;
  for (const p of own) { y0 = Math.min(y0, p.y + p.s * 0.05); y1 = Math.max(y1, p.y + p.s * 0.8); }
  // where the portraits are going (they may still be gliding there)
  const center = (id) => { const el = cards.get("live-" + id), p = el && el._pos; return p ? [p.x + p.s / 2, p.y + p.s * 0.9 * 0.45] : null; };
  const segs = visibleLinks().map(([a, b]) => [center(a), center(b)]).filter(([p, q]) => p && q);
  const ownSet = new Set(own);
  const boxes = [...cards.values()].map(el => el._pos).filter(p => p && !ownSet.has(p)).map(p => [p.x + p.s * 0.1, p.y + p.s * 0.05, p.x + p.s * 0.9, p.y + p.s * 0.85]);
  const mid = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // candidates by their centre point: below, above, right, left
  const spots = [[mid, y1 + 2], [mid, y0 - h - 4], [x1 + w / 2 + 8, cy - h / 2], [x0 - w / 2 - 8, cy - h / 2]];
  const hits = ([cx, top]) => {
    const r = [cx - w / 2 - 4, top - 2, cx + w / 2 + 4, top + h + 2];
    if (r[0] < 0 || r[2] > W || r[1] < 0 || r[3] > Hs) return 1e6;
    let n = 0;
    for (const [p, q] of segs) for (let t = 0; t <= 1; t += 0.04) { const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) { n++; break; } }
    for (const b of boxes) if (b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1]) n += 3;
    return n;
  };
  let best = spots[0], bh = hits(spots[0]);
  for (const sp of spots.slice(1)) { if (bh === 0) break; const k = hits(sp); if (k < bh) { best = sp; bh = k; } }
  lab.style.left = best[0] + "px"; lab.style.top = best[1] + "px";
}
function renderGroupLabels() {
  document.querySelectorAll(".a1-label, .a1-here").forEach(e => e.remove());
  if (S.phase !== "search") return;
  for (const g of S.groups || []) {
    const els = g.members.map(id => cards.get("live-" + id)).filter(Boolean);
    if (!els.length) continue;
    if (g.complete) {
      // the group stands together as a patch: its name goes under the patch
      let x0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of els.map(el => el._pos).filter(Boolean)) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + p.s); y1 = Math.max(y1, p.y + p.s * 0.8); }
      const lab = document.createElement("div");
      lab.className = "a1-label" + (g.name ? " named" : "");
      lab.textContent = g.name || g.placeholder;
      lab.style.cssText = `left:${(x0 + x1) / 2}px;top:${y1 + 2}px;`;
      stage.appendChild(lab);
      placeLabelFree(lab, x0, x1, els.map(el => el._pos).filter(Boolean));
    }
  }
  for (const id of S.late || []) {
    const el = cards.get("live-" + id); if (!el || !el._pos) continue;
    const t = document.createElement("div"); t.className = "a1-here"; t.textContent = "You are here! ↓";
    t.style.cssText = `left:${el._pos.x + el._pos.s / 2}px;top:${el._pos.y - 6}px;`;
    stage.appendChild(t);
  }
}
function a1Banner() {
  const b = document.getElementById("a1Banner"); if (!b) return;
  if (S.phase === "lifted") { b.innerHTML = `<strong>${A3_TEXT.title}</strong><span>${A3_TEXT.body}</span>`; b.hidden = false; return; }
  if (S.phase === "closing") { b.innerHTML = `<strong>Thank you for re-imagining the other at the table.</strong><span>Every line is a moment where you found each other.<br>Think of all the possibilities for connection!</span>`; b.hidden = false; return; }
  if (S.phase !== "search") { b.hidden = true; return; }
  b.innerHTML = `<strong>${A1_TEXT.title}</strong><span>${A1_TEXT.body}</span>`;
  b.hidden = false;
}

/* ---------- facilitator commands (screen toolbar and the /host remote) ---------- */
function hostCmd(cmd, extra = {}) { if (!send({ t: "host", cmd, pin: hostPin, ...extra })) renderHostTools("No connection right now."); }
const linksBtn = () => `<button class="btn" id="hLinks" aria-pressed="${S.screenLinks}">${S.screenLinks ? "Hide our connections" : "Show our connections"}</button>`;
function hostPhaseButtons() {
  if (S.phase !== "search") return hostPhaseButtonsPart() + linksBtn();
  return hostPhaseButtonsPart();
}
function hostPhaseButtonsPart() {
  if (S.phase === "search") return `<button class="btn primary" id="hNewRound">New round</button><button class="btn ghost" id="hVisual" aria-pressed="${S.allVisual}">Everyone by sight</button><button class="btn ghost" id="hEnd">Back to all portraits</button>`;
  if (S.phase === "lifted") return `<button class="btn ghost" id="hFree">Free all roles</button><button class="btn ghost" id="hUnlift">Back to all portraits</button><button class="btn ghost" id="hClose">Close the workshop</button>`;
  if (S.phase === "closing") return `<button class="btn ghost" id="hUnclose">Back to all portraits</button>`;
  return `<button class="btn primary" id="hStart">${S.round ? "Find each other again" : "Find each other"}</button><button class="btn" id="hLift">Lift the code</button><button class="btn ghost" id="hClose">Close the workshop</button>`;
}
// the shared screen: row two holds the three parts of the workshop (the current one dark,
// the ones that cannot be reached from here light grey), row three what the current part offers
function hostPhaseRow() {
  const ph = S.phase, can = {
    search: ph === "lobby", lift: ph === "lobby", close: ph === "lobby" || ph === "lifted",
  };
  const b = (id, label, key, cur) => `<button class="btn" id="${id}" ${cur ? 'aria-current="step" disabled' : can[key] ? "" : "disabled"}>${label}</button>`;
  return b("hStart", S.round ? "Find each other again" : "Find each other", "search", ph === "search")
    + b("hLift", "Lift the code", "lift", ph === "lifted")
    + b("hClose", "Close the workshop", "close", ph === "closing")
    + (ph !== "search" && ((S.history || []).some(h => h.found) || (S.groups || []).some(g => g.found.length)) ? `<span class="sep"></span>${linksBtn()}` : "");
}
function hostSubRow() {
  if (S.phase === "search") return `<button class="btn primary" id="hNewRound">New round</button><button class="btn ghost" id="hVisual" aria-pressed="${S.allVisual}">Everyone by sight</button><button class="btn ghost" id="hEnd">Back to all portraits</button>`;
  if (S.phase === "lifted") return `<button class="btn ghost" id="hFree">Free all roles</button><button class="btn ghost" id="hUnlift">Back to all portraits</button>`;
  if (S.phase === "closing") return `<button class="btn ghost" id="hUnclose">Back to all portraits</button><button class="btn" id="hPrinter" aria-pressed="${!!PR.dev}">${PR.dev ? "Printer connected" : "Connect the printer"}</button>${PR.dev || (S.prints || []).length ? `<span class="host-note">${esc(printerLine())}</span>` : ""}`;
  return "";
}
function bindHostPhaseButtons(root) {
  if (root.querySelector("#hPrinter")) root.querySelector("#hPrinter").onclick = () => { if (!PR.dev) prConnect(); };
  const on = (id, f) => { const el = root.querySelector("#" + id); if (el) el.onclick = f; };
  on("hStart", () => hostCmd("start-search"));
  on("hNewRound", () => hostCmd("new-round"));
  on("hVisual", () => hostCmd("all-visual"));
  on("hEnd", () => hostCmd("end-search"));
  on("hLift", () => hostCmd("lift"));
  on("hUnlift", () => hostCmd("unlift"));
  on("hFree", () => hostCmd("free-roles"));
  on("hLinks", () => hostCmd("links"));
  on("hClose", () => hostCmd("close"));
  on("hUnclose", () => hostCmd("unclose"));
}

/* ---------- the facilitator's remote on a phone: /host ---------- */
function hostPrinterCard() {
  const pr = S.printer || {}, q = S.prints || [];
  const name = (j) => j.id === "test" ? "Test ticket" : (S.live.get(j.id) || {}).name || "someone";
  const state = !pr.connected ? "Not connected. Connect it on the shared screen, under Close the workshop (in Chrome or Edge)."
    : pr.paused ? `Paused. ${esc(pr.name)} waits until you resume.` : pr.busy ? `Printing for ${esc(pr.busy)}…` : `${esc(pr.name)} is ready.`;
  return `<div class="host-card"><b>Printer</b><p class="ph-text">${state}${pr.note ? `<br>Last problem: ${esc(pr.note)}` : ""}</p>
    <ul class="host-groups">${q.map(j => `<li>${esc(name(j))} <span class="ph-text">${new Date(j.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span> <button class="btn ghost" data-skip="${esc(j.id + "@" + j.at)}">Skip</button></li>`).join("") || `<li class="ph-text">No tickets waiting.</li>`}</ul>
    <div class="host-buttons"><button class="btn${pr.paused ? " primary" : ""}" id="hPrPause">${pr.paused ? "Resume printing" : "Pause printing"}</button><button class="btn ghost" id="hPrTest">Print a test ticket</button></div></div>`;
}
let hostNote = "";
function renderHost() {
  const el = document.getElementById("hostApp"); if (!el) return;
  if (!host) {
    el.innerHTML = `<h2>Facilitator</h2><p class="ph-text">${hasPin ? "Enter your PIN to control the shared screen from this phone." : "Choose a PIN (4 to 8 digits). You will use it on the shared screen too."}</p>
      <input class="name-in" id="hPin" type="password" inputmode="numeric" autocomplete="off"><div class="ph-actions"><button class="btn primary" id="hPinOk">${hasPin ? "Unlock" : "Set PIN"}</button></div>
      ${hostNote ? `<div class="status">${esc(hostNote)}</div>` : ""}`;
    const go = () => { hostPin = document.getElementById("hPin").value.trim(); send({ t: "host", cmd: hasPin ? "check" : "setpin", pin: hostPin }); };
    document.getElementById("hPinOk").onclick = go; document.getElementById("hPin").onkeydown = (e) => { if (e.key === "Enter") go(); };
    return;
  }
  const groups = S.groups || [], done = groups.filter(g => g.complete).length;
  el.innerHTML = `<div class="ph-top"><span class="homelink">Facilitator</span><span>${S.live.size} portraits · ${onlineIds.size} phones online</span></div>
    ${hostNote ? `<div class="status">${esc(hostNote)}</div>` : ""}
    <div class="host-card"><b>Shared screen</b><div class="host-buttons"><button class="btn" id="hQr" aria-pressed="${S.screenQr}">${S.screenQr ? "Hide the join code" : "Let others join"}</button></div></div>
    <div class="host-card"><b>${S.phase === "search" ? `Round ${S.round}: finding each other` : S.phase === "lifted" ? "The code is lifted" : S.phase === "closing" ? "Closing the workshop" : "All portraits"}</b>
      ${S.phase === "search" ? `<p class="ph-text">${done} of ${groups.length} groups have found each other.</p><ul class="host-groups">${groups.map(g => `<li><span class="dot" style="background:${GROUP_COLORS[groupIndex(g) % 8]}"></span>${esc(g.name || g.placeholder)} <small>${g.members.map(nameOf).map(esc).join(", ")}${g.complete ? " · complete" : ""}${g.visual ? " · by sight" : ""}</small></li>`).join("")}</ul>` : ""}
      <div class="host-buttons">${hostPhaseButtons()}</div></div>
    <div class="host-card"><b>Sound</b><label class="ph-text">A pair counts as found when their tones are this loud (dB above the noise): <b id="hDbVal">${S.foundDb}</b>
      <input type="range" id="hDb" min="15" max="55" value="${S.foundDb}"></label><p class="ph-text">Lower it if people stand together but are not found; raise it if people are found too far apart.</p></div>
    ${hostPrinterCard()}
    <div class="host-card"><b>Staying in touch</b><p class="ph-text">${S.contactCount} people left an email address · ${S.printCount} asked for a printed ticket.</p><div class="host-buttons"><button class="btn" id="hContacts">Show email addresses</button></div><div id="hContactList"></div></div>
    <div class="host-card"><b>After the workshop</b><div class="host-buttons"><button class="btn ghost" id="hClear">Delete everything</button><button class="btn ghost" id="hLock">Log out on this phone</button></div></div>`;
  bindHostPhaseButtons(el);
  const on = (id, f) => { const x = document.getElementById(id); if (x) x.onclick = f; };
  on("hPrPause", () => hostCmd("print-pause", { on: !(S.printer || {}).paused }));
  on("hPrTest", () => hostCmd("print-test"));
  el.querySelectorAll("[data-skip]").forEach(b => b.onclick = () => { const [id, at] = b.dataset.skip.split("@"); hostCmd("print-done", { id, at: +at }); });
  on("hQr", () => hostCmd("qr", { on: !S.screenQr }));
  on("hContacts", () => hostCmd("contacts"));
  on("hLock", () => { host = false; hostPin = ""; try { localStorage.removeItem("lou-pin"); } catch (e) {} renderHost(); });
  on("hClear", () => { const b = document.getElementById("hClear"); if (b.dataset.sure) hostCmd("clear"); else { b.dataset.sure = "1"; b.textContent = "Tap again to delete all portraits and groups"; } });
  const r = document.getElementById("hDb");
  r.oninput = () => document.getElementById("hDbVal").textContent = r.value;
  r.onchange = () => hostCmd("found-db", { value: +r.value });
}

/* ---------- the closing on the phone ---------- */
const closing = { email: null, asked: false, note: "" };
function renderClosingPhone() {
  stopSound();
  if (!closing.asked) { closing.asked = true; send({ t: "mine", id: myId }); }
  const p = S.live.get(myId); if (!p) return false;
  let h = `<div class="ph-top"><span class="homelink">Hosting Data Portraits</span></div>
    <h2 style="font-size:34px">Thank you</h2>
    <p class="ph-text" style="font-size:18px">for re-imagining the other at the table.</p>
    <div class="ph-portrait">${portraitSVG({ ...p, seed: hashStr(myId) }, identity, { label: "Your portrait" })}</div>
    <div class="ph-actions"><button class="btn primary" id="cPrint">Let me take my insights home</button></div>
    <div class="host-card"><b>Stay in touch</b>`;
  if (closing.email) h += `<p class="ph-text">We will let you know at <b>${esc(closing.email)}</b> when this project takes its next steps.</p><div class="ph-actions"><button class="btn ghost" id="cRemove">Remove my address</button></div>`;
  else h += `<p class="ph-text">Would you like to hear when this project takes its next steps? Leave your email address.</p>
      <input class="name-in" id="cEmail" type="email" autocomplete="email" inputmode="email" placeholder="you@example.org">
      <div class="ph-actions"><button class="btn" id="cSend">Keep me posted</button></div>
      <p class="ph-text" style="font-size:13px">We only use it to tell you about this project. You can remove it here at any time.</p>`;
  h += `</div><div id="pMsg">${closing.note ? `<div class="status">${esc(closing.note)}</div>` : ""}</div>`;
  const typing = document.activeElement && document.activeElement.id === "cEmail" ? document.activeElement.value : null;
  phone.innerHTML = h + whereBtn();
  if (typing != null && document.getElementById("cEmail")) { const i = document.getElementById("cEmail"); i.value = typing; i.focus(); }
  const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
  on("cPrint", () => send({ t: "print", id: myId }));
  on("cSend", () => { const v = document.getElementById("cEmail").value.trim(); if (v) send({ t: "contact", id: myId, email: v }); });
  on("cRemove", () => send({ t: "contact-remove", id: myId }));
  return true;
}
function closingReply(d) {
  if (d.t === "mine") closing.email = d.contact || null;
  if (d.t === "contact-ok") { closing.email = (document.getElementById("cEmail") || {}).value || closing.email; closing.note = "Thank you! We'll keep you posted."; }
  if (d.t === "contact-removed") { closing.email = null; closing.note = "Your address has been removed."; }
  if (d.t === "print-ok") closing.note = "Thank you! Your ticket is on its way to the printer.";
  if (S.phase === "closing") renderPhone();
}
function showContacts(list) {
  const el = document.getElementById("hContactList"); if (!el) return;
  if (!list.length) { el.innerHTML = `<p class="ph-text">No addresses yet.</p>`; return; }
  const text = list.map(c => `${c.name}, ${c.email}`).join("\n");
  el.innerHTML = `<textarea class="name-in" rows="${Math.min(10, list.length + 1)}" readonly style="font-size:14px">${esc(text)}</textarea>`;
}
