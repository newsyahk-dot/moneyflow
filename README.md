# 돈 흐름 진단 (공개 주소 버전)

쿠팡 정산 파일을 넣으면 앞으로 6개월 동안 통장에 돈이 얼마나 남는지 계산하는 도구예요.
계산은 전부 브라우저 안에서 하고, **AI 기능을 누를 때만** 계산 결과가 이 사이트의 서버를 거쳐 AI에게 가요.
AI 비용은 사이트를 만든 사람이 내요(방문자는 로그인도 계정도 필요 없어요). 그래서 하루 상한을 걸어 뒀어요.

## 화면 흐름

결과는 세 장에서 끝난다: 결론 → 이유(통장 그림) → 할 일. 그 뒤 “더 궁금한 것”에서 주문·버티는 날·키우기·AI를 골라 들어간다.
고른 화면은 첫 장이 답이고, 더 자세한 화면은 그 아래 링크로만 간다. 계산 근거는 맨 끝에서 따로 연다.
한 문장에 숫자는 하나, 결론 화면의 줄은 서넛(가장 먼저 낼 부가세 포함)으로 묶는다.

## 구성

| 경로 | 내용 |
|---|---|
| `src/app.html` | 화면 원본 하나(모양·계산·화면 동작). **고치는 곳은 여기** |
| `build.mjs` | 원본에서 `public/index.html`·`app.css`·`app.js` 와 `src/ai-parts.js` 를 만든다 |
| `public/` | 실제로 올라가는 파일. Cloudflare 가 이 폴더를 그대로 올린다 — **원본을 고치면 `node build.mjs` 를 돌리고 함께 커밋** |
| `src/worker.js` | 서버. `/api/ai` 하나만 처리하고 나머지는 `public/` 을 그대로 준다. 하루 사용량 저장소(`Limiter`)도 여기 |
| `src/ai-parts.js` | AI 규칙 글과 도구 설명(자동 생성). 서버만 갖고 있고, 화면은 자료와 질문만 보낼 수 있다 |
| `src/limits.js` | 크기·횟수 상한과 버전 표시 |
| `wrangler.jsonc` | Cloudflare 배포 설정. 하루 상한 숫자(`vars`)도 여기 |
| `tests/` | 서버·빌드 테스트(인터넷 없이 돈다)와 브라우저 테스트(`tests/e2e/`) |

## 호스팅 (Cloudflare Workers)

1. Cloudflare 대시보드 → Workers & Pages → Create → **Import a repository** 로 이 저장소를 연결한다.
2. 설정: **Build command 비움, Deploy command `npx wrangler deploy`(기본값), 프로젝트 이름 `moneyflow`** — `wrangler.jsonc` 의 `name` 과 같아야 한다.
   의존 패키지(`package.json`)는 Cloudflare 가 알아서 설치한다.
3. 프로젝트 Settings → Variables and Secrets 에 **Secret** 으로 넣는다(값은 저장소·대화·코드 어디에도 적지 않는다).

| Secret 이름 | 값 | 꼭 필요한가 |
|---|---|---|
| `ANTHROPIC_API_KEY` | AI 열쇠 | 예. 없으면 AI 기능만 숨고 계산은 그대로 된다 |
| `USAGE_KEY` | 직접 정한 긴 글자 | 아니오. 넣으면 `/api/usage?k=그 글자` 에서 날짜별 횟수와 비용(추정)을 볼 수 있다 |
| `AI_OFF` | `1` | 아니오. 넣으면 AI 기능이 바로 꺼진다(급할 때 끄는 스위치). 지우면 다시 켜진다 |

배포가 반영됐는지는 `https://<주소>/api/ai` 를 열어 `{"ok":true,"ai":true,"v":"…"}` 인지 본다. `ai` 가 false 면 열쇠가 없거나 꺼 둔 것이다.

## AI 비용을 막는 장치

| 장치 | 값 | 바꾸는 곳 |
|---|---|---|
| 한 주소(IP)가 1분에 부를 수 있는 횟수 | 20 | `wrangler.jsonc` 의 `ratelimits` |
| 한 주소의 하루 횟수 | 60 | `wrangler.jsonc` 의 `vars.AI_IP_DAILY` |
| 사이트 전체 하루 횟수 | 500 | `vars.AI_DAILY_CALLS` |
| 사이트 전체 하루 비용(추정) | 0.5달러 | `vars.AI_DAILY_USD` |
| 한 번에 보낼 수 있는 크기 | 본문 48KB, 자료 2만 4천 자, 대화 12개, 도구 걸음 4번 | `src/limits.js` |
| 한 번의 답 길이 | 4,000 토큰 | `src/worker.js` 의 `MAX_TOKENS` |

- 하루 비용 상한을 한 달 내내 꽉 채워도 15달러쯤이다. 실제로 잰 값은 질문 하나에 1~2원, 살펴보기 한 번에 2원쯤이다.
- 비용은 토큰 수에 단가를 곱한 **추정**이다. 단가가 바뀌면 `src/worker.js` 의 `PRICE` 를 고친다. 마지막 안전망은 AI 회사 콘솔의 **월 지출 한도**다(코드 밖에서 걸어 둘 것).
- 상한에 닿으면 화면에 "오늘 준비된 AI 횟수를 다 썼어요"가 뜨고 계산 화면은 그대로 쓸 수 있다.
- 날짜는 한국 시각 기준이다. 대시보드에서 일반 변수로 숫자를 바꾸면 다음 배포 때 `wrangler.jsonc` 값으로 되돌아간다.

## 개인정보 — 화면에 적은 약속

- 올린 파일은 브라우저 안에서만 읽는다. 서버로 보내는 코드가 없고, 보안 정책(`public/_headers` 의 `connect-src 'self'`)으로 다른 곳에 보낼 수 없게 막아 뒀다.
- AI 기능을 누를 때만 계산 결과·질문(파일 읽기를 맡길 때는 칸 이름 등)이 서버를 거쳐 AI 회사로 간다. 구매자 이름·연락처·주소로 보이는 칸은 내용을 보내지 않는다.
- 서버는 받은 내용과 답을 저장하지도 기록하지도 않는다. 남기는 것은 날짜별 횟수와 비용 추정값뿐이다.
- 한 주소의 하루 횟수를 세려고, 접속 주소를 그날의 임의 값과 섞어 알아볼 수 없게 바꾼 값을 그날 하루만 둔다. 날이 바뀌면 지운다.
- 이 약속은 `public/privacy.html` 에 적혀 있고, `tests/build.test.mjs`·`tests/worker.test.mjs` 가 코드와 어긋나지 않는지 본다.

## 테스트

```bash
npm install
npm test                       # 서버·빌드 테스트 23개. 인터넷 없이 돈다(AI 는 가짜 서버가 대신한다)
node build.mjs                 # 화면 원본을 고친 뒤
npx wrangler deploy --dry-run  # 올릴 묶음이 만들어지는지

# 브라우저로 끝까지 눌러 보기 (Playwright 필요). 실제 Cloudflare 실행 환경 + 가짜 AI 서버
node tests/e2e/fake-ai.mjs 8799 &
npx wrangler dev --port 8788 --var ANTHROPIC_API_KEY:sk-fake-local --var ANTHROPIC_BASE_URL:http://127.0.0.1:8799 &
node tests/e2e/e2e.cjs
node tests/e2e/vat.cjs            # 부가세 내는 날과 금액(서버 없이 돈다)
node tests/e2e/walk.cjs           # 결과 화면을 하나씩 넘기며 버튼·넘침·오류를 본다(서버 없이 돈다)

# 실제 AI 로 한 바퀴 (돈이 든다: 8번 호출에 6원쯤. 호출 상한 16번)
MF_TEST_KEY=<열쇠가 든 환경변수 값> node tests/e2e/real-server.mjs . 8790 16 &
node tests/e2e/real.cjs
```

`tests/files/` 의 엑셀 세 개는 지어낸 시험 파일이다(이름·전화번호도 지어낸 것). **실제 정산 파일은 저장소에 넣지 않는다** — `.gitignore` 가 `*.xlsx`·`*.csv` 를 막는다.

## 아직 확인하지 못한 것

- 부가세는 일반과세자이고 물건값을 세금계산서로 공제받는다고 본 어림값이다. 1·7월 25일에 내고 4·10월 25일에 지난 반기 세액의 절반을 미리 낸다고 봤다. 오늘 이전에 쌓인 세액은 지금 판매 속도로 채운다. 간이과세자, 환급, 종합소득세는 넣지 않았다(`tests/e2e/vat.cjs`).

- 한 주소(IP)의 1분·하루 상한이 실제 주소에서 막는지는 확인하지 못했다. 클라우드 작업 환경은 나가는 주소가 요청마다 바뀌어서 같은 주소로 세어지지 않는다(연달아 60번 넘게 보내도 막히지 않았다). 로컬 실행 환경과 테스트에서는 막힌다. 사이트 전체 하루 상한은 주소와 상관없이 센다.

- 실제 쿠팡 정산·재고·광고비 파일로는 아직 돌려 보지 못했다(시험 파일은 지어낸 것이고, 광고 보고서의 칸 이름은 추측이다).
- 쿠팡 요금 할인이 끝나는 날과 그 뒤 요금은 공식 공지가 아닌 자료 기준이다.
- 검색에 걸리지 않게 해 뒀다(`noindex`). 실제 파일로 확인한 뒤 `build.mjs` 의 `robots` 줄을 지운다.
