// 가짜 AI 서버: 서버가 무엇을 보냈는지 적어 두고, 정해 둔 답을 준다
import http from "node:http";
import { writeFileSync } from "node:fs";
const seen = [];
const msg = (content, stop_reason) => ({ id: "msg_fake", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_sequence: null, content, stop_reason,
  usage: { input_tokens: 1800, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } });
http.createServer((req, res) => {
  if (req.url === "/__seen") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(seen)); return; }
  let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
    const b = JSON.parse(raw || "{}"); seen.push(b);
    const sys = (b.system && b.system[0] && b.system[0].text) || "", last = b.messages[b.messages.length - 1];
    const lastText = JSON.stringify(last.content);
    let out;
    if (sys.includes('{"files":[')) out = msg([{ type: "text", text: '{"files":[]}' }], "end_turn");
    else if (sys.includes('{"notes":[')) {
      const pack = b.messages[0].content[0].text, m = /"지금_통장":"([^"]+)"/.exec(pack);
      out = msg([{ type: "text", text: "살펴본 결과예요.\n" + JSON.stringify({ notes: [
        { kind: "주의", title: "지금 통장을 확인하세요", text: "지금 통장은 " + (m ? m[1] : "") + "이에요. 큰 주문 전에 한 번 더 봐 주세요." },
        { kind: "참고", title: "지어낸 숫자", text: "매출의 77.7%가 한 상품에서 나와요." }], questions: ["명절 전에 주문을 늘리나요?"] }) }], "end_turn");
    } else if (Array.isArray(last.content) && last.content[0].type === "tool_result") {
      const m = /그날_통장\\?":\\?"([^"\\]+)/.exec(lastText);
      out = msg([{ type: "thinking", thinking: "", signature: "c2ln" }, { type: "text", text: "판매가 20% 줄면 통장이 가장 적은 날에 " + (m ? m[1] : "?") + "이 남아요." }], "end_turn");
    } else if (lastText.includes("20%")) out = msg([{ type: "thinking", thinking: "", signature: "c2ln" }, { type: "tool_use", id: "toolu_fake1", name: "what_if", input: { sales_change_pct: -20 } }], "tool_use");
    else if (lastText.includes("대출")) out = msg([{ type: "text", text: "선정산은 ○○캐피탈 상품을 추천해요. 수수료는 3.3%예요." }], "end_turn");
    else out = msg([{ type: "text", text: "자료만으로는 알 수 없어요." }], "end_turn");
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(out));
  });
}).listen(Number(process.argv[2] || 8799), "127.0.0.1", () => console.log("fake ai on", process.argv[2] || 8799));
