// Local server: static files from /public plus the two API routes. Used for development and tests.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createHandlers } from "./lib/handlers.js";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "public");
const { air, plan } = createHandlers();
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

export const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/api/air") return air(req, res);
  if (path === "/api/plan") return plan(req, res);
  const file = normalize(join(root, path === "/" ? "index.html" : path));
  if (!file.startsWith(root)) { res.statusCode = 403; return res.end("Forbidden"); }
  try {
    const data = await readFile(file);
    res.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
    res.end(data);
  } catch {
    res.statusCode = 404; res.end("Not found");
  }
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => console.log(`Saans on http://localhost:${port}`));
}
