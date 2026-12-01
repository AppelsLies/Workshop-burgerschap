// Workshop UCSIA: serves the pages, and keeps two kinds of live rooms.
//  - Room: a plain relay used by the tone test (nothing stored).
//  - Workshop: the workshop itself. It stores the portraits and the state of the activities,
//    and sends the current state to every phone and screen whenever something changes.
import { DurableObject } from "cloudflare:workers";
import app from "../public/app.html";
import tone from "../public/tone/index.html";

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

export class Workshop extends DurableObject {
  async load() {
    if (!this.state) this.state = (await this.ctx.storage.get("state")) || { participants: {}, pin: null, phase: "lobby" };
    return this.state;
  }
  async save() { await this.ctx.storage.put("state", this.state); }
  online() {
    const ids = new Set();
    for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && a.id) ids.add(a.id); }
    return [...ids];
  }
  publicState() {
    const s = this.state;
    return { t: "state", phase: s.phase, participants: s.participants, online: this.online(), hasPin: !!s.pin };
  }
  broadcast() {
    const msg = JSON.stringify(this.publicState());
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch (e) {} }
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

    if (m.t === "hello") {
      ws.serializeAttachment({ id: validId(m.id) ? m.id : null, kind: m.kind === "screen" ? "screen" : "phone" });
      this.broadcast(); return;
    }
    if (m.t === "portrait" && validId(m.id)) {
      const a = Array.isArray(m.answers) && m.answers.length === OPTION_COUNTS.length && m.answers.every((x, i) => Number.isInteger(x) && x >= 0 && x < OPTION_COUNTS[i]);
      const name = cleanName(m.name);
      if (!a || !name) return reply({ t: "error", message: "That portrait is incomplete." });
      s.participants[m.id] = { name, answers: m.answers, at: s.participants[m.id]?.at || Date.now() };
      await this.save(); this.broadcast(); return;
    }
    if (m.t === "ping" && validId(m.id) && s.participants[m.id]) {
      const msg = JSON.stringify({ t: "ping", id: m.id });
      for (const other of this.ctx.getWebSockets()) { try { other.send(msg); } catch (e) {} }
      return;
    }
    if (m.t === "withdraw" && validId(m.id)) {
      delete s.participants[m.id];
      await this.save(); this.broadcast(); return;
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
      if (m.cmd === "check") return reply({ t: "host", ok: true });
      if (m.cmd === "clear") { s.participants = {}; s.phase = "lobby"; await this.save(); this.broadcast(); return reply({ t: "host", ok: true, message: "All portraits deleted." }); }
      if (m.cmd === "forget-pin") { s.pin = null; await this.save(); this.broadcast(); return reply({ t: "host", ok: true, message: "PIN removed. Choose a new one." }); }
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
    if (url.pathname === "/" || url.pathname === "/screen" || url.pathname === "/host") return html(app);
    return new Response("Not found", { status: 404 });
  },
};
