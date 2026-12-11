// Production server for the site (copied into the image as server.js by the Dockerfile).
// Serves the built files from ./dist, falling back to index.html for app routes, with the same
// caching and gzip as before. A draw link (/draw/:id) gets its own link-preview tags, so it shows
// as "The draw is out" with its own picture when shared on WhatsApp and similar apps.
import { serve, gzipSync } from "bun";
import { join, extname } from "path";
import { existsSync, readFileSync } from "fs";

const dist = "./dist";
const SITE = "https://atpinternational.org";
const cacheControl = {
  ".html": "no-cache",
  ".js": "public, max-age=31536000, immutable",
  ".css": "public, max-age=31536000, immutable",
  ".png": "public, max-age=31536000, immutable",
  ".jpg": "public, max-age=31536000, immutable",
  ".svg": "public, max-age=31536000, immutable",
  ".webp": "public, max-age=31536000, immutable",
};

const indexHtml = readFileSync(join(dist, "index.html"), "utf8");
const escape = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const setMeta = (html, attr, key, value) =>
  html.replace(new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`), `$1${escape(value)}$2`);

/** index.html with link-preview tags for this page. */
function pageHtml(pathname) {
  let html = indexHtml;
  if (/^\/draw\/[a-f0-9]{24}\/?$/i.test(pathname)) {
    const title = "The draw is out 🎾";
    const description = "See every match-up in the ATP tournament draw.";
    html = setMeta(html, "property", "og:title", title);
    html = setMeta(html, "property", "og:description", description);
    html = setMeta(html, "name", "description", description);
    html = setMeta(html, "property", "og:image", `${SITE}/og-draw.jpg`);
    html = html.replace("<title>ATP : Amateur Tennis Pro</title>", "<title>The draw is out · ATP : Amateur Tennis Pro</title>");
  }
  return setMeta(html, "property", "og:url", `${SITE}${pathname}`);
}

serve({
  port: 3000,
  async fetch(req) {
    const url = new URL(req.url);
    let filePath = join(dist, url.pathname);
    let ext = extname(filePath);

    try {
      let data;
      let type;
      if (!existsSync(filePath) || url.pathname.endsWith("/") || url.pathname === "/index.html") {
        ext = ".html";
        data = Buffer.from(pageHtml(url.pathname === "/index.html" ? "/" : url.pathname));
        type = "text/html;charset=utf-8";
      } else {
        const file = Bun.file(filePath);
        data = await file.arrayBuffer();
        type = file.type;
      }

      const shouldCompress = [".html", ".js", ".css", ".json", ".svg"].includes(ext);
      const body = shouldCompress ? gzipSync(Buffer.from(data)) : data;

      const headers = new Headers({
        "Content-Type": type,
        "Cache-Control": cacheControl[ext] || "public, max-age=3600",
      });

      if (shouldCompress) headers.set("Content-Encoding", "gzip");

      return new Response(body, { headers });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  },
});

console.log("🚀 Bun server running at http://localhost:3000");
