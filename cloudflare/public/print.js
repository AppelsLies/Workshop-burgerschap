// Print station: one browser (Chrome or Edge, on a laptop or an Android phone) holds the
// Bluetooth link to the receipt printer and prints every ticket participants ask for.
// The printer is an MXW01 ("cat printer"), 58 mm paper, 384 dots wide. Its protocol follows
// the MIT-licensed library github.com/clementvp/mxw01-thermal-printer.

const PR = {
  W: 384,
  dev: null, ctl: null, data: null,
  busy: false, note: "", waiters: {}, status: null, sent: "",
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
    const t = setTimeout(() => { delete PR.waiters[cmd]; rej(new Error("the printer did not answer")); }, ms);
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
  if (!navigator.bluetooth) { PR.note = "this browser cannot use Bluetooth: open the shared screen in Chrome or Edge"; return prRefresh(); }
  try {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [PR_SERVICE] }, { namePrefix: "MXW" }], optionalServices: [PR_SERVICE] });
    PR.note = "connecting…"; prRefresh();
    const gatt = await dev.gatt.connect();
    const svc = await gatt.getPrimaryService(PR_SERVICE);
    PR.ctl = await svc.getCharacteristic("0000ae01-0000-1000-8000-00805f9b34fb");
    PR.data = await svc.getCharacteristic("0000ae03-0000-1000-8000-00805f9b34fb");
    const nt = await svc.getCharacteristic("0000ae02-0000-1000-8000-00805f9b34fb");
    await nt.startNotifications(); nt.addEventListener("characteristicvaluechanged", prNotify);
    dev.addEventListener("gattserverdisconnected", () => { PR.dev = null; PR.note = "the printer was disconnected: switch it on and connect again"; prRefresh(); });
    PR.dev = dev; PR.note = "";
    try { await prControl(prCmd(0xa1, [0])); await prWait(0xa1, 3000); } catch (e) {}
  } catch (e) {
    PR.dev = null;
    PR.note = e.name === "NotFoundError" ? "no printer was chosen" : "could not connect (" + e.message + ")";
  }
  prRefresh(); prNext();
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
  if (PR.status && !PR.status.paper) throw new Error("out of paper");
  if (PR.status && PR.status.cover) throw new Error("the lid is open");
  await prControl(prCmd(0xa9, [lines & 0xff, lines >> 8, 0x30, 0]));
  const ack = await prWait(0xa9);
  if (ack[0]) throw new Error("the printer refused the ticket");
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
// the names of the groups this person was part of, round after round, until a round left its group unnamed
function prGroupNames(id) {
  const rounds = [...(S.pastGroups || [])];
  if ((S.groups || []).length && !rounds.some(r => r.round === S.round)) rounds.push({ round: S.round, groups: S.groups });
  const out = [];
  for (const r of rounds.sort((a, b) => a.round - b.round)) {
    const g = r.groups.find(g => g.members.includes(id));
    if (!g) continue;
    if (!g.name) break;
    out.push(g.name);
  }
  return out;
}
// the categories of the lifted code, in order, until one was left without a name
function prNewSigns(id) {
  const out = [];
  if (!S.a3 || !S.a3.codes || !S.a3.codes[id]) return out;
  for (let ci = 0; ci < S.a3.cats.length; ci++) {
    const cat = S.a3.labels.cats[ci]; if (!cat) break;
    const code = S.a3.labels.codes[ci][S.a3.codes[id][ci]];
    out.push(code ? `${cat}, where I am \u201c${code}\u201d` : `${cat}, where my sign has no name yet`);
  }
  return out;
}
function prDate(d = new Date()) {
  const n = d.getDate(), th = n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th";
  return `${n}${th} of ${d.toLocaleDateString("en-GB", { month: "long" })} ${d.getFullYear()}`;
}
// the closing verse, after lines by Ruth Vandersteene
const PR_CLOSING = ["This workshop was about the deep bits of life, I think.", "Fumbling with connection.", "Connection often speaks gibberish.", "But today, she became."];
const PR_CREDIT = "inspired by Ruth Vandersteene";
// the name along the top left of the head, as on the screen: one arc per word, outer word first
function prNameArc(ctx, name, x0, y0, k, F) {
  const words = name.trim().split(/\s+|(?<=-)/).filter(Boolean).slice(0, 3);
  const a0 = Math.PI * .93, a1 = Math.PI * 1.52, size = 8.5 * k, gap = 0.5 * k;
  const cx = x0 + HX * k, cy = y0 + (HY - 6) * k;
  ctx.save(); ctx.font = `500 ${size}px ${F}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  words.forEach((w, i) => {
    const rad = (HR + 3 + (words.length - 1 - i) * 8.5) * k, chars = [...w.toUpperCase()];
    const widths = chars.map(c => ctx.measureText(c).width + gap), total = widths.reduce((a, b) => a + b, 0) - gap;
    let ang = (a0 + a1) / 2 - total / 2 / rad;
    chars.forEach((c, j) => {
      const mid = ang + (widths[j] - gap) / 2 / rad;
      ctx.save(); ctx.translate(cx + rad * Math.cos(mid), cy + rad * Math.sin(mid)); ctx.rotate(mid + Math.PI / 2);
      ctx.fillText(c, 0, 0); ctx.restore();
      ang += widths[j] / rad;
    });
  });
  ctx.restore();
}
async function prTicket(p, id) {
  const W = PR.W, M = 14, cv = document.createElement("canvas");
  cv.width = W; cv.height = 4000;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, cv.height);
  ctx.fillStyle = "#000"; ctx.textBaseline = "top";
  // Oswald throughout: its firm, narrow letters survive thermal paper and fit the 58 mm roll
  const F = "Oswald, 'Arial Narrow', sans-serif";
  await Promise.all(["300", "400", "500", "600"].map(w => document.fonts.load(`${w} 20px Oswald`).catch(() => {})));
  let y = 10;
  const text = (s, font, size, opt = {}) => {
    ctx.font = `${opt.italic ? "italic " : ""}${opt.weight || 400} ${size}px ${font}`; ctx.textAlign = opt.center ? "center" : opt.right ? "right" : "left";
    for (const l of prWrap(ctx, s, W - 2 * M - (opt.indent || 0))) { ctx.fillText(l, opt.center ? W / 2 : opt.right ? W - M : M + (opt.indent || 0), y); y += Math.round(size * (opt.lh || 1.25)); }
  };
  const rule = (dash) => { y += 4; ctx.save(); ctx.lineWidth = 2; if (dash) ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); ctx.restore(); y += 16; };
  const heading = (s) => { text(s, F, 23, { weight: 600, lh: 1.2 }); y += 6; };
  const numbered = (items) => items.forEach((it, i) => {
    ctx.font = `400 19px ${F}`; ctx.textAlign = "left"; ctx.fillText(i + 1 + ".", M + 4, y);
    text(it, F, 19, { weight: 400, indent: 30, lh: 1.3 }); y += 3;
  });

  text("Hosting Data Portraits", F, 32, { weight: 600, center: true, lh: 1.2 });
  text(prDate(), F, 18, { weight: 300, italic: true, center: true });
  rule();

  const img = await prPortraitImage({ ...p, seed: id ? hashStr(id) : p.seed });
  let pic = null;
  if (img) {
    const pw = 340, ph = Math.round(pw * 82 / 100), x0 = (W - pw) / 2;
    ctx.drawImage(img, x0, y, pw, ph); pic = [y, y + ph];
    if (p.name) prNameArc(ctx, p.name, x0, y, pw / 100, F);
    y += ph + 6;
  }
  heading("This is me");
  QUESTIONS.forEach((q, i) => {
    const a = p.answers[i]; if (a == null) return;
    text(q.text, F, 16, { weight: 300, lh: 1.25 });
    text(q.options[a], F, 19, { weight: 500, lh: 1.3 });
    y += 6;
  });

  const groups = prGroupNames(id);
  if (groups.length) { rule(true); heading("I am part of the"); numbered(groups); }
  const signs = prNewSigns(id);
  if (signs.length) { rule(true); heading("I connect with this group through"); numbered(signs); }
  rule();
  for (const line of PR_CLOSING) { text(line, F, 18, { weight: 400, center: true, lh: 1.3 }); y += 2; }
  y += 6;
  text(PR_CREDIT, F, 15, { weight: 300, italic: true, right: true });
  y += 70; // paper to tear off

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
// The shared screen is the print station: it holds the Bluetooth link and prints whatever is
// waiting. The facilitator pauses, resumes or skips tickets from the phone remote (/host).
function prQueue() { return (S.prints || []).filter(j => !PR.done.has(prKey(j))); }
function prReport() {
  if (!host) return;
  const st = { connected: !!PR.dev, name: PR.dev ? PR.dev.name || "the printer" : "", busy: PR.busy || "", note: PR.note || "" };
  const k = JSON.stringify(st); if (k === PR.sent) return; PR.sent = k;
  send({ t: "host", cmd: "printer-status", pin: hostPin, ...st });
}
function prMarkDone(j) {
  PR.done.add(prKey(j)); localStorage.setItem("lou-printed", JSON.stringify([...PR.done].slice(-300)));
  if (host) send({ t: "host", cmd: "print-done", pin: hostPin, id: j.id, at: j.at });
}
function printerLine() {
  const pr = S.printer || {}, n = prQueue().length;
  const state = pr.connected ? (pr.paused ? "Printer paused" : pr.busy ? "Printing for " + pr.busy : "Printer ready") : "Printer not connected";
  return `${state} · ${n} ticket${n === 1 ? "" : "s"} waiting${pr.note ? " · " + pr.note : ""}`;
}
async function prPrint(job) {
  if (PR.busy) return;
  const test = job.id === "test", p = test ? EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)] : S.live.get(job.id);
  const who = test ? "a test ticket" : (p && p.name) || "someone";
  PR.busy = who; PR.note = ""; prRefresh();
  try {
    if (!p) throw new Error("this portrait is no longer here");
    const cv = await prTicket(p, test ? null : job.id);
    PR.preview = cv.toDataURL();
    await prSend(cv);
    prMarkDone(job);
  } catch (e) {
    PR.note = `${who}: ${e.message}`;
    // stop rather than try the same ticket again and again; the facilitator resumes it from the phone
    if (!p) prMarkDone(job); else send({ t: "host", cmd: "print-pause", pin: hostPin, on: true });
  }
  PR.busy = false; prRefresh();
  setTimeout(prNext, 1500);
}
function prNext() {
  if (!PR.dev || PR.busy || !host || (S.printer || {}).paused) return;
  const j = prQueue()[0]; if (j) prPrint(j);
}
function prRefresh() { prReport(); if (typeof renderHostTools === "function" && document.getElementById("ownerTools")) renderHostTools(); }
// a ticket's look, without a printer: open /screen#ticket on the shared screen to see one
async function prShowSample() {
  const cv = await prTicket(EXAMPLES[0], null);
  PR.preview = cv.toDataURL();
  return PR.preview;
}
