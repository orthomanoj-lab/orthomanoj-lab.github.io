#!/usr/bin/env node

/**
 * Local preview + in-place editor server for the personal website.
 *
 * Run:
 *   node local-editor-server.mjs
 *
 * Then open http://127.0.0.1:8765/ to preview, or
 * http://127.0.0.1:8765/edit to edit the page text in place.
 *
 * Saving writes the changes to index.html after making a timestamped backup in
 * ../site-edit-backups/. It only listens on this laptop (127.0.0.1).
 * This server is not needed for the public GitHub Pages site.
 */

import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.join(path.dirname(ROOT), "site-edit-backups");
const INDEX = path.join(ROOT, "index.html");
const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 8765);

const START_MARKER = "<!-- EDITABLE:START -->";
const END_MARKER = "<!-- EDITABLE:END -->";
const MAX_HTML_BYTES = 500 * 1024;
const KEEP_BACKUPS = 60;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".woff2": "font/woff2",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  });
  res.end(body);
}

function jsonError(res, status, message) {
  send(res, status, JSON.stringify({ ok: false, error: message }), {
    "Content-Type": "application/json; charset=utf-8",
  });
}

async function readRequestBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_HTML_BYTES) throw new Error("Payload too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function pruneBackups() {
  try {
    const files = (await readdir(BACKUP_DIR))
      .filter((name) => name.startsWith("index-") && name.endsWith(".html"))
      .sort();
    while (files.length > KEEP_BACKUPS) {
      const old = files.shift();
      await unlink(path.join(BACKUP_DIR, old));
    }
  } catch {
    /* backups are best-effort */
  }
}

async function saveEditorHtml(req, res) {
  if (req.headers["x-editor"] !== "1") {
    return jsonError(res, 403, "Missing editor request header");
  }
  if (!String(req.headers["content-type"] || "").includes("application/json")) {
    return jsonError(res, 415, "Expected a JSON request");
  }

  let payload;
  try {
    payload = JSON.parse(await readRequestBody(req));
  } catch (error) {
    return jsonError(res, 400, error.message || "Invalid JSON");
  }

  if (!payload || typeof payload.html !== "string") {
    return jsonError(res, 400, "Missing html value");
  }

  const incoming = payload.html
    .replace(/<!--\s*EDITABLE:(?:START|END)\s*-->/g, "")
    .trim();

  if (
    incoming.length < 5000 ||
    !incoming.includes('id="about"') ||
    !incoming.includes('id="research"') ||
    !incoming.includes('id="contact"') ||
    !incoming.includes('class="hero"')
  ) {
    return jsonError(
      res,
      400,
      "The edited content looks incomplete. Nothing was saved. Reload the editor and try again."
    );
  }

  try {
    const source = await readFile(INDEX, "utf8");
    const start = source.indexOf(START_MARKER);
    const end = source.indexOf(END_MARKER);

    if (
      start === -1 ||
      end === -1 ||
      end < start ||
      source.indexOf(START_MARKER, start + 1) !== -1 ||
      source.indexOf(END_MARKER, end + 1) !== -1
    ) {
      return jsonError(res, 500, "The editable-region markers are missing or duplicated");
    }

    const next =
      source.slice(0, start + START_MARKER.length) +
      "\n" +
      incoming +
      "\n    " +
      source.slice(end);

    await mkdir(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backup = path.join(BACKUP_DIR, `index-${stamp}.html`);
    await copyFile(INDEX, backup);

    const temp = INDEX + ".tmp";
    await writeFile(temp, next, "utf8");
    await rename(temp, INDEX);
    await pruneBackups();

    console.log(`[editor] saved index.html (${Buffer.byteLength(next)} bytes). Backup: ${backup}`);
    return send(
      res,
      200,
      JSON.stringify({ ok: true, bytes: Buffer.byteLength(next), backup: path.basename(backup) }),
      { "Content-Type": "application/json; charset=utf-8" }
    );
  } catch (error) {
    console.error("[editor] save failed:", error);
    return jsonError(res, 500, error.message || "Could not write index.html");
  }
}

async function serveStatic(req, res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return send(res, 400, "Bad request");
  }

  if (decoded === "/edit" || decoded === "/edit/") {
    res.writeHead(302, { Location: "/?edit=1" });
    res.end();
    return;
  }

  if (decoded === "/") decoded = "/index.html";

  const filePath = path.resolve(ROOT, "." + decoded);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    return send(res, 403, "Forbidden");
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("Not a file");
    const body = await readFile(filePath);
    send(res, 200, req.method === "HEAD" ? undefined : body, {
      "Content-Type": TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Content-Length": String(body.length),
    });
  } catch {
    send(res, 404, "Not found");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);

    if (req.method === "POST" && url.pathname === "/api/save") {
      await saveEditorHtml(req, res);
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return send(res, 405, "Method not allowed", { Allow: "GET, HEAD, POST" });
    }

    await serveStatic(req, res, url.pathname);
  } catch (error) {
    console.error("[editor] request failed:", error);
    if (!res.headersSent) send(res, 500, "Internal server error");
    else res.end();
  }
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Stop the other server first.`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`Preview:     http://${HOST}:${PORT}/`);
  console.log(`Page editor: http://${HOST}:${PORT}/edit`);
  console.log(`Saving writes to ${INDEX} (backups in ${BACKUP_DIR}).`);
  console.log("Press Ctrl+C to stop.");
});
