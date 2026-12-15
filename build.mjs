// node build.mjs
// src/app.html(화면 원본 하나)에서 올릴 파일을 만든다.
//   public/index.html  화면 뼈대
//   public/app.css     모양
//   public/app.js      계산과 화면 동작 (맨 앞에 AI 주소 한 줄이 붙는다)
//   src/ai-parts.js    서버가 쓰는 규칙 글과 도구 설명 — 화면 원본에 적힌 글을 그대로 뽑는다(두 곳에 따로 적지 않으려고)
// src/app.html 을 고치면 이 스크립트를 돌리고, 바뀐 파일을 함께 커밋한다.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(here, p), "utf8");
const write = (p, text) => { mkdirSync(path.dirname(path.join(here, p)), { recursive: true }); writeFileSync(path.join(here, p), text); };
const must = (ok, what) => { if (!ok) { console.error("빌드 멈춤: " + what); process.exit(1); } };

export const API_PATH = "/api/ai";
const CDN_XLSX = '<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>';

export function split(app) {
  const title = (/<title>([^<]*)<\/title>/.exec(app) || [])[1];
  const fonts = app.match(/<link [^>]*fonts\.googleapis\.com[^>]*>/g) || [];
  const s0 = app.indexOf("<style>"), s1 = app.indexOf("</style>");
  const j0 = app.lastIndexOf("<script>"), j1 = app.lastIndexOf("</script>");
  must(title, "제목을 찾지 못했어요");
  must(s0 >= 0 && s1 > s0 && j0 > s1 && j1 > j0, "<style> 와 마지막 <script> 를 찾지 못했어요");
  must(app.split("<style>").length === 2, "<style> 이 하나가 아니에요");
  must(app.includes(CDN_XLSX), "엑셀 읽는 스크립트 줄이 바뀌었어요");
  const css = app.slice(s0 + 7, s1).trim() + "\n";
  const js = app.slice(j0 + 8, j1).trim() + "\n";
  const body = app.slice(s1 + 8, j0).replace(CDN_XLSX, "").trim();
  must(!/<script[\s>]/.test(body), "본문에 다른 스크립트가 남아 있어요");
  must(!/\son[a-z]+\s*=\s*["']/i.test(body), "본문에 인라인 동작(on...=)이 있어요 — 보안 정책에 막혀요");
  return { title, fonts, css, js, body };
}

// 화면 원본에 적힌 규칙 글과 도구 설명을 값으로 꺼낸다
export function aiParts(js) {
  const rule = (name) => {
    const m = new RegExp("const " + name + "=`([^`]*)`;").exec(js);
    must(m, name + " 을 찾지 못했어요");
    must(!m[1].includes("${"), name + " 안에 끼워 넣는 값이 있어요");
    return new Function("return `" + m[1] + "`")();
  };
  const t0 = js.indexOf("/*AI_TOOLS_BEGIN*/"), t1 = js.indexOf("/*AI_TOOLS_END*/");
  must(t0 >= 0 && t1 > t0, "도구 설명 구역을 찾지 못했어요");
  const defs = new Function(js.slice(t0, t1) + ";return AI_TOOL_DEFS")();
  must(Array.isArray(defs) && defs.length > 0 && defs.every((d) => d.name && d.description && d.inputSchema), "도구 설명 모양이 달라요");
  return {
    rules: { chat: rule("AI_RULES"), read: rule("READ_RULES"), look: rule("LOOK_RULES") },
    tools: defs.map((d) => ({ name: d.name, description: d.description, input_schema: d.inputSchema }))
  };
}

export function page({ title, fonts, body }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<meta name="description" content="쿠팡 정산 파일을 넣으면 앞으로 6개월 동안 통장에 돈이 얼마나 남는지 계산해요. 파일은 이 브라우저 안에서만 읽어요.">
<title>${title}</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${fonts.filter((l) => l.includes("stylesheet")).join("\n")}
<link rel="stylesheet" href="/app.css">
</head>
<body>
${body}
<p class="fine sitefoot"><a href="/intro">도구 소개</a> · <a href="/feedback">의견 보내기</a> · <a href="/privacy">개인정보와 자료 안내</a></p>
<script src="/vendor/xlsx.full.min.js"></script>
<script src="/app.js"></script>
</body>
</html>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const parts = split(read("src/app.html"));
  const ai = aiParts(parts.js);
  write("public/index.html", page(parts));
  write("public/app.css", parts.css + "\n/* 공개 주소에서만 붙는 줄 */\n.sitefoot{max-width:560px;margin:0 auto;padding:8px 20px 112px;text-align:center}\n.sitefoot a{color:inherit}\nbody:not([data-screen=\"menu\"]) .sitefoot{display:none}\n");
  write("public/app.js", "window.MF_API=" + JSON.stringify(API_PATH) + ";\n" + parts.js);
  write("src/ai-parts.js",
    "// 자동으로 만든 파일이에요. 고치지 말고 src/app.html 을 고친 뒤 `node build.mjs` 를 돌려요.\n" +
    "export const RULES = " + JSON.stringify(ai.rules, null, 2) + ";\n\n" +
    "export const TOOLS = " + JSON.stringify(ai.tools, null, 2) + ";\n");
  console.log("만들었어요: public/index.html, public/app.css, public/app.js, src/ai-parts.js");
  console.log("규칙 글 길이(글자): 대화 " + ai.rules.chat.length + " · 파일 읽기 " + ai.rules.read.length + " · 살펴보기 " + ai.rules.look.length + " · 도구 " + ai.tools.length + "개");
}
