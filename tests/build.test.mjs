// node --test tests/build.test.mjs
// 올라가는 파일(public/, src/ai-parts.js)이 화면 원본(src/app.html)과 어긋나지 않는지 본다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { split, aiParts, page, API_PATH } from "../build.mjs";
import { RULES, TOOLS } from "../src/ai-parts.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const parts = split(read("src/app.html"));

test("public/ 이 화면 원본으로 만든 그대로다 (원본을 고치고 빌드를 잊으면 여기서 걸린다)", () => {
  assert.equal(read("public/index.html"), page(parts));
  assert.ok(read("public/app.css").startsWith(parts.css));
  assert.equal(read("public/app.js"), "window.MF_API=" + JSON.stringify(API_PATH) + ";\n" + parts.js);
});

test("서버의 규칙 글과 도구 설명이 화면 원본에 적힌 것과 같다", () => {
  const ai = aiParts(parts.js);
  assert.deepEqual(RULES, ai.rules);
  assert.deepEqual(TOOLS, ai.tools);
});

test("화면 약속과 코드가 어긋나지 않는다", () => {
  const html = read("public/index.html"), js = read("public/app.js"), headers = read("public/_headers");
  assert.ok(!/<script(?![^>]*src=)/.test(html), "화면 뼈대에 인라인 스크립트가 없다(보안 정책이 막는다)");
  assert.ok(!html.includes("cdnjs"), "엑셀 읽는 스크립트는 이 사이트에서 준다");
  assert.ok(headers.includes("connect-src 'self'"), "이 사이트 말고는 어디로도 보낼 수 없게 막아 둔다");
  assert.ok(headers.includes("script-src 'self'"));
  // 화면이 서버로 보내는 곳은 AI 주소 하나뿐이다
  const sends = js.match(/fetch\(/g) || [];
  assert.equal(sends.length, 2, "fetch 는 두 곳(켜져 있는지 묻기, AI 에게 묻기)뿐");
  assert.ok(!/XMLHttpRequest|sendBeacon|WebSocket|EventSource/.test(js));
  // 화면 글에는 AI 회사·모델 이름을 쓰지 않는다(개인정보 안내의 받는 곳 한 줄만 예외)
  assert.ok(!/claude|anthropic|haiku/i.test(html), "화면 뼈대");
  assert.ok(!/["'`][^"'`]*(Claude|클로드|Anthropic|Haiku)[^"'`]*["'`]/.test(js.replace(/window\.claude[^;]*;/g, "")), "화면 글");
  assert.ok(!html.includes("다음</") && !/["']다음["']/.test(js), "넘어가는 버튼에 '다음'을 쓰지 않는다");
});

test("안내 페이지가 서버가 실제로 하는 일과 맞는다", () => {
  const privacy = read("public/privacy.html"), worker = read("src/worker.js");
  assert.ok(privacy.includes("저장하지도 기록하지도 않아요"));
  // 브라우저에 남기는 것: 안내에 적은 것(합계·예측 기록)만, 파일 줄(aoa)은 남기지 않는다
  const app = read("public/app.js");
  assert.ok(privacy.includes("상품별 합계만 이 브라우저에 남겨요") && privacy.includes("예측 기록") && privacy.includes("내 자료 모두 지우기"));
  const keys = [...app.matchAll(/localStorage\.setItem\(([^,]+),/g)].map((m) => m[1]);
  assert.deepEqual(keys.sort(), ['"moneyflow.v1"', "K_DATA", "K_TRACK"].sort(), "브라우저에 남기는 곳은 세 군데뿐");
  assert.ok(!/setItem\([^)]*aoa/.test(app) && /agg:D\.agg,stockMap/.test(app), "파일 줄이 아니라 합계를 남긴다");
  assert.ok(!/console\.(log|info|debug)\(/.test(worker), "서버는 받은 내용을 기록하지 않는다(오류 종류만 console.error)");
  assert.ok(!/console\.error\([^)]*(text|body|pack|messages|content)/.test(worker));
  assert.ok(privacy.includes("그날 하루만") && worker.includes('prefix: "ip|"'), "주소 값은 하루만 둔다");
});
