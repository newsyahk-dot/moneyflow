// 받은 의견 읽기(만든 사람용). 열쇠는 요청 머리로만 보내고 어디에도 저장하지 않는다. 받은 글은 남이 적은 것이라 글자로만 넣는다(HTML 로 넣지 않는다).
(() => {
  const $ = (id) => document.getElementById(id);
  const form = $("rd"), key = $("rd-key"), go = $("rd-go"), status = $("rd-status");
  const NAMES = {
    kind: { stock: "사입", agent: "구매대행", both: "둘 다", none: "판매자 아님" },
    fit: { yes: "맞는 편", unsure: "잘 모름", no: "안 맞음" },
    pay: { no: "안 씀", free: "무료일 때만", "5k": "5천 원", "10k": "1만 원", "20k": "2만 원 넘게" }
  };
  const TITLES = { kind: "파는 방식", fit: "결과", pay: "낼 돈" };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const when = (at) => { const d = new Date(at); return isNaN(d) ? String(at || "") : d.toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
  let busy = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const k = key.value.trim();
    if (!k) { status.textContent = "열쇠를 넣어 주세요."; status.className = "status bad"; return; }
    busy = true; go.disabled = true; status.className = "status"; status.textContent = "불러오는 중이에요…";
    try {
      const res = await fetch("/api/feedback", { headers: { "x-key": k } });
      if (res.status === 404) { status.textContent = "열쇠가 맞지 않거나, Cloudflare 에 USAGE_KEY 가 정해져 있지 않아요."; status.className = "status bad"; }
      else if (!res.ok) { status.textContent = "불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요."; status.className = "status bad"; }
      else {
        const j = await res.json(), items = Array.isArray(j.items) ? j.items : [];
        status.textContent = "";
        $("rd-total").textContent = "모두 " + (Number(j.total) || items.length) + "건" + (items.length < (Number(j.total) || 0) ? " (새것부터 " + items.length + "건)" : "");
        const tally = $("rd-tally"); tally.replaceChildren();
        for (const f of ["kind", "fit", "pay"]) {
          const c = {};
          items.forEach((x) => { const v = String(x[f] || ""); if (NAMES[f][v]) c[v] = (c[v] || 0) + 1; });
          Object.keys(NAMES[f]).filter((v) => c[v]).forEach((v) => tally.append(el("span", TITLES[f] + " · " + NAMES[f][v] + " " + c[v])));
        }
        const list = $("rd-list"); list.replaceChildren();
        if (!items.length) list.append(el("p", "아직 받은 의견이 없어요.", "sub"));
        items.forEach((x) => {
          const box = el("div", null, "fb"), meta = el("div", null, "meta");
          meta.append(el("span", when(x.at)));
          for (const f of ["kind", "fit", "pay"]) { const v = NAMES[f][String(x[f] || "")]; if (v) meta.append(el("span", v)); }
          if (x.v) meta.append(el("span", "버전 " + String(x.v)));
          box.append(meta, el("p", String(x.text || "")));
          list.append(box);
        });
        $("rd-out").hidden = false;
      }
    } catch (err) { status.textContent = "인터넷 연결을 확인한 뒤 다시 눌러 주세요."; status.className = "status bad"; }
    busy = false; go.disabled = false;
  });
})();
