/* global process, Bun, Buffer */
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

// Security headers for every response. The Content-Security-Policy lists the only places the page
// may load scripts, styles, data and images from, so an injected script can't run or send data away.
// API_ORIGIN (default: the live API) and CSP_CONNECT_EXTRA can widen it; CSP_REPORT_ONLY=1 reports
// problems in the browser console without blocking anything.
const API_ORIGIN = (process.env.API_ORIGIN || "https://api.atpinternational.org").replace(/\/$/, "");
const ICONS = "https://api.iconify.design https://api.simplesvg.com https://api.unisvg.com";
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' https:",
  `connect-src 'self' ${API_ORIGIN} ${ICONS} ${process.env.CSP_CONNECT_EXTRA || ""}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(API_ORIGIN.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
].join("; ");

function securityHeaders(headers) {
  headers.set(process.env.CSP_REPORT_ONLY === "1" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", CSP);
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  return headers;
}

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

// A built file that no longer exists (an open tab from before an update asking for an old
// script) gets a real "not found". Sending the page instead would break that tab until a hard
// refresh; with a 404 the app notices and reloads itself onto the new version.
const BUILT_FILE = /\.(js|mjs|css|map|json|woff2?|ttf|png|jpe?g|webp|avif|gif|svg|ico|mp4|webm)$/i;
const gone = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });

serve({
  port: Number(process.env.PORT || 3000),
  async fetch(req) {
    const url = new URL(req.url);
    let filePath = join(dist, url.pathname);
    let ext = extname(filePath);

    try {
      let data;
      let type;
      if (!existsSync(filePath) && BUILT_FILE.test(url.pathname)) return gone();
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
      securityHeaders(headers);

      return new Response(body, { headers });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  },
});

console.log("🚀 Bun server running at http://localhost:3000");
