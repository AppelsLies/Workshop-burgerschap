// Print station: one browser (Chrome or Edge, on a laptop or an Android phone) holds the
// Bluetooth link to the receipt printer and prints every ticket participants ask for.
// The printer is an MXW01 ("cat printer"), 58 mm paper, 384 dots wide. Its protocol follows
// the MIT-licensed library github.com/clementvp/mxw01-thermal-printer.

const PR = {
  W: 384,
  dev: null, ctl: null, data: null,
  busy: false, auto: true, note: "", log: [], waiters: {}, status: null,
  done: new Set(JSON.parse(localStorage.getItem("lou-printed") || "[]")),
  dark: +(localStorage.getItem("lou-print-dark") || 80),
};
const PR_SERVICE = "0000ae30-0000-1000-8000-00805f9b34fb";
const PR_CRC = (() => { const t = []; for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff; t.push(c); } return t; })();
const prSleep = (ms) => new Promise(r => setTimeout(r, ms));
const prKey = (j) => j.id + "@" + j.at;

function prCmd(cmd, payload) {
  const p = Uint8Array.from(payload), out = new Uint8Array(8 + p.length);
  out.set([0x22, 0x21, cmd, 0x00, p.length & 0xff, p.length >> 8]); out.set(p, 6);
  let c = 0; for (const b of p) c = PR_CRC[(c ^ b) & 0xff];
  out[6 + p.length] = c; out[7 + p.length] = 0xff;
  return out;
}
function prWait(cmd, ms = 6000) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => { delete PR.waiters[cmd]; rej(new Error("The printer did not answer.")); }, ms);
    PR.waiters[cmd] = (p) => { clearTimeout(t); delete PR.waiters[cmd]; res(p); };
  });
}
function prNotify(ev) {
  const m = new Uint8Array(ev.target.value.buffer);
  if (m[0] !== 0x22 || m[1] !== 0x21) return;
  const cmd = m[2], len = m[4] | (m[5] << 8), p = m.slice(6, 6 + len);
  if (cmd === 0xa1 && p.length >= 7) {
    const b = p[6];
    PR.status = { paper: !(b & 0x04), cover: !!(b & 0x08), hot: !!(b & 0x20) };
  }
  if (PR.waiters[cmd]) PR.waiters[cmd](p);
}

async function prConnect() {
  if (!navigator.bluetooth) { PR.note = "This browser cannot use Bluetooth. Open this page in Chrome or Edge, on a laptop or an Android phone (not on an iPhone)."; return renderPrint(); }
  try {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [PR_SERVICE] }, { namePrefix: "MXW" }], optionalServices: [PR_SERVICE] });
    PR.note = "Connecting to " + (dev.name || "the printer") + "…"; renderPrint();
    const gatt = await dev.gatt.connect();
    const svc = await gatt.getPrimaryService(PR_SERVICE);
    PR.ctl = await svc.getCharacteristic("0000ae01-0000-1000-8000-00805f9b34fb");
    PR.data = await svc.getCharacteristic("0000ae03-0000-1000-8000-00805f9b34fb");
    const nt = await svc.getCharacteristic("0000ae02-0000-1000-8000-00805f9b34fb");
    await nt.startNotifications(); nt.addEventListener("characteristicvaluechanged", prNotify);
    dev.addEventListener("gattserverdisconnected", () => { PR.dev = null; PR.note = "The printer was disconnected. Switch it on and connect again."; renderPrint(); });
    PR.dev = dev; PR.note = "";
    try { await prControl(prCmd(0xa1, [0])); await prWait(0xa1, 3000); } catch (e) {}
  } catch (e) {
    PR.dev = null;
    PR.note = e.name === "NotFoundError" ? "No printer was chosen." : "Could not connect: " + e.message;
  }
  renderPrint(); prNext();
}
const prControl = (b) => PR.ctl.writeValueWithoutResponse ? PR.ctl.writeValueWithoutResponse(b) : PR.ctl.writeValue(b);
const prData = (b) => PR.data.writeValueWithoutResponse ? PR.data.writeValueWithoutResponse(b) : PR.data.writeValue(b);

// rows of a 1-bit canvas, 48 bytes each, leftmost dot in the lowest bit
function prRows(canvas) {
  const h = canvas.height, px = canvas.getContext("2d").getImageData(0, 0, PR.W, h).data;
  const out = new Uint8Array(Math.max(h, 90) * 48);
  for (let y = 0; y < h; y++) for (let x = 0; x < PR.W; x++) if (px[(y * PR.W + x) * 4] < 128) out[y * 48 + (x >> 3)] |= 1 << (x & 7);
  return out;
}
async function prSend(canvas) {
  const rows = prRows(canvas), lines = rows.length / 48;
  await prControl(prCmd(0xa2, [Math.round(PR.dark * 2.55)])); await prSleep(60);
  await prControl(prCmd(0xa1, [0]));
  try { await prWait(0xa1, 4000); } catch (e) {}
  if (PR.status && !PR.status.paper) throw new Error("The printer is out of paper.");
  if (PR.status && PR.status.cover) throw new Error("The printer's lid is open.");
  await prControl(prCmd(0xa9, [lines & 0xff, lines >> 8, 0x30, 0]));
  const ack = await prWait(0xa9);
  if (ack[0]) throw new Error("The printer refused the ticket. Try again in a moment.");
  for (let i = 0; i < rows.length; i += 48) { await prData(rows.slice(i, i + 48)); await prSleep(12); }
  await prControl(prCmd(0xad, [0]));
  await prWait(0xaa, 30000 + lines * 30);
}

// ---------- the ticket ----------
function prWrap(ctx, text, w) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const t = line ? line + " " + word : word;
      if (ctx.measureText(t).width > w && line) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}
function prPortraitImage(p) {
  const defs = document.querySelector("svg defs").innerHTML;
  let svg = portraitSVG({ ...p, name: "" }, identity, { static: true });
  svg = svg.replace("<svg ", `<svg width="400" height="328" color="#1C1B19" `)
    .replace(/(<svg[^>]*>)/, `$1<defs>${defs}</defs><style>.f-shut,.flash{display:none}</style>`);
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = () => res(null);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}
function prRounds(id) {
  const rounds = [...(S.pastGroups || [])];
  if ((S.groups || []).length && !rounds.some(r => r.round === S.round)) rounds.push({ round: S.round, groups: S.groups });
  const nameOf = (m) => (S.live.get(m) || {}).name || "someone";
  return rounds.map(r => {
    const g = r.groups.find(g => g.members.includes(id)); if (!g) return null;
    const others = g.members.filter(m => m !== id).map(nameOf);
    return { round: r.round, name: g.name, others };
  }).filter(Boolean);
}
function prNewSigns(id) {
  if (!S.a3 || !S.a3.codes || !S.a3.codes[id]) return [];
  return S.a3.cats.map((c, ci) => {
    const cat = S.a3.labels.cats[ci], code = S.a3.labels.codes[ci][S.a3.codes[id][ci]];
    return cat || code ? `${cat || "Category " + String.fromCharCode(65 + ci)}: ${code || "a sign without a name yet"}` : null;
  }).filter(Boolean);
}
async function prTicket(p, id) {
  const W = PR.W, M = 14, cv = document.createElement("canvas");
  cv.width = W; cv.height = 4000;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, cv.height);
  ctx.fillStyle = "#000"; ctx.textBaseline = "top";
  const disp = '"Bricolage Grotesque", sans-serif', body = '"Atkinson Hyperlegible", sans-serif', hand = '"Patrick Hand SC", cursive';
  let y = 8;
  const text = (s, font, size, opt = {}) => {
    ctx.font = `${opt.weight || 400} ${size}px ${font}`; ctx.textAlign = opt.center ? "center" : "left";
    for (const l of prWrap(ctx, s, W - 2 * M - (opt.indent || 0))) { ctx.fillText(l, opt.center ? W / 2 : M + (opt.indent || 0), y); y += Math.round(size * (opt.lh || 1.25)); }
  };
  const rule = (dash) => { ctx.save(); ctx.lineWidth = 2; if (dash) ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); ctx.restore(); y += 14; };
  const heading = (s) => { y += 6; text(s.toUpperCase(), body, 15, { weight: 700, lh: 1.4 }); y += 2; };

  text("HOSTING DATA PORTRAITS", disp, 27, { weight: 700, center: true });
  text("UCSIA · " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), body, 15, { center: true });
  y += 6; rule();

  const img = await prPortraitImage(p);
  let pic = null;
  if (img) { const pw = 330, ph = Math.round(pw * 82 / 100); ctx.drawImage(img, (W - pw) / 2, y, pw, ph); pic = [y, y + ph]; y += ph + 4; }
  if (p.name) text(p.name.toUpperCase(), hand, 34, { center: true });
  y += 4; rule(true);

  heading("What you shared");
  QUESTIONS.forEach((q, i) => {
    const a = p.answers[i]; if (a == null) return;
    text(q.text, body, 15, { lh: 1.22 });
    text(q.options[a], body, 18, { weight: 700, indent: 12, lh: 1.3 });
    y += 4;
  });

  const rounds = prRounds(id);
  if (rounds.length) {
    rule(true); heading("Who you found");
    for (const r of rounds) {
      text(`Round ${r.round}${r.name ? ": " + r.name : ""}`, disp, 19, { weight: 700 });
      if (r.others.length) text("with " + r.others.join(", "), body, 16, { indent: 12 });
      y += 4;
    }
  }
  const signs = prNewSigns(id);
  if (signs.length) {
    rule(true); heading("When the code was lifted");
    text("Together you gave your signs new names:", body, 15);
    for (const s of signs) text(s, body, 17, { weight: 700, indent: 12 });
  }
  y += 6; rule();
  text("Every line is a moment in which two of you found each other.", hand, 22, { center: true, lh: 1.15 });
  y += 4;
  text("join.workshop-ucsia.workers.dev", body, 14, { center: true });
  y += 60; // paper to tear off

  // crop; the portrait turns its greys into dots (Atkinson dithering) so the grey head prints
  // as a soft texture, the text is cut sharp at half grey
  const out = document.createElement("canvas"); out.width = W; out.height = y;
  const o = out.getContext("2d"); o.drawImage(cv, 0, 0);
  const im = o.getImageData(0, 0, W, y), d = im.data, g = new Float32Array(W * y);
  for (let i = 0; i < W * y; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const spread = [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]];
  for (let yy = 0; yy < y; yy++) for (let x = 0; x < W; x++) {
    const i = yy * W + x, v = g[i] < 128 ? 0 : 255, e = (g[i] - v) / 8;
    g[i] = v;
    if (!pic || yy < pic[0] || yy >= pic[1]) continue;
    for (const [dx, dy] of spread) { const xx = x + dx, y2 = yy + dy; if (xx >= 0 && xx < W && y2 < y) g[y2 * W + xx] += e; }
  }
  for (let i = 0; i < W * y; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i]; d[i * 4 + 3] = 255; }
  o.putImageData(im, 0, 0);
  return out;
}

// ---------- the queue ----------
function prQueue() { return (S.prints || []).filter(j => !PR.done.has(prKey(j))); }
function prMarkDone(j) {
  PR.done.add(prKey(j)); localStorage.setItem("lou-printed", JSON.stringify([...PR.done].slice(-300)));
  if (host) send({ t: "host", cmd: "print-done", pin: hostPin, id: j.id, at: j.at });
}
async function prPrint(job, testOnly) {
  if (PR.busy) return; PR.busy = true;
  const p = job ? S.live.get(job.id) : EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)];
  const who = job ? (p && p.name) || "someone" : "a test ticket";
  try {
    if (!p) { if (job) prMarkDone(job); throw new Error("This portrait is no longer on the screen."); }
    const cv = await prTicket(p, job ? job.id : null);
    PR.preview = cv.toDataURL(); PR.note = (PR.dev && !testOnly ? "Printing " : "Preview of ") + who + "…"; renderPrint();
    if (PR.dev && !testOnly) { await prSend(cv); if (job) prMarkDone(job); PR.log.unshift(`Printed: ${who}`); PR.note = ""; }
    else PR.note = PR.dev ? "" : "This is how the ticket will look. Connect the printer to print it.";
  } catch (e) { PR.note = e.message; PR.log.unshift(`Not printed: ${who} (${e.message})`); if (job && PR.auto) PR.auto = false; }
  PR.busy = false; renderPrint();
  setTimeout(prNext, 1500);
}
function prNext() { if (PR.auto && PR.dev && !PR.busy) { const j = prQueue()[0]; if (j) prPrint(j); } }

function renderPrint() {
  const el = document.getElementById("printApp"); if (!el) return;
  if (!host) {
    el.innerHTML = `<h2>Print station</h2><p class="ph-text">${hasPin ? "Enter your facilitator PIN to print the tickets participants ask for." : "Choose a facilitator PIN first (4 to 8 digits)."}</p>
      <input class="name-in" id="pPin" type="password" inputmode="numeric" autocomplete="off"><div class="ph-actions"><button class="btn primary" id="pPinOk">${hasPin ? "Unlock" : "Set PIN"}</button></div>
      ${hostNote ? `<div class="status">${esc(hostNote)}</div>` : ""}`;
    const go = () => { hostPin = document.getElementById("pPin").value.trim(); send({ t: "host", cmd: hasPin ? "check" : "setpin", pin: hostPin }); };
    document.getElementById("pPinOk").onclick = go; document.getElementById("pPin").onkeydown = (e) => { if (e.key === "Enter") go(); };
    return;
  }
  const q = prQueue(), st = PR.status;
  const state = PR.dev ? `Connected to <b>${esc(PR.dev.name || "the printer")}</b>${st && !st.paper ? " · <b>out of paper</b>" : ""}` : "Not connected";
  el.innerHTML = `<div class="ph-top"><span class="homelink">Print station</span><span>${state}</span></div>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:start">
      <div style="display:grid;gap:16px">
        <div class="host-card"><b>Printer</b>
          <p class="ph-text">Switch the printer on, then connect. Keep this page open during the workshop: every ticket a participant asks for is printed here, one after the other.</p>
          <div class="host-buttons"><button class="btn primary" id="pConnect">${PR.dev ? "Connect another printer" : "Connect the printer"}</button><button class="btn" id="pTest">Print a test ticket</button><button class="btn ghost" id="pPreview">Only show a test ticket</button></div>
          <label class="ph-text">Darkness: <b id="pDarkVal">${PR.dark}</b><input type="range" id="pDark" min="30" max="100" value="${PR.dark}"></label>
        </div>
        <div class="host-card"><b>Waiting to be printed: ${q.length}</b>
          <ul class="host-groups">${q.map(j => `<li>${esc((S.live.get(j.id) || {}).name || "someone")} <span class="ph-text">${new Date(j.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span> <button class="btn ghost" data-skip="${esc(prKey(j))}">Skip</button></li>`).join("") || "<li class=\"ph-text\">Nothing yet.</li>"}</ul>
          <div class="host-buttons"><button class="btn" id="pAuto" aria-pressed="${PR.auto}">${PR.auto ? "Printing automatically" : "Paused: tap to print again"}</button></div>
        </div>
        ${PR.note ? `<div class="status">${esc(PR.note)}</div>` : ""}
        ${PR.log.length ? `<div class="host-card"><b>Printed so far</b><ul class="host-groups">${PR.log.slice(0, 12).map(l => `<li>${esc(l)}</li>`).join("")}</ul></div>` : ""}
      </div>
      ${PR.preview ? `<img src="${PR.preview}" alt="The last ticket" style="width:192px;image-rendering:pixelated;border:1px solid var(--line);background:#fff">` : ""}
    </div>`;
  const on = (id, f) => { const x = document.getElementById(id); if (x) x.onclick = f; };
  on("pConnect", prConnect);
  on("pTest", () => prPrint(null, false));
  on("pPreview", () => prPrint(null, true));
  on("pAuto", () => { PR.auto = !PR.auto; renderPrint(); prNext(); });
  el.querySelectorAll("[data-skip]").forEach(b => b.onclick = () => { const j = q.find(j => prKey(j) === b.dataset.skip); if (j) prMarkDone(j); renderPrint(); });
  const r = document.getElementById("pDark");
  r.oninput = () => document.getElementById("pDarkVal").textContent = r.value;
  r.onchange = () => { PR.dark = +r.value; localStorage.setItem("lou-print-dark", PR.dark); };
  prNext();
}
