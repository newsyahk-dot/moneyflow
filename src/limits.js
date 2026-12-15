// 상한과 버전 표시. 서버(worker.js)와 테스트가 같이 쓴다.
// (worker.js 에서 값(글자·객체)을 내보내면 Cloudflare 실행 환경이 시작을 거절한다 — 함수와 클래스만 내보낼 수 있다. 그래서 따로 둔다)
export const VERSION = "2026-12-15.6"; // 배포가 반영됐는지 GET /api/ai 로 확인하는 표시

// 상한. 하루 횟수·비용 세 가지는 wrangler.jsonc 의 vars 가 우선하고, 거기에 없을 때 아래 값이 쓰여요.
export const LIMITS = {
  body: 48_000,        // 요청 본문(바이트)
  pack: 24_000,        // 자료(글자)
  turns: 12, turnText: 1_200,
  steps: 4, blocks: 12, result: 3_000, results: 4,
  dailyCalls: 500,     // 사이트 전체 하루 횟수
  dailyUsd: 0.5,       // 사이트 전체 하루 비용(달러, 추정). 한 달 내내 꽉 채워도 15달러쯤
  ipDaily: 60,         // 한 주소의 하루 횟수
  // 의견 보내기
  fbBody: 4_000,       // 요청 본문(바이트)
  fbText: 1_000,       // 의견 글(글자)
  fbIpDaily: 5,        // 한 주소의 하루 횟수
  fbDaily: 200,        // 사이트 전체 하루 횟수
  fbTotal: 1_000       // 저장해 두는 의견 수. 차면 더 받지 않는다
};
