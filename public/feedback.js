// 의견 보내기. 적은 글과 고른 답만 이 사이트의 서버(/api/feedback)로 보낸다. 계산 화면의 자료(통장, 파일 합계)는 읽지도 보내지도 않는다.
(() => {
  const $ = (id) => document.getElementById(id);
  const form = $("fb"), text = $("fb-text"), count = $("fb-count"), send = $("fb-send"), status = $("fb-status");
  const MAX = 1000;
  const say = (msg, bad) => { status.textContent = msg; status.className = "status" + (bad ? " bad" : ""); };
  const COPY = {
    bad_request: "글을 두 글자 넘게 적어 주세요.",
    too_large: "글이 너무 길어요. 1,000자 안으로 줄여 주세요.",
    rate_limited: "잠시 뒤에 다시 눌러 주세요.",
    ip_cap: "오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요.",
    day_cap: "오늘 받을 수 있는 의견이 다 찼어요. 내일 다시 보내 주세요.",
    full: "지금은 의견을 더 받을 수 없어요. 나중에 다시 보내 주세요.",
    origin: "이 화면에서는 보낼 수 없어요. 새로 고친 뒤 다시 해 주세요."
  };
  const picked = (name) => { const e = form.querySelector('input[name="' + name + '"]:checked'); return e ? e.value : ""; };
  text.addEventListener("input", () => { count.textContent = text.value.length.toLocaleString("ko-KR") + " / 1,000자"; if (status.textContent) say(""); });
  // 같은 답을 한 번 더 누르면 고른 것이 풀린다(안 골라도 되는 질문이라서)
  form.querySelectorAll(".seg input").forEach((r) => {
    r.addEventListener("click", () => { if (r.dataset.on === "1") { r.checked = false; r.dataset.on = ""; } else { form.querySelectorAll('input[name="' + r.name + '"]').forEach((o) => { o.dataset.on = ""; }); r.dataset.on = "1"; } });
  });
  // 파일 넣는 화면에서 왔으면, 되물을 길이 없으니 무엇을 적어 주면 좋은지 먼저 알려 준다
  if (new URLSearchParams(location.search).get("from") === "file") {
    $("fb-title").textContent = "파일이 잘 안 읽혔나요?";
    $("fb-lede").textContent = "어떤 파일에서 막혔는지 알려 주시면 읽는 법을 고칠게요. 파일 자체는 보내지 않아도 돼요.";
    text.placeholder = "판매자센터의 어느 메뉴에서 받은 파일인지, 화면에 어떤 안내가 나왔는지 적어 주세요. 파일 맨 윗줄의 칸 이름을 몇 개 적어 주시면 더 좋아요.";
  }
  let busy = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const t = text.value.trim();
    if (t.length < 2) { say("하고 싶은 말을 적어 주세요.", true); text.focus(); return; }
    if (t.length > MAX) { say(COPY.too_large, true); return; }
    busy = true; send.disabled = true; say("보내는 중이에요…");
    try {
      const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: t, kind: picked("kind"), fit: picked("fit"), pay: picked("pay") }) });
      let j = null;
      try { j = await res.json(); } catch (err) { j = null; }
      if (res.ok && j && j.ok) { $("form-wrap").hidden = true; const d = $("fb-done"); d.hidden = false; d.focus(); window.scrollTo(0, 0); return; }
      say(COPY[j && j.error] || "보내지 못했어요. 잠시 뒤에 다시 눌러 주세요.", true);
    } catch (err) {
      say("인터넷 연결을 확인한 뒤 다시 눌러 주세요.", true);
    }
    busy = false; send.disabled = false;
  });
})();
