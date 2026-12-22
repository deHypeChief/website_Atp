/* global process, Bun, Buffer */
// Production server for the shop (copied into the image as server.js by the Dockerfile).
// Serves the built files from ./dist, falling back to index.html for app routes, with caching,
// gzip and security headers.
import { serve, gzipSync } from "bun";
import { join, extname } from "path";
import { existsSync } from "fs";

const dist = "./dist";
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

serve({
  port: Number(process.env.PORT || 3000),
  async fetch(req) {
    const url = new URL(req.url);
    let filePath = join(dist, url.pathname);
    // Works at the root or under a path such as /shop: built files are found by their own name.
    const assetAt = url.pathname.lastIndexOf("/assets/");
    if (!existsSync(filePath) && assetAt >= 0) filePath = join(dist, url.pathname.slice(assetAt));
    else if (!existsSync(filePath) && extname(url.pathname)) filePath = join(dist, url.pathname.split("/").pop());
    let ext = extname(filePath);
    try {
      if (!existsSync(filePath) || url.pathname.endsWith("/")) {
        filePath = join(dist, "index.html");
        ext = ".html";
      }
      const file = Bun.file(filePath);
      const data = await file.arrayBuffer();
      const shouldCompress = [".html", ".js", ".css", ".json", ".svg"].includes(ext);
      const body = shouldCompress ? gzipSync(Buffer.from(data)) : data;
      const headers = new Headers({
        "Content-Type": file.type,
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

console.log("Bun server running at http://localhost:3000");
