// Workshop UCSIA: serves the pages and keeps a live "room" where phones and the shared screen talk to each other.
import { DurableObject } from "cloudflare:workers";
import home from "../public/index.html";
import tone from "../public/tone/index.html";

const pages = { "/": home, "/tone/": tone };

// A room relays every message to everyone else in it. Nothing is stored.
export class Room extends DurableObject {
  async fetch(request) {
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a websocket", { status: 426 });
      const name = (url.searchParams.get("room") || "main").replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "main";
      return env.ROOM.get(env.ROOM.idFromName(name)).fetch(request);
    }
    if (url.pathname === "/tone") return Response.redirect(url.origin + "/tone/", 301);
    const page = pages[url.pathname];
    if (!page) return new Response("Not found", { status: 404 });
    return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
  },
};
