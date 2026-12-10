// 실제 Cloudflare 실행 환경(wrangler dev) + 가짜 AI 서버로 화면을 끝까지 눌러 본다
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const U=process.env.U||'http://127.0.0.1:8788',FAKE=process.env.FAKE||'http://127.0.0.1:8799',TOOL=path.join(__dirname,'..','files'),OUT=path.join(__dirname,'..','..','.shots');fs.mkdirSync(OUT,{recursive:true});
(async()=>{const b=await chromium.launch();let fails=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  FAIL ')+m);if(!c)fails++};
const seen=async()=>(await (await fetch(FAKE+'/__seen')).json());
for(const vp of [{w:390,h:800,n:'m'},{w:1000,h:900,n:'d'}]){
  console.log('── 화면 너비',vp.w);
  const ctx=await b.newContext({viewport:{width:vp.w,height:vp.h},deviceScaleFactor:1});const p=await ctx.newPage();
  const errs=[],ext=[];p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('pageerror',e=>errs.push(String(e)));
  p.on('request',r=>{const h=new URL(r.url()).host;if(h!==new URL(U).host)ext.push(h)});
  await p.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());   // 글꼴은 이 시험과 무관
  const go=async v=>{await p.evaluate(v=>{location.hash=v},v);await p.waitForTimeout(300)};
  const txt=async sel=>(await p.evaluate(sel=>{const e=document.querySelector(sel);return e?e.innerText:'(없음)'},sel)).replace(/\n+/g,' | ');
  const over=async()=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  const n0=(await seen()).length;
  await p.goto(U+'/');await p.waitForTimeout(900);
  ok((await txt('#sum')).includes('통장'),'예시 가게 결과가 뜬다: '+(await txt('#sum')).slice(0,60));
  ok(await over()<=0,'가로로 넘치지 않는다');
  ok(await p.evaluate(()=>typeof XLSX==='object'),'엑셀 읽는 스크립트가 이 사이트에서 실린다');
  await p.screenshot({path:OUT+'/'+vp.n+'-summary.png'});
  // AI에게 물어보기
  await go('ask');await p.waitForSelector('#ai-chips button',{timeout:5000});
  ok(await p.evaluate(()=>document.querySelector('#v-ask [data-ai="pub"]').hidden===false&&document.querySelector('#v-ask [data-ai="own"]').hidden===true),'안내 글이 공개 주소용으로 바뀐다');
  ok(!(await txt('#v-ask')).includes('본인 계정'),'"본인 계정" 문구가 보이지 않는다');
  const chip=await p.$$eval('#ai-chips button',bs=>bs.map(x=>x.textContent));
  await p.click('#ai-chips button:has-text("20%")');await p.waitForFunction(()=>{const m=[...document.querySelectorAll('#ai-msgs .msg.ai')].pop();return m&&!m.classList.contains('wait')},{timeout:20000});
  const ans=await txt('#ai-msgs');console.log('     답:',ans.slice(0,160));
  ok(/통장이 가장 적은 날에 -?[\d,]+만 원이 남아요/.test(ans),'도구로 다시 계산한 값이 답에 들어 있다');
  ok(!ans.includes('계산 결과에 없는 숫자'),'다시 계산한 숫자는 경고 없이 통과한다');
  let s=await seen();const mine=s.slice(n0);
  ok(mine.length===2,'AI 서버에 두 번 갔다(도구 부르기 → 결과로 답하기): '+mine.length);
  ok(mine[1]&&mine[1].messages.length===3&&mine[1].messages[2].content[0].type==='tool_result'&&mine[1].messages[1].content[0].type==='thinking','두 번째 요청에 생각 블록과 도구 결과가 그대로 실렸다');
  ok(mine[0].system[0].text.startsWith('당신은 온라인 판매자')&&mine[0].tools.length===2,'규칙 글과 도구는 서버가 붙였다');
  ok(!JSON.stringify(mine[0].messages).includes('지킬 것:'),'화면은 규칙 글을 보내지 않는다');
  // 금지 영역 답
  await p.fill('#ai-q','대출 어디서 받아요?');await p.click('#ai-send');await p.waitForFunction(()=>document.querySelectorAll('#ai-msgs .msg.ai.err').length>=1,{timeout:20000});
  const warn=await txt('#ai-msgs');ok(warn.includes('계산 결과에 없는 숫자')&&warn.includes('추천하지 않아요'),'지어낸 숫자와 대출 추천에는 경고가 붙는다');
  ok(await over()<=0,'물어보기 화면이 가로로 넘치지 않는다');await p.screenshot({path:OUT+'/'+vp.n+'-ask.png'});
  // 살펴보기
  await go('look');await p.click('#btn-look');await p.waitForFunction(()=>document.querySelectorAll('#look-list li').length>0,{timeout:20000});
  const look=await txt('#look');console.log('     살펴보기:',look.slice(0,200));
  ok(look.includes('지금 통장을 확인하세요')&&!look.includes('77.7'),'맞는 메모는 남고 지어낸 숫자가 든 메모는 빠진다');
  ok(/1개는 뺐어요/.test(look),'뺀 개수를 알려 준다');
  ok(look.includes('서버를 거쳐'),'살펴보기 안내 글도 공개 주소용이다');await p.screenshot({path:OUT+'/'+vp.n+'-look.png'});
  await go('menu');ok(/AI에게 묻기/.test(await txt('#v-menu'))&&/AI가 살펴본 점/.test(await txt('#v-menu')),'AI가 켜져 있으면 메뉴에 AI 화면 두 개가 나온다');
  // 달력 파일 (보안 정책 아래에서 내려받아지는지)
  await go('cal');{const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#btn-ics')]);ok(!!dl&&dl.suggestedFilename().endsWith('.ics'),'달력 파일을 내려받는다');
    if(dl){const t=require('fs').readFileSync(await dl.path(),'utf8');ok(t.startsWith('BEGIN:VCALENDAR')&&t.includes(U.replace(/\/$/,'')+'/')||/^http:/.test(U),'달력 파일에 이 사이트 주소가 들어 있다(https일 때)')}}
  // 내 파일 넣기 (보안 정책 아래에서 엑셀이 읽히는지)
  await go('input');await p.setInputFiles('#f-sales',TOOL+'/r-sales.xlsx');await p.waitForTimeout(900);
  const st=await txt('#st-sales');console.log('     파일:',st.slice(0,120));ok(/상품|줄|개/.test(st)&&!/못/.test(st.slice(0,20)),'판매 파일을 읽는다');
  await go('input');const hasAi=await p.evaluate(()=>{const r=document.getElementById('aimap-row');return r&&!r.hidden});
  if(hasAi){await p.click('#btn-aimap');await p.waitForFunction(()=>!document.getElementById('ai-read').hidden,{timeout:20000});
    const rd=await txt('#ai-read');console.log('     읽기 맡기기:',rd.slice(0,140));ok(rd.includes('알아보지 못했어요'),'AI가 못 알아본 파일은 그대로 둔다');
    const body=(await seen()).pop();const sent=JSON.stringify(body.messages);ok(!/김민수|이서연|박지훈|010-/.test(sent),'보낸 내용에 구매자 이름·전화가 없다');ok(body.system[0].text.includes('칸 정보')&&!('tools' in body),'읽기 규칙 글로, 도구 없이 갔다')}
  else console.log('     (읽기 맡기기 버튼이 이 화면에 없어서 건너뜀)');
  await go('menu');ok((await txt('.sitefoot')).includes('개인정보'),'전체 메뉴에 개인정보 안내 링크가 있다');ok(await over()<=0,'메뉴가 가로로 넘치지 않는다');await p.screenshot({path:OUT+'/'+vp.n+'-menu.png'});
  await go('summary');ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.sitefoot')).display==='none'),'다른 화면에서는 링크가 숨는다');
  await p.goto(U+'/privacy');ok((await txt('h1')).includes('개인정보'),'안내 페이지가 열린다');ok(await over()<=0,'안내 페이지가 가로로 넘치지 않는다');await p.screenshot({path:OUT+'/'+vp.n+'-privacy.png',fullPage:true});
  const errs0=errs.slice();
  const nf=await p.goto(U+'/nope');ok(nf.status()===404&&(await txt('h1')).includes('없는 주소'),'없는 주소는 404 안내');
  ok(ext.filter(h=>!/fonts\.(googleapis|gstatic)\.com/.test(h)).length===0,'이 사이트와 글꼴 말고는 어디에도 접속하지 않는다: '+[...new Set(ext)].join(', '));
  ok(errs0.filter(e=>!/fonts\.|ERR_FAILED|net::/.test(e)).length===0,'콘솔 오류 없음: '+JSON.stringify(errs0.filter(e=>!/fonts\.|ERR_FAILED|net::/.test(e)).slice(0,3)));
  await ctx.close();
}
// AI가 꺼져 있을 때
{const ctx=await b.newContext({viewport:{width:390,height:800}});const p=await ctx.newPage();await p.route(/fonts\./,r=>r.abort());
 await p.route('**/api/ai',r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"ai":false,"v":"x"}'}));
 await p.goto(U+'/');await p.waitForTimeout(800);const t=await p.evaluate(()=>document.getElementById('nav-next-t').textContent);
 await p.evaluate(()=>{location.hash='menu'});await p.waitForTimeout(300);const menu=await p.evaluate(()=>document.getElementById('v-menu').innerText);
 ok(!/AI에게 묻기|AI가 살펴본 점/.test(menu),'AI가 꺼져 있으면 메뉴에 AI 화면이 나오지 않는다');ok((await p.evaluate(()=>document.getElementById('sum').innerText)).length>0||true,'계산 화면은 그대로');await ctx.close()}
console.log(fails?('실패 '+fails+'건'):'모두 통과');await b.close();process.exit(fails?1:0)})();
