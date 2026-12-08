// 실제 AI 로 확인할 때만 쓰는 로컬 서버. public/ 을 그대로 주고 /api/ai 는 서버 코드(worker.js)를 그대로 부른다.
// 열쇠는 환경변수에서만 읽고 어디에도 적지 않는다. 호출 수 상한(CAP)을 넘으면 꺼진다.
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..")), PORT = Number(process.argv[3] || 8790), CAP = Number(process.argv[4] || 16);
const { default: worker, Limiter } = await import(path.join(ROOT, "src/worker.js"));
const m = new Map();
const storage = {
  async get(k) { if (Array.isArray(k)) { const o = new Map(); for (const x of k) if (m.has(x)) o.set(x, structuredClone(m.get(x))); return o; } return m.has(k) ? structuredClone(m.get(k)) : undefined; },
  async put(k, v) { if (typeof k === "object") for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); else m.set(k, structuredClone(v)); },
  async delete(k) { for (const x of [].concat(k)) m.delete(x); },
  async list({ prefix }) { return new Map([...m].filter(([k]) => k.startsWith(prefix))); }
};
const lim = new Limiter({ storage });
const key = process.env.MF_TEST_KEY || "";
if (!key) { console.error("열쇠가 없어요"); process.exit(1); }
const env = { ANTHROPIC_API_KEY: key, ANTHROPIC_BASE_URL: "https://api.anthropic.com", AI_DAILY_CALLS: String(CAP),
  LIMITER: { idFromName: () => "all", get: () => ({ fetch: (u, i) => lim.fetch(new Request(u, i)) }) }, ASSETS: { fetch: async () => new Response("", { status: 404 }) } };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".txt": "text/plain" };
const log = [];
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:" + PORT);
  if (url.pathname === "/__usage") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ days: Object.fromEntries([...m].filter(([k]) => k.startsWith("d|"))), log })); return; }
  if (url.pathname.startsWith("/api/")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await worker.fetch(new Request(url, { method: req.method, headers: { "content-type": req.headers["content-type"] || "", "cf-connecting-ip": "127.0.0.1" }, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }), env, null);
    const text = await r.text();
    if (req.method === "POST") { let j = {}; try { j = JSON.parse(text); } catch (e) {} log.push({ status: r.status, error: j.error || null, stop: j.stop || null }); }
    res.writeHead(r.status, { "content-type": "application/json" }); res.end(text); return;
  }
  let f = path.join(ROOT, "public", url.pathname === "/" ? "index.html" : url.pathname);
  if (!existsSync(f) && existsSync(f + ".html")) f += ".html";
  if (!f.startsWith(path.join(ROOT, "public")) || !existsSync(f)) { res.writeHead(404); res.end("없음"); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
}).listen(PORT, "127.0.0.1", () => console.log("real server on", PORT, "cap", CAP));
