/* ================= activity 1: find your group ================= */
// Everyone gets a group of 3 to 5. Phones find each other by inaudible tones (or by sight),
// the shared screen draws a line for every encounter and lets the portraits slide together.

const GROUP_COLORS = ["#E07A5F", "#3D8B8A", "#E9B44C", "#7B6BB0", "#5A9E5B", "#D96C9B", "#4F7CB8", "#B5813B"];
const A1_TEXT = {
  title: "Somewhere in this room, portrait-relatives are to be found.",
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

/* ---------- the phone ---------- */
let a1Dismissed = null;   // a visual-search proposal this phone said "keep listening" to
function renderSearchPhone() {
  const g = myGroup(); if (!g) return false;
  const gi = groupIndex(g), color = GROUP_COLORS[gi % GROUP_COLORS.length];
  const mine = componentOf(g, myId);
  const portrait = (id, opt = {}) => portraitSVG({ ...S.live.get(id), seed: hashStr(id) }, identity, { label: nameOf(id), ...opt });
  const late = (S.late || []).includes(myId);
  let h = `<div class="ph-top"><span class="homelink">Layers of Us</span></div>`;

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
      h += `<p class="a1-switched">${g.visual && !S.allVisual ? "Your group decided to find each other by sight." : "Everyone searches by sight now."} Look for this sign in others!</p>
        <div class="a1-beacon" style="background:${color}"><svg viewBox="0 0 24 24" aria-hidden="true" style="color:#fff">${signShape(gi % 8, 12, 12, 7)}</svg></div>
        <p class="ph-text" style="text-align:center">Found someone? Tap a circle.</p>
        <div class="a1-collection">${others.map((_, i) => `<button class="a1-circle ${i < taps ? "on" : ""}" ${i < taps ? "disabled" : ""} aria-label="${i < taps ? "Found" : "Tap when you found someone"}"></button>`).join("")}</div>`;
    } else {
      h += `<div class="a1-collection">${found.map(id => `<figure class="pop">${portrait(id)}</figure>`).join("")}${missing.map(() => `<figure class="ghost"><span></span></figure>`).join("")}</div>`;
      if (proposal) h += `<div class="a1-proposal"><p><b>One of yours cannot hear!</b></p><div class="ph-actions"><button class="btn primary" id="aYes">Let's search by sight</button><button class="btn" id="aNo">Try a bit longer</button></div></div>`;
      h += `<div class="bubble-wrap" aria-hidden="true"><div class="bubble" id="aBubble"></div></div>`;
      if (!sound.on) h += `<div class="ph-actions"><button class="btn primary" id="aListen">Start searching</button></div>`;
      const waiting = g.proposal && g.proposal.by === myId;
      h += `<div class="ph-actions"><button class="btn ghost" id="aPropose" ${waiting ? "disabled" : ""}>${waiting ? "Waiting for your group to agree…" : "My phone is a bit confused. Let's search by sight."}</button></div>`;
    }
  }
  // keep what someone is typing when the screen refreshes
  const typing = document.activeElement && document.activeElement.id === "aName" ? document.activeElement.value : null;
  phone.innerHTML = h;
  if (typing != null && document.getElementById("aName")) { const i = document.getElementById("aName"); i.value = typing; i.focus(); }
  const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
  on("aJoined", () => send({ t: "joined", id: myId }));
  on("aListen", () => startSound());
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
function paintLinks() {
  const svg = document.getElementById("links"); if (!svg) return;
  svg.innerHTML = "";
  if (S.phase !== "search") return;
  const st = stage.getBoundingClientRect();
  const center = (id) => { const el = cards.get("live-" + id); if (!el) return null; const b = el.getBoundingClientRect(); return [b.left - st.left + b.width / 2, b.top - st.top + b.width * 0.45]; };
  const line = (a, b, cls) => { const p = center(a), q = center(b); if (!p || !q) return; const l = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2 - Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.12;
    l.setAttribute("d", `M${p[0]} ${p[1]} Q${mx} ${my} ${q[0]} ${q[1]}`); l.setAttribute("class", cls); svg.appendChild(l); };
  for (const h of S.history || []) if (h.found) line(h.a, h.b, "link old");
  if (S.phase === "search") for (const g of S.groups || []) for (const [a, b] of g.found) line(a, b, "link");
}
function renderGroupLabels() {
  document.querySelectorAll(".a1-label, .a1-here").forEach(e => e.remove());
  if (S.phase !== "search") return;
  for (const g of S.groups || []) {
    const els = g.members.map(id => cards.get("live-" + id)).filter(Boolean);
    if (!els.length) continue;
    if (g.complete) {
      // a group can run over two rows: put its name under the row that holds most of its members
      const rows = new Map();
      for (const el of els) { const p = el._pos; if (!p) continue; const k = Math.round(p.y); (rows.get(k) || rows.set(k, []).get(k)).push(p); }
      const row = [...rows.values()].sort((a, b) => b.length - a.length)[0] || [];
      let x0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of row) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + p.s); y1 = Math.max(y1, p.y + p.s * 0.8); }
      const lab = document.createElement("div");
      lab.className = "a1-label" + (g.name ? " named" : "");
      lab.textContent = g.name || g.placeholder;
      lab.style.cssText = `left:${(x0 + x1) / 2}px;top:${y1 + 2}px;`;
      stage.appendChild(lab);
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
  if (S.phase !== "search") { b.hidden = true; return; }
  b.innerHTML = `<strong>${A1_TEXT.title}</strong><span>${A1_TEXT.body}</span>`;
  b.hidden = false;
}

/* ---------- facilitator commands (screen toolbar and the /host remote) ---------- */
function hostCmd(cmd, extra = {}) { if (!send({ t: "host", cmd, pin: hostPin, ...extra })) renderHostTools("No connection right now."); }
function hostPhaseButtons() {
  if (S.phase === "search") return `<button class="btn primary" id="hNewRound">New round</button><button class="btn ghost" id="hVisual" aria-pressed="${S.allVisual}">Everyone by sight</button><button class="btn ghost" id="hEnd">Back to all portraits</button>`;
  if (S.phase === "lifted") return `<button class="btn ghost" id="hFree">Free all roles</button><button class="btn ghost" id="hUnlift">Back to all portraits</button>`;
  return `<button class="btn primary" id="hStart">${S.round ? "Find each other again" : "Find each other"}</button>${S.round ? `<button class="btn" id="hLift">Lift the code</button>` : ""}`;
}
function bindHostPhaseButtons(root) {
  const on = (id, f) => { const el = root.querySelector("#" + id); if (el) el.onclick = f; };
  on("hStart", () => hostCmd("start-search"));
  on("hNewRound", () => hostCmd("new-round"));
  on("hVisual", () => hostCmd("all-visual"));
  on("hEnd", () => hostCmd("end-search"));
  on("hLift", () => hostCmd("lift"));
  on("hUnlift", () => hostCmd("unlift"));
  on("hFree", () => hostCmd("free-roles"));
}

/* ---------- the facilitator's remote on a phone: /host ---------- */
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
    <div class="host-card"><b>${S.phase === "search" ? `Round ${S.round}: finding each other` : S.phase === "lifted" ? "The code is lifted" : "All portraits"}</b>
      ${S.phase === "search" ? `<p class="ph-text">${done} of ${groups.length} groups have found each other.</p><ul class="host-groups">${groups.map(g => `<li><span class="dot" style="background:${GROUP_COLORS[groupIndex(g) % 8]}"></span>${esc(g.name || g.placeholder)} <small>${g.members.map(nameOf).map(esc).join(", ")}${g.complete ? " · complete" : ""}${g.visual ? " · by sight" : ""}</small></li>`).join("")}</ul>` : ""}
      <div class="host-buttons">${hostPhaseButtons()}</div></div>
    <div class="host-card"><b>Shared screen</b><div class="host-buttons"><button class="btn" id="hQr" aria-pressed="${S.screenQr}">${S.screenQr ? "Hide the join code" : "Let others join"}</button></div></div>
    <div class="host-card"><b>Sound</b><label class="ph-text">A pair counts as found when their tones are this loud (dB above the noise): <b id="hDbVal">${S.foundDb}</b>
      <input type="range" id="hDb" min="15" max="55" value="${S.foundDb}"></label><p class="ph-text">Lower it if people stand together but are not found; raise it if people are found too far apart.</p></div>
    ${hostNote ? `<div class="status">${esc(hostNote)}</div>` : ""}
    <div class="host-card"><b>After the workshop</b><div class="host-buttons"><button class="btn ghost" id="hClear">Delete everything</button><button class="btn ghost" id="hLock">Log out on this phone</button></div></div>`;
  bindHostPhaseButtons(el);
  const on = (id, f) => { const x = document.getElementById(id); if (x) x.onclick = f; };
  on("hQr", () => hostCmd("qr", { on: !S.screenQr }));
  on("hLock", () => { host = false; hostPin = ""; try { localStorage.removeItem("lou-pin"); } catch (e) {} renderHost(); });
  on("hClear", () => { const b = document.getElementById("hClear"); if (b.dataset.sure) hostCmd("clear"); else { b.dataset.sure = "1"; b.textContent = "Tap again to delete all portraits and groups"; } });
  const r = document.getElementById("hDb");
  r.oninput = () => document.getElementById("hDbVal").textContent = r.value;
  r.onchange = () => hostCmd("found-db", { value: +r.value });
}
