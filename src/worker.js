/* 돈 흐름 진단 — 서버 (Cloudflare Worker).
 *
 * 하는 일은 둘이에요. 화면이 보낸 "계산 결과와 질문"을 AI에게 대신 물어 주고 답을 돌려줘요. 그리고 사람이 '의견 보내기'에 적은 글을 받아 둬요.
 * AI 열쇠는 Cloudflare 의 Secret(ANTHROPIC_API_KEY)에만 있어요. 응답·오류·기록 어디에도 싣지 않아요.
 *
 *   GET  /api/ai     → { ok, ai, v }  AI 를 쓸 수 있는지만 알려 줘요
 *   POST /api/ai     → { content, stop }  한 번에 한 걸음. 다시 계산하는 도구는 화면(브라우저)이 돌려요
 *   GET  /api/usage?k=  → 날짜별 횟수와 쓴 돈(추정). Secret USAGE_KEY 가 없거나 다르면 404
 *   POST /api/feedback  → { ok }  '의견 보내기'에 적은 글과 고른 답을 저장해요
 *   GET  /api/feedback  → 받은 의견 목록. 요청 머리의 x-key 가 Secret USAGE_KEY 와 같을 때만. 아니면 404
 *
 * 지키는 것:
 *   - 규칙 글과 도구 설명은 서버가 갖고 있어요(src/ai-parts.js). 화면은 자료와 질문만 보낼 수 있어요.
 *   - 보낼 수 있는 크기, 대화 길이, 도구 걸음 수에 상한이 있어요.
 *   - 한 주소(IP)가 1분에 보낼 수 있는 횟수, 하루에 보낼 수 있는 횟수, 사이트 전체의 하루 횟수와 하루 비용에 상한이 있어요.
 *   - 받은 자료와 질문, AI 의 답은 저장하지도 기록(log)하지도 않아요. 남기는 것은 날짜별 횟수와 쓴 돈(추정)뿐이에요.
 *     하루 횟수를 세려고 접속 주소(IP)를 알아볼 수 없게 바꾼 값을 그날 하루만 갖고 있다가 날이 바뀌면 지워요.
 *   - 저장하는 글은 하나뿐이에요: 사람이 '의견 보내기'에 직접 적어 보낸 글과 고른 답, 받은 시각. 접속 주소는 함께 저장하지 않아요.
 *
 * 그 밖의 경로는 정적 파일(public/)로 넘겨요.
 */
import Anthropic from "@anthropic-ai/sdk";
import { RULES, TOOLS } from "./ai-parts.js";
import { VERSION, LIMITS } from "./limits.js";

const MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 4000;               // 생각하는 분량도 여기에 들어가요. 2000 이면 살펴보기가 중간에 끊겼어요(실측)
// 100만 토큰당 달러. 프롬프트가 10만 토큰 이하일 때의 값(이 서버는 그보다 훨씬 작게 막아 둬요). 값이 바뀌면 여기만 고쳐요.
const PRICE = { input: 0.10, output: 0.50, cacheRead: 0.01, cacheWrite: 0.125 };

const MODES = ["chat", "read", "look"];
// 의견 보내기에서 고를 수 있는 답. 여기에 없는 값은 빈칸으로 받는다
const FB_CHOICES = { kind: ["stock", "agent", "both", "none"], fit: ["yes", "unsure", "no"], pay: ["no", "free", "5k", "10k", "20k"] };
const BLOCK_TYPES = ["thinking", "redacted_thinking", "text", "tool_use"];

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
const fail = (error, status) => json({ error }, status);
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };

export function kstDay(now) { // 한국 날짜 YYYYMMDD
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, "");
}

// 화면이 보낸 것을 믿지 않고 하나씩 확인해서 AI 에게 보낼 messages 를 만든다. 통과하지 못하면 { error }.
export function buildMessages(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "bad_request" };
  const mode = body.mode;
  if (!MODES.includes(mode)) return { error: "bad_request" };
  const pack = body.pack;
  if (typeof pack !== "string" || !pack.trim()) return { error: "bad_request" };
  if (pack.length > LIMITS.pack) return { error: "too_large" };
  const first = { role: "user", content: [{ type: "text", text: "[자료]\n" + pack }] };
  if (mode !== "chat") return { mode, messages: [first], last: false };

  const turns = body.turns, steps = body.steps == null ? [] : body.steps;
  if (!Array.isArray(turns) || turns.length < 1 || turns.length > LIMITS.turns || turns.length % 2 !== 1) return { error: "bad_request" };
  if (!Array.isArray(steps) || steps.length > LIMITS.steps) return { error: "bad_request" };
  const messages = [first];
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i], role = i % 2 === 0 ? "user" : "assistant"; // 질문으로 시작해 번갈아 오고 질문으로 끝난다
    if (!t || t.role !== role || typeof t.content !== "string" || !t.content.trim()) return { error: "bad_request" };
    if (t.content.length > LIMITS.turnText) return { error: "too_large" };
    if (i === 0) first.content.push({ type: "text", text: "[질문]\n" + t.content });
    else messages.push({ role, content: t.content });
  }
  const names = TOOLS.map((t) => t.name);
  for (const s of steps) {
    if (!s || !Array.isArray(s.assistant) || !Array.isArray(s.results)) return { error: "bad_request" };
    if (s.assistant.length < 1 || s.assistant.length > LIMITS.blocks || s.results.length > LIMITS.results) return { error: "bad_request" };
    const ids = [];
    for (const b of s.assistant) {
      if (!b || typeof b !== "object" || !BLOCK_TYPES.includes(b.type)) return { error: "bad_request" };
      if (b.type === "tool_use") {
        if (typeof b.id !== "string" || b.id.length > 100 || !names.includes(b.name) || !b.input || typeof b.input !== "object") return { error: "bad_request" };
        ids.push(b.id);
      }
    }
    if (!ids.length || ids.length !== s.results.length) return { error: "bad_request" };
    const results = [];
    for (let i = 0; i < ids.length; i++) {
      const r = s.results[i];
      if (!r || r.tool_use_id !== ids[i] || typeof r.content !== "string") return { error: "bad_request" };
      if (r.content.length > LIMITS.result) return { error: "too_large" };
      results.push({ type: "tool_result", tool_use_id: ids[i], content: r.content || "(빈 결과)", ...(r.is_error === true ? { is_error: true } : {}) });
    }
    // 생각 블록은 받은 그대로 돌려보내야 한다(고치면 AI 쪽에서 거절한다)
    messages.push({ role: "assistant", content: s.assistant }, { role: "user", content: results });
  }
  return { mode, messages, last: steps.length >= LIMITS.steps };
}

// 쓴 토큰을 돈으로(100만분의 1달러 단위). 추정값이고 청구서와 조금 다를 수 있다.
export function costMicro(usage) {
  const u = usage || {};
  return Math.round((u.input_tokens || 0) * PRICE.input + (u.output_tokens || 0) * PRICE.output +
    (u.cache_read_input_tokens || 0) * PRICE.cacheRead + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite);
}

function limiter(env) { return env.LIMITER.get(env.LIMITER.idFromName("all")); }

// 다른 사이트의 화면이 이 주소를 부르는 것을 막는다
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let host = "";
  try { host = new URL(origin).host; } catch (e) { host = ""; }
  return host === new URL(request.url).host;
}

// 의견 보내기: 화면이 보낸 것을 믿지 않고 확인해서 저장할 모양으로 만든다. 통과하지 못하면 { error }.
export function buildFeedback(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "bad_request" };
  if (typeof body.text !== "string") return { error: "bad_request" };
  // 줄바꿈 말고 보이지 않는 제어 글자는 지우고, 빈 줄이 길게 이어지면 줄인다
  const text = body.text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 2) return { error: "bad_request" };
  if (text.length > LIMITS.fbText) return { error: "too_large" };
  const pick = (k) => (FB_CHOICES[k].includes(body[k]) ? body[k] : "");
  return { item: { text, kind: pick("kind"), fit: pick("fit"), pay: pick("pay") } };
}

async function ask(env, built) {
  const client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 40_000,
    ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {})
  });
  const chat = built.mode === "chat";
  return client.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: "low" },
    // 도구 설명과 규칙 글은 누가 물어도 같아서 캐시에 올려 둔다(자료와 질문은 그 뒤에 온다)
    system: [{ type: "text", text: RULES[built.mode], cache_control: { type: "ephemeral" } }],
    ...(chat ? { tools: TOOLS, ...(built.last ? { tool_choice: { type: "none" } } : {}) } : {}),
    messages: built.messages
  });
}

async function ai(request, env, ctx, now) {
  const on = !!env.ANTHROPIC_API_KEY && env.AI_OFF !== "1" && !!env.LIMITER;
  if (request.method === "GET") return json({ ok: true, ai: on, v: VERSION });
  if (request.method !== "POST") return fail("method", 405);
  if (!sameOrigin(request)) return fail("origin", 403);
  if (!(request.headers.get("content-type") || "").includes("application/json")) return fail("bad_request", 400);
  if (!on) return fail("ai_off", 503);
  if (Number(request.headers.get("content-length") || 0) > LIMITS.body) return fail("too_large", 413);
  let text = "";
  try { text = await request.text(); } catch (e) { return fail("bad_request", 400); }
  if (new TextEncoder().encode(text).length > LIMITS.body) return fail("too_large", 413);
  let body = null;
  try { body = JSON.parse(text); } catch (e) { return fail("bad_request", 400); }
  const built = buildMessages(body);
  if (built.error) return fail(built.error, built.error === "too_large" ? 413 : 400);

  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (env.PER_MINUTE) { // 1분 상한. Cloudflare 가 세어 주고 이 서버는 아무것도 남기지 않는다
    try { const r = await env.PER_MINUTE.limit({ key: ip }); if (!r.success) return fail("rate_limited", 429); } catch (e) { /* 세지 못하면 하루 상한에 맡긴다 */ }
  }
  const day = kstDay(now);
  let take;
  try {
    const res = await limiter(env).fetch("https://limiter/take", { method: "POST", body: JSON.stringify({
      day, ip, calls: num(env.AI_DAILY_CALLS, LIMITS.dailyCalls), usd: num(env.AI_DAILY_USD, LIMITS.dailyUsd), ipCalls: num(env.AI_IP_DAILY, LIMITS.ipDaily) }) });
    take = await res.json();
  } catch (e) { return fail("ai_off", 503); } // 세지 못하면 열어 두지 않고 닫는다(비용 상한이 먼저)
  if (!take || !take.ok) return fail(take && take.why === "ip" ? "ip_cap" : "day_cap", 429);

  let res;
  try { res = await ask(env, built); }
  catch (e) {
    // 무엇을 보냈는지는 기록하지 않는다. 오류 종류만 남긴다
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.PaymentRequiredError) { console.error("ai: 열쇠가 거절됐거나 충전한 돈이 떨어짐"); return fail("ai_off", 503); }
    if (e instanceof Anthropic.RateLimitError) { console.error("ai: 한도(429)"); return fail("rate_limited", 429); }
    if (e instanceof Anthropic.BadRequestError) { console.error("ai: 요청 거절(400)"); return fail("bad_request", 400); }
    console.error("ai: 호출 실패", e instanceof Anthropic.APIError ? e.status : "연결");
    return fail("server", 502);
  }
  const spend = limiter(env).fetch("https://limiter/spend", { method: "POST", body: JSON.stringify({ day, micro: costMicro(res.usage) }) }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(spend); else await spend;

  if (res.stop_reason === "refusal") return json({ error: "refused" });
  const content = Array.isArray(res.content) ? res.content : [];
  // 도구를 부른 걸음은 블록을 그대로 돌려준다(화면이 다음 요청에 그대로 실어 보낸다). 마지막 답은 글만 준다
  if (res.stop_reason === "tool_use" && built.mode === "chat") return json({ content, stop: "tool_use" });
  return json({ content: content.filter((b) => b.type === "text").map((b) => ({ type: "text", text: b.text })), stop: res.stop_reason });
}

function sameKey(a, b) { // 길이가 같을 때 글자마다 비교한다
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function usage(url, env) {
  if (!env.USAGE_KEY || !env.LIMITER || !sameKey(url.searchParams.get("k") || "", env.USAGE_KEY)) return fail("not_found", 404);
  try { return json(await (await limiter(env).fetch("https://limiter/days")).json()); } catch (e) { return fail("server", 502); }
}

async function feedback(request, env, now) {
  if (!env.LIMITER) return fail("off", 503);
  if (request.method === "GET") { // 읽기는 열쇠가 맞을 때만. 열쇠는 주소가 아니라 요청 머리로 받는다(주소에 남지 않게)
    if (!env.USAGE_KEY || !sameKey(request.headers.get("x-key") || "", env.USAGE_KEY)) return fail("not_found", 404);
    try { return json(await (await limiter(env).fetch("https://limiter/fb-list")).json()); } catch (e) { return fail("server", 502); }
  }
  if (request.method !== "POST") return fail("method", 405);
  if (!sameOrigin(request)) return fail("origin", 403);
  if (!(request.headers.get("content-type") || "").includes("application/json")) return fail("bad_request", 400);
  if (Number(request.headers.get("content-length") || 0) > LIMITS.fbBody) return fail("too_large", 413);
  let raw = "";
  try { raw = await request.text(); } catch (e) { return fail("bad_request", 400); }
  if (new TextEncoder().encode(raw).length > LIMITS.fbBody) return fail("too_large", 413);
  let body = null;
  try { body = JSON.parse(raw); } catch (e) { return fail("bad_request", 400); }
  const built = buildFeedback(body);
  if (built.error) return fail(built.error, built.error === "too_large" ? 413 : 400);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (env.PER_MINUTE) {
    try { const r = await env.PER_MINUTE.limit({ key: "fb|" + ip }); if (!r.success) return fail("rate_limited", 429); } catch (e) { /* 세지 못하면 하루 상한에 맡긴다 */ }
  }
  let put;
  try {
    const res = await limiter(env).fetch("https://limiter/fb-put", { method: "POST", body: JSON.stringify({
      day: kstDay(now), ip, at: now.toISOString().slice(0, 16) + "Z", v: VERSION, item: built.item,
      ipCalls: LIMITS.fbIpDaily, calls: LIMITS.fbDaily, total: LIMITS.fbTotal }) });
    put = await res.json();
  } catch (e) { return fail("server", 502); }
  if (!put || !put.ok) return fail(put && put.why === "ip" ? "ip_cap" : put && put.why === "full" ? "full" : "day_cap", 429);
  return json({ ok: true });
}

async function withNotFoundPage(request, env) {
  const res = await env.ASSETS.fetch(request);
  if (res.status !== 404 || request.method !== "GET") return res;
  try {
    const page = await env.ASSETS.fetch(new Request(new URL("/404", request.url), { method: "GET" }));
    if (!page.ok) return res;
    return new Response(page.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  } catch (e) { return res; }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/ai") return ai(request, env, ctx, new Date());
    if (url.pathname === "/api/usage") return request.method === "GET" ? usage(url, env) : fail("method", 405);
    if (url.pathname === "/api/feedback") return feedback(request, env, new Date());
    if (url.pathname.startsWith("/api/")) return fail("not_found", 404);
    return withNotFoundPage(request, env);
  }
};

/* 하루 사용량을 세는 저장소 (Durable Object 하나).
 *   today            → 오늘 날짜(한국 날짜)
 *   salt             → 오늘의 임의 값. 접속 주소를 알아볼 수 없게 바꿀 때 섞는다. 날이 바뀌면 새로 만든다
 *   ip|<바꾼 값>      → 그 주소의 오늘 횟수. 날이 바뀌면 모두 지운다
 *   d|YYYYMMDD       → { n: 횟수, micro: 쓴 돈(100만분의 1달러) }  최근 60일만 둔다
 *   ip|f|<바꾼 값>    → 그 주소가 오늘 의견을 보낸 횟수. 날이 바뀌면 모두 지운다
 *   fd|YYYYMMDD      → 그날 받은 의견 수. 최근 60일만 둔다
 *   f|<받은 순서>     → 의견 하나 { at: 받은 시각(분까지), v: 화면 버전, text, kind, fit, pay }
 * AI 에게 보낸 자료, 질문, 답, 원래 접속 주소는 여기에 오지 않거나 남지 않는다. 글로 남는 것은 사람이 '의견 보내기'에 직접 적은 것뿐이다.
 */
export class Limiter {
  constructor(state) { this.state = state; }
  async roll(day) {
    const s = this.state.storage;
    if ((await s.get("today")) === day) return;
    const old = await s.list({ prefix: "ip|" });
    if (old.size) await s.delete([...old.keys()]);
    for (const prefix of ["d|", "fd|"]) {
      const days = [...(await s.list({ prefix })).keys()].sort();
      if (days.length > 60) await s.delete(days.slice(0, days.length - 60));
    }
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await s.put({ today: day, salt });
  }
  async fetch(request) {
    const s = this.state.storage, op = new URL(request.url).pathname;
    if (op === "/days") {
      const out = {};
      for (const [k, v] of await s.list({ prefix: "d|" })) out[k.slice(2)] = { calls: v.n, usd: Math.round(v.micro / 100) / 10000 };
      return Response.json(out);
    }
    if (op === "/fb-list") { // 받은 의견, 새것부터 300개까지
      const all = [...(await s.list({ prefix: "f|" })).values()].reverse();
      return Response.json({ total: all.length, items: all.slice(0, 300) });
    }
    let q = null;
    try { q = await request.json(); } catch (e) { q = null; }
    if (!q || !/^\d{8}$/.test(q.day || "")) return new Response(null, { status: 400 });
    await this.roll(q.day);
    if (op === "/fb-put") {
      const data = new TextEncoder().encode((await s.get("salt")) + "|" + String(q.ip || ""));
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
      const ipKey = "ip|f|" + hash, dayKey = "fd|" + q.day, got = await s.get([ipKey, dayKey]);
      const mine = got.get(ipKey) || 0, today = got.get(dayKey) || 0;
      if (mine >= q.ipCalls) return Response.json({ ok: false, why: "ip" });
      if (today >= q.calls) return Response.json({ ok: false, why: "day" });
      if ((await s.list({ prefix: "f|" })).size >= q.total) return Response.json({ ok: false, why: "full" });
      const i = q.item || {}, rand = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("");
      // 주소는 넣지 않는다. 받은 순서대로 읽히게 시각을 열쇠 앞에 둔다
      await s.put({ ["f|" + String(Date.now()).padStart(14, "0") + "|" + rand]: { at: String(q.at || ""), v: String(q.v || ""), text: String(i.text || ""), kind: String(i.kind || ""), fit: String(i.fit || ""), pay: String(i.pay || "") },
        [ipKey]: mine + 1, [dayKey]: today + 1 });
      return Response.json({ ok: true });
    }
    const key = "d|" + q.day;
    if (op === "/spend") {
      const tot = (await s.get(key)) || { n: 0, micro: 0 };
      tot.micro += Math.max(Number(q.micro) || 0, 0);
      await s.put(key, tot);
      return new Response(null, { status: 204 });
    }
    if (op === "/take") {
      // 주소를 바꾼 값부터 만든다. 그 뒤로는 저장소 읽기와 쓰기만 이어져서 다른 요청이 사이에 끼어들지 못한다
      const data = new TextEncoder().encode((await s.get("salt")) + "|" + String(q.ip || ""));
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
      const ipKey = "ip|" + hash, got = await s.get([key, ipKey]);
      const tot = got.get(key) || { n: 0, micro: 0 }, mine = got.get(ipKey) || 0;
      if (tot.n >= q.calls || tot.micro >= q.usd * 1e6) return Response.json({ ok: false, why: "day" });
      if (mine >= q.ipCalls) return Response.json({ ok: false, why: "ip" });
      tot.n += 1;
      await s.put({ [key]: tot, [ipKey]: mine + 1 });
      return Response.json({ ok: true, left: q.calls - tot.n });
    }
    return new Response(null, { status: 404 });
  }
}
