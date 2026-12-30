// Workshop UCSIA: serves the pages, and keeps two kinds of live rooms.
//  - Room: a plain relay used by the tone test (nothing stored).
//  - Workshop: the workshop itself. It stores the portraits and the state of the activities,
//    and sends the current state to every phone and screen whenever something changes.
import { DurableObject } from "cloudflare:workers";
import app from "../public/app.html";
import tone from "../public/tone/index.html";
import activity1 from "../public/activity1.txt";
import activity3 from "../public/activity3.txt";
import printjs from "../public/print.txt";

const html = (body) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });

export class Room extends DurableObject {
  async fetch() {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > 4000) return;
    for (const other of this.ctx.getWebSockets()) if (other !== ws) { try { other.send(message); } catch (e) {} }
  }
  async webSocketClose(ws, code) { try { ws.close(code, "bye"); } catch (e) {} }
}

// answers per question: how many options each of the 8 questions has
const OPTION_COUNTS = [6, 4, 2, 5, 5, 3, 4, 2];
const cleanName = (n) => String(n || "").replace(/[<>&"]/g, "").trim().slice(0, 20);
const validId = (id) => typeof id === "string" && /^[a-z0-9-]{8,40}$/i.test(id);
async function sha(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ucsia:" + text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// ---- activity 1: groups of 3 to 5 that find each other ----
const PLACEHOLDERS = ["Who are we?", "We think, so we are", "Still searching for each other…", "Something connects us. But what?", "Name pending, togetherness loading…", "We are more than the sum of our layers"];
const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
function groupSizes(n) {
  if (n <= 5) return [n];
  let k = Math.max(1, Math.round(n / 3.5));
  for (;;) {
    const base = Math.floor(n / k), extra = n % k;
    if (base < 3) { k--; continue; }
    if (base + (extra ? 1 : 0) > 5) { k++; continue; }
    const sizes = Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
    // at most one group of five
    if (sizes.filter(x => x === 5).length > 1) { k++; continue; }
    return sizes;
  }
}
function makeGroups(ids, people, seenPairs) {
  const sizes = groupSizes(ids.length);
  const shared = (a, b) => people[a].answers.reduce((t, x, i) => t + (x === people[b].answers[i] ? 1 : 0), 0);
  let best = null, bestScore = Infinity;
  for (let t = 0; t < 600; t++) {
    const order = ids.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const groups = []; let at = 0;
    for (const sz of sizes) { groups.push(order.slice(at, at + sz)); at += sz; }
    // score: meeting someone again costs a lot; within a group we look for a mix of overlap and difference (about 2 to 3 shared answers per pair)
    let score = 0;
    for (const g of groups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      if (seenPairs.has(pairKey(g[i], g[j]))) score += 20;
      score += Math.abs(shared(g[i], g[j]) - 2.5);
    }
    if (score < bestScore) { bestScore = score; best = groups; }
  }
  return best.map((members, i) => ({ id: "g" + i, members, found: [], name: "", placeholder: PLACEHOLDERS[i % PLACEHOLDERS.length], visual: false, proposal: null }));
}
const groupOf = (s, id) => (s.groups || []).find(g => g.members.includes(id));
// a group is complete when its found-links connect all members
// example portraits (for trying the workshop out) have no phone: they count as found from the start,
// and a group is complete once its real members have found each other
const isExample = (id) => id.startsWith("example-");
function complete(g) {
  const real = g.members.filter(m => !isExample(m));
  if (real.length < 2) return true;
  const adj = new Map(real.map(m => [m, []]));
  for (const [a, b] of g.found) { adj.get(a)?.push(b); adj.get(b)?.push(a); }
  const seen = new Set([real[0]]), q = [real[0]];
  while (q.length) for (const n of adj.get(q.shift()) || []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  return real.every(m => seen.has(m));
}
function exampleLinks(g) {
  for (const a of g.members) for (const b of g.members) if (a < b && (isExample(a) || isExample(b)) && !g.found.some(([x, y]) => pairKey(x, y) === pairKey(a, b))) g.found.push([a, b]);
}

// ---- activity 3: the code is lifted ----
// Four categories stay: the white signs (from "ideas", layer 0), the loops (layer 1), the strokes (layer 2)
// and the coloured stroke (layer 3). Each gets 2 or 3 codes, dealt out at random so every code is shared by at least two people.
// the layers whose marks the code is lifted from, with how many different marks each one has
const A3_LAYERS = [{ layer: 0, variants: 6 }, { layer: 1, variants: 4 }, { layer: 2, variants: 2 }, { layer: 3, variants: 5 }];
// one category that everyone shares, then categories with two and three signs, by group size
const a3Plan = (n) => n >= 15 ? [1, 2, 3] : n >= 10 ? [1, 2, 2] : [1, 2];
const ROLES = ["key", "sort", "label"];
function shuffled(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function liftCode(ids) {
  // give the categories with the most signs first pick of the layers that have that many marks
  const plan = a3Plan(ids.length).map((k, order) => ({ k: Math.max(1, Math.min(k, Math.floor(ids.length / 2))), order }));
  const free = shuffled(A3_LAYERS), chosen = [];
  for (const c of [...plan].sort((a, b) => b.k - a.k)) {
    const i = free.findIndex(l => l.variants >= c.k);
    chosen.push({ order: c.order, layer: free[i].layer, codes: shuffled([...Array(free[i].variants).keys()]).slice(0, c.k) });
    free.splice(i, 1);
  }
  const cats = chosen.sort((a, b) => a.order - b.order).map(c => ({ layer: c.layer, codes: c.codes }));
  const codes = Object.fromEntries(ids.map(id => [id, []]));
  // the groups within a category differ in size, but nobody ever carries a sign alone
  cats.forEach((c, ci) => {
    const k = c.codes.length, sizes = Array(k).fill(Math.min(2, Math.floor(ids.length / k)));
    const w = sizes.map(() => Math.random() + 0.3), t = w.reduce((a, b) => a + b, 0);
    for (let left = ids.length - sizes.reduce((a, b) => a + b, 0); left > 0; left--) {
      let r = Math.random() * t, j = 0; while (r > w[j]) r -= w[j++];
      sizes[Math.min(j, k - 1)]++;
    }
    const order = shuffled(ids); let at = 0;
    sizes.forEach((n, j) => { for (let q = 0; q < n; q++) codes[order[at++]][ci] = j; });
  });
  return { cats, codes, labels: { cats: cats.map(() => ""), codes: cats.map(c => c.codes.map(() => "")) }, roles: { key: null, sort: null, label: null }, req: {}, view: { mode: "together", cat: 0, filter: null } };
}

export class Workshop extends DurableObject {
  async load() {
    if (!this.state) this.state = (await this.ctx.storage.get("state")) || {};
    const s = this.state;
    s.participants ||= {}; s.phase ||= "lobby"; s.round ||= 0; s.groups ||= []; s.history ||= []; s.screen ||= { qr: false }; s.allVisual ||= false;
    s.foundDb ??= 30; s.late ||= []; s.a3 ||= null; s.contacts ||= {}; s.prints ||= [];
    return s;
  }
  async save() { await this.ctx.storage.put("state", this.state); }
  online() {
    const ids = new Set();
    for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && a.id) ids.add(a.id); }
    return [...ids];
  }
  publicState() {
    const s = this.state;
    return {
      t: "state", phase: s.phase, round: s.round, participants: s.participants, online: this.online(), hasPin: !!s.pin,
      groups: s.groups.map(g => ({ ...g, complete: complete(g) })), history: s.history, screen: s.screen, allVisual: s.allVisual,
      foundDb: s.foundDb, late: s.late, a3: s.a3,
      contactCount: Object.keys(s.contacts).length, printCount: s.prints.length,
      // the print queue holds only who asked and when; the print station draws the ticket itself
      prints: s.prints.filter(p => !p.done).map(p => ({ id: p.id, at: p.at })),
      printer: s.printer || { paused: false, connected: false }, examples: !!s.examples,
      pastGroups: s.pastGroups || [],
    };
  }
  broadcast() {
    const msg = JSON.stringify(this.publicState());
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch (e) {} }
  }
  // someone who arrives during the search joins the smallest group
  placeLate(id) {
    const s = this.state;
    if (s.phase !== "search" || groupOf(s, id) || !s.groups.length) return;
    const g = s.groups.slice().sort((a, b) => a.members.length - b.members.length)[0];
    g.members.push(id); if (!s.late.includes(id)) s.late.push(id);
    exampleLinks(g);
  }
  startRound() {
    const s = this.state;
    // remember who met whom in the round that ends, so the next round mixes people differently
    for (const g of s.groups) for (let i = 0; i < g.members.length; i++) for (let j = i + 1; j < g.members.length; j++)
      s.history.push({ a: g.members[i], b: g.members[j], round: s.round, found: complete(g) || g.found.some(([x, y]) => pairKey(x, y) === pairKey(g.members[i], g.members[j])) });
    if (s.groups.length) (s.pastGroups ||= []).push({ round: s.round, groups: s.groups.map(g => ({ members: g.members, name: g.name })) });
    const seen = new Set(s.history.map(h => pairKey(h.a, h.b)));
    const ids = Object.keys(s.participants);
    s.round += 1; s.phase = "search"; s.allVisual = false; s.late = [];
    s.groups = ids.length ? makeGroups(ids, s.participants, seen) : [];
    s.groups.forEach(exampleLinks);
  }
  async fetch() {
    await this.load();
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({});
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > 8000) return;
    let m; try { m = JSON.parse(message); } catch (e) { return; }
    const s = await this.load();
    const reply = (obj) => { try { ws.send(JSON.stringify(obj)); } catch (e) {} };
    const me = validId(m.id) ? m.id : null;

    if (m.t === "hello") {
      ws.serializeAttachment({ id: me, kind: m.kind === "screen" ? "screen" : "phone" });
      this.broadcast(); return;
    }
    if (m.t === "portrait" && me) {
      const ok = Array.isArray(m.answers) && m.answers.length === OPTION_COUNTS.length && m.answers.every((x, i) => Number.isInteger(x) && x >= 0 && x < OPTION_COUNTS[i]);
      const name = cleanName(m.name);
      if (!ok || !name) return reply({ t: "error", message: "That portrait is incomplete." });
      s.participants[me] = { name, answers: m.answers, at: s.participants[me]?.at || Date.now() };
      this.placeLate(me);
      if (s.phase === "lifted" && s.a3 && !s.a3.codes[me]) {
        s.a3.codes[me] = s.a3.cats.map(c => Math.floor(Math.random() * c.codes.length));
        const ask = s.a3.cats.map((_, ci) => ci).filter(ci => s.a3.cats[ci].codes.length > 1 && s.a3.labels.cats[ci] && s.a3.labels.codes[ci].some(Boolean));
        if (ask.length) (s.a3.ask ||= {})[me] = ask;
      }
      await this.save(); this.broadcast(); return;
    }
    if (m.t === "withdraw" && me) {
      delete s.participants[me];
      for (const g of s.groups) { g.members = g.members.filter(x => x !== me); g.found = g.found.filter(([a, b]) => a !== me && b !== me); }
      s.groups = s.groups.filter(g => g.members.length);
      await this.save(); this.broadcast(); return;
    }
    // closing: someone leaves an email address to hear about the next steps, or asks for a printed ticket
    if (m.t === "contact" && me && s.participants[me]) {
      const email = String(m.email || "").trim().slice(0, 120);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply({ t: "error", message: "That email address does not look complete." });
      s.contacts[me] = { email, name: s.participants[me].name, at: Date.now() };
      await this.save(); reply({ t: "contact-ok" }); this.broadcast(); return;
    }
    if (m.t === "contact-remove" && me) { delete s.contacts[me]; await this.save(); reply({ t: "contact-removed" }); this.broadcast(); return; }
    if (m.t === "a3-choose" && me && s.a3 && s.a3.ask && s.a3.ask[me]) {
      const ci = m.cat | 0, code = m.code | 0, cat = s.a3.cats[ci];
      if (!cat || !s.a3.ask[me].includes(ci)) return;
      if (code >= 0 && code < cat.codes.length) s.a3.codes[me][ci] = code;
      s.a3.ask[me] = s.a3.ask[me].filter(x => x !== ci);
      if (!s.a3.ask[me].length) delete s.a3.ask[me];
      await this.save(); this.broadcast(); return;
    }
    if (m.t === "print" && me && s.participants[me]) {
      s.prints.push({ id: me, at: Date.now(), done: false });
      await this.save(); reply({ t: "print-ok" }); this.broadcast(); return;
    }
    if (m.t === "mine" && me) { return reply({ t: "mine", contact: s.contacts[me] ? s.contacts[me].email : "" }); }
    if (m.t === "ping" && me && s.participants[me]) {
      const msg = JSON.stringify({ t: "ping", id: me });
      for (const other of this.ctx.getWebSockets()) { try { other.send(msg); } catch (e) {} }
      return;
    }
    // sound measurements: passed on to the other members of the same group only; nothing is stored
    if (m.t === "hear" && me) {
      const g = groupOf(s, me); if (!g) return;
      for (const other of this.ctx.getWebSockets()) {
        const a = other.deserializeAttachment();
        if (a && a.id && a.id !== me && g.members.includes(a.id)) { try { other.send(message); } catch (e) {} }
      }
      return;
    }
    if (m.t === "found" && me && validId(m.other)) {
      const g = groupOf(s, me);
      if (!g || !g.members.includes(m.other) || me === m.other) return;
      if (!g.found.some(([a, b]) => pairKey(a, b) === pairKey(me, m.other))) { g.found.push([me, m.other]); await this.save(); this.broadcast(); }
      return;
    }
    // searching by sight: every tap on an empty circle means "I found one of you"; who taps all circles completes the group
    if (m.t === "tap" && me) {
      const g = groupOf(s, me); if (!g) return;
      g.taps ||= {}; g.taps[me] = Math.min(g.members.length - 1, (g.taps[me] || 0) + 1);
      if (g.taps[me] >= g.members.length - 1) for (const other of g.members) if (other !== me && !g.found.some(([a, b]) => pairKey(a, b) === pairKey(me, other))) g.found.push([me, other]);
      await this.save(); this.broadcast(); return;
    }
    if (m.t === "joined" && me) {
      // a late arrival found their group
      s.late = s.late.filter(x => x !== me);
      const g = groupOf(s, me);
      if (g) for (const other of g.members) if (other !== me && !g.found.some(([a, b]) => pairKey(a, b) === pairKey(me, other))) { g.found.push([me, other]); break; }
      await this.save(); this.broadcast(); return;
    }
    if (m.t === "propose-visual" && me) {
      const g = groupOf(s, me); if (!g || g.visual) return;
      g.proposal = { by: me, at: Date.now() }; await this.save(); this.broadcast(); return;
    }
    if (m.t === "answer-visual" && me) {
      const g = groupOf(s, me); if (!g || !g.proposal || g.proposal.by === me) return;
      if (m.yes) { g.visual = true; g.proposal = null; await this.save(); this.broadcast(); }
      return;
    }
    if (m.t === "group-name" && me) {
      const g = groupOf(s, me); if (!g) return;
      g.name = String(m.name || "").replace(/[<>&"]/g, "").trim().slice(0, 40); g.nameBy = me;
      await this.save(); this.broadcast(); return;
    }
    // activity 3: roles. Who holds a role controls that part of the shared screen.
    if (s.phase === "lifted" && s.a3) {
      const a3 = s.a3, role = ROLES.includes(m.role) ? m.role : null;
      if (m.t === "role-claim" && me && role) {
        const holder = a3.roles[role], r = a3.req[role];
        // free, or the holder said "one moment" and that moment has passed, or the holder did not answer for 20 seconds
        const due = r && r.by === me && Date.now() >= (r.until || r.at + 20000);
        if (!holder || holder === me || due) { a3.roles[role] = me; delete a3.req[role]; }
        else if (!r || r.by !== me) a3.req[role] = { by: me, at: Date.now() };
        await this.save(); this.broadcast(); return;
      }
      if (m.t === "role-answer" && me && role && a3.roles[role] === me && a3.req[role]) {
        if (m.give) { a3.roles[role] = a3.req[role].by; delete a3.req[role]; }
        else a3.req[role].until = Date.now() + 30000;
        await this.save(); this.broadcast(); return;
      }
      if (m.t === "role-release" && me && role && a3.roles[role] === me) {
        a3.roles[role] = a3.req[role] ? a3.req[role].by : null; delete a3.req[role];
        await this.save(); this.broadcast(); return;
      }
      if (m.t === "view" && me && (a3.roles.key === me || a3.roles.sort === me)) {
        if (a3.roles.sort === me && (m.mode === "together" || m.mode === "sort")) { a3.view.mode = m.mode; a3.view.cat = Math.max(0, Math.min(3, m.cat | 0)); }
        if (a3.roles.key === me && "filter" in m) a3.view.filter = m.filter && Number.isInteger(m.filter.cat) && Number.isInteger(m.filter.code) ? { cat: m.filter.cat, code: m.filter.code } : null;
        await this.save(); this.broadcast(); return;
      }
      if (m.t === "a3-focus" && me && a3.roles.label === me && a3.cats[m.cat | 0]) { a3.focus = m.cat | 0; this.broadcast(); return; }
      if (m.t === "label" && me && a3.roles.label === me) {
        const text = String(m.text || "").replace(/[<>&"]/g, "").trim().slice(0, 40), c = m.cat | 0;
        if (c < 0 || c > 3) return;
        if (m.code == null || m.code < 0) a3.labels.cats[c] = text; else if (a3.labels.codes[c] && m.code < a3.labels.codes[c].length) a3.labels.codes[c][m.code] = text;
        a3.focus = c;
        await this.save(); this.broadcast(); return;
      }
    }
    if (m.t === "host") {
      // the facilitator: the first PIN that is set becomes the PIN; every host command needs it
      if (m.cmd === "setpin") {
        if (s.pin) return reply({ t: "host", ok: false, message: "A PIN has already been set." });
        if (!/^\d{4,8}$/.test(String(m.pin || ""))) return reply({ t: "host", ok: false, message: "Use 4 to 8 digits." });
        s.pin = await sha(m.pin); await this.save(); this.broadcast();
        return reply({ t: "host", ok: true });
      }
      if (!s.pin || (await sha(String(m.pin || ""))) !== s.pin) return reply({ t: "host", ok: false, message: "Wrong PIN." });
      const done = async (message) => { await this.save(); this.broadcast(); reply({ t: "host", ok: true, message: message || "" }); };
      if (m.cmd === "check") return reply({ t: "host", ok: true });
      if (m.cmd === "clear") { this.state = { pin: s.pin }; await this.load(); return done("Everything deleted."); }
      if (m.cmd === "forget-pin") { s.pin = null; return done("PIN removed. Choose a new one."); }
      if (m.cmd === "start-search" || m.cmd === "new-round") {
        if (Object.keys(s.participants).length < 2) return reply({ t: "host", ok: false, keep: true, message: "At least two portraits are needed." });
        this.startRound(); return done("Round " + s.round + " has started.");
      }
      if (m.cmd === "all-visual") { s.allVisual = !s.allVisual; return done(s.allVisual ? "Everyone searches by sight now." : "Groups choose for themselves again."); }
      if (m.cmd === "end-search") { s.phase = "lobby"; s.screen.links = true; return done("Back to all portraits."); }
      if (m.cmd === "lift") {
        const ids = Object.keys(s.participants);
        if (ids.length < 2) return reply({ t: "host", ok: false, keep: true, message: "At least two portraits are needed." });
        s.phase = "lifted"; s.a3 = liftCode(ids); s.screen.links = false; return done();
      }
      if (m.cmd === "unlift") { s.phase = "lobby"; return done(); }
      if (m.cmd === "links") { s.screen.links = !s.screen.links; return done(); }
      if (m.cmd === "close") { s.phase = "closing"; s.screen.links = true; return done(); }
      if (m.cmd === "unclose") { s.phase = "lobby"; return done(); }
      if (m.cmd === "a3-focus" && s.a3 && s.a3.cats[m.cat | 0]) { s.a3.focus = m.cat | 0; this.broadcast(); return; }
      // example portraits join as participants without a phone, up to 18 portraits in all
      if (m.cmd === "examples") {
        for (const id of Object.keys(s.participants)) if (isExample(id)) delete s.participants[id];
        if (m.on && Array.isArray(m.list)) {
          const real = Object.keys(s.participants).length;
          m.list.slice(0, Math.max(0, 18 - real)).forEach((e, i) => {
            const ok = Array.isArray(e.answers) && e.answers.length === OPTION_COUNTS.length && e.answers.every((x, k) => Number.isInteger(x) && x >= 0 && x < OPTION_COUNTS[k]);
            if (ok && cleanName(e.name)) s.participants["example-" + String(i).padStart(2, "0")] = { name: cleanName(e.name), answers: e.answers, at: Date.now(), example: true };
          });
          if (s.phase === "search") for (const id of Object.keys(s.participants)) if (isExample(id) && !groupOf(s, id) && s.groups.length) {
            const g = s.groups.slice().sort((a, b) => a.members.length - b.members.length)[0]; g.members.push(id); exampleLinks(g);
          }
          if (s.phase === "lifted" && s.a3) for (const id of Object.keys(s.participants)) if (isExample(id) && !s.a3.codes[id]) s.a3.codes[id] = s.a3.cats.map(c => Math.floor(Math.random() * c.codes.length));
        }
        s.examples = !!m.on;
        for (const g of s.groups) { g.members = g.members.filter(id => s.participants[id]); g.found = g.found.filter(([a, b]) => s.participants[a] && s.participants[b]); }
        return done();
      }
      if (m.cmd === "print-test") { s.prints.push({ id: "test", at: Date.now(), done: false }); return done(); }
      if (m.cmd === "print-pause") { s.printer = { ...(s.printer || {}), paused: !!m.on }; return done(); }
      if (m.cmd === "printer-status") {
        s.printer = { ...(s.printer || {}), connected: !!m.connected, name: String(m.name || "").slice(0, 30), busy: String(m.busy || "").slice(0, 40), note: String(m.note || "").slice(0, 120) };
        this.broadcast(); return;
      }
      if (m.cmd === "print-done") { for (const p of s.prints) if (p.at === m.at && p.id === m.id) p.done = true; await this.save(); this.broadcast(); return; }
      if (m.cmd === "contacts") return reply({ t: "contacts", list: Object.values(s.contacts).map(c => ({ name: c.name, email: c.email })) });
      // the facilitator can steer the screen and write labels at any time
      if (m.cmd === "view" && s.a3) {
        if (m.mode === "together" || m.mode === "sort") { s.a3.view.mode = m.mode; s.a3.view.cat = Math.max(0, Math.min(3, m.cat | 0)); }
        if ("filter" in m) s.a3.view.filter = m.filter && Number.isInteger(m.filter.cat) ? { cat: m.filter.cat, code: m.filter.code | 0 } : null;
        return done();
      }
      if (m.cmd === "label" && s.a3) {
        const text = String(m.text || "").replace(/[<>&"]/g, "").trim().slice(0, 40), c = m.cat | 0;
        if (m.code == null || m.code < 0) s.a3.labels.cats[c] = text; else if (s.a3.labels.codes[c]) s.a3.labels.codes[c][m.code] = text;
        if (s.a3.cats[c]) s.a3.focus = c;
        return done();
      }
      if (m.cmd === "free-roles" && s.a3) { s.a3.roles = { key: null, sort: null, label: null }; s.a3.req = {}; return done(); }
      if (m.cmd === "qr") { s.screen.qr = !!m.on; return done(); }
      if (m.cmd === "found-db" && Number.isFinite(+m.value)) { s.foundDb = Math.max(10, Math.min(60, +m.value)); return done(); }
      return;
    }
  }
  async webSocketClose(ws, code) { try { ws.close(code, "bye"); } catch (e) {} await this.load(); this.broadcast(); }
  async webSocketError() { await this.load(); this.broadcast(); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a websocket", { status: 426 });
      const name = (url.searchParams.get("room") || "main").replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "main";
      if (name === "main") return env.WORKSHOP.get(env.WORKSHOP.idFromName("main")).fetch(request);
      return env.ROOM.get(env.ROOM.idFromName(name)).fetch(request);
    }
    if (url.pathname === "/tone") return Response.redirect(url.origin + "/tone/", 301);
    if (url.pathname === "/tone/") return html(tone);
    if (url.pathname === "/activity1.js") return new Response(activity1, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (url.pathname === "/print.js") return new Response(printjs, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (url.pathname === "/activity3.js") return new Response(activity3, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (url.pathname === "/" || url.pathname === "/screen" || url.pathname === "/host" || url.pathname === "/print") return html(app);
    return new Response("Not found", { status: 404 });
  },
};
