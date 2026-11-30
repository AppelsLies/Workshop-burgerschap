// Serves the workshop pages. Each page is bundled into the Worker at deploy time.
import home from "../public/index.html";
import tone from "../public/tone/index.html";

const pages = { "/": home, "/tone/": tone };

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/tone") return Response.redirect(url.origin + "/tone/", 301);
    const page = pages[url.pathname];
    if (!page) return new Response("Not found", { status: 404 });
    return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
  },
};
