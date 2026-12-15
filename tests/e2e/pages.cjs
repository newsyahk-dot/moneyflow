// 안내 한 장, 의견 보내기, 받은 의견 읽기를 실제 실행 환경에서 눌러 본다.
// 먼저 띄울 것: npx wrangler dev --port 8788 --var USAGE_KEY:local-read-key  (README 참고)
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const U=process.env.U||'http://127.0.0.1:8788',KEY=process.env.READ_KEY||'local-read-key',OUT=path.join(__dirname,'..','..','.shots');fs.mkdirSync(OUT,{recursive:true});
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  !!  ')+m);if(!c)bad++};
(async()=>{const b=await chromium.launch();const errs=[];
 const open=async(w,scheme)=>{const ctx=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,colorScheme:scheme||'light'});const p=await ctx.newPage();
   p.on('pageerror',e=>errs.push(String(e)));// 틀린 열쇠로 읽으면 서버가 404 를 주는 것이 맞다 — 그 주소의 404 만 오류로 세지 않는다
   p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR_(INTERNET|NAME|CONNECTION|FAILED)/.test(m.text())&&!(/404/.test(m.text())&&/\/api\/feedback$/.test((m.location()||{}).url||'')))errs.push(m.text())});return p};
 const over=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 const stamp='시험 의견 '+Date.now();

 console.log('== 1. 안내 한 장');
 for(const [w,s] of [[390,'light'],[320,'light'],[390,'dark'],[1000,'light']]){const p=await open(w,s);await p.goto(U+'/intro',{waitUntil:'networkidle'});await p.waitForTimeout(300);
   ok(await over(p)<=0,w+' '+s+': 넘치지 않음');await p.screenshot({path:OUT+'/intro-'+w+'-'+s+'.png',fullPage:true});
   if(w===390&&s==='light'){const t=await p.evaluate(()=>document.body.innerText);
     ok(/통장이 비는 날/.test(t)&&/예시 화면 · 지어낸 가게/.test(t)&&/아직 시험 중이에요/.test(t)&&/예측이 아니라 계산이에요/.test(t),'무엇을 하는지와 확인 못 한 것이 같이 적혀 있다');
     ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.demo .ln')).stroke!=='none'),'예시 그림이 그려진다');
     const hrefs=await p.evaluate(()=>[...document.querySelectorAll('a')].map(a=>a.getAttribute('href')));ok(['/','/#input','/feedback','/privacy'].every(h=>hrefs.includes(h)),'도구·내 파일·의견·개인정보 안내로 가는 길이 있다');
     await p.click('.cta .go');await p.waitForTimeout(900);ok(new URL(p.url()).pathname==='/'&&await p.evaluate(()=>!!document.getElementById('sum')),'‘예시 가게로 먼저 보기’가 도구로 이어진다')}
   await p.context().close()}

 console.log('== 2. 도구에서 안내와 의견으로 가는 길');
 {const p=await open(390);await p.goto(U+'/',{waitUntil:'networkidle'});await p.waitForTimeout(900);
  ok(/모자라요/.test(await p.evaluate(()=>[...document.querySelectorAll('#sum [data-part="summary"]')].map(e=>e.innerText).join(' '))),'예시 가게의 첫 화면이 안내 한 장과 같은 장면이다(통장이 모자라요) — 날짜에 따라 드물게 아닐 수 있다');
  await p.evaluate(()=>{location.hash='input'});await p.waitForTimeout(400);ok(await p.isVisible('a[href="/feedback?from=file"]'),'파일 넣는 화면에 ‘파일이 잘 안 읽히나요?’ 줄이 보인다');
  await p.click('a[href="/feedback?from=file"]');await p.waitForTimeout(900);ok(/파일이 잘 안 읽혔나요/.test(await p.textContent('#fb-title'))&&/칸 이름/.test(await p.getAttribute('#fb-text','placeholder')),'그 줄로 가면 무엇을 적으면 좋은지 알려 준다');
  await p.goto(U+'/',{waitUntil:'networkidle'});await p.waitForTimeout(700);
  await p.evaluate(()=>{location.hash='pick'});await p.waitForTimeout(400);ok(await p.isVisible('#v-pick a[href="/feedback"]'),'‘더 궁금한 것’에 의견 보내기 줄이 보인다');
  await p.evaluate(()=>{location.hash='menu'});await p.waitForTimeout(400);ok(await p.isVisible('.sitefoot a[href="/intro"]')&&await p.isVisible('.sitefoot a[href="/feedback"]'),'전체 메뉴 아래에 도구 소개와 의견 보내기가 있다');
  await p.context().close()}

 console.log('== 3. 의견 보내기');
 {const p=await open(390);await p.goto(U+'/feedback',{waitUntil:'networkidle'});await p.waitForTimeout(300);
  ok(await over(p)<=0,'넘치지 않음');ok(/이름, 연락처, 가게 이름은 적지 말아 주세요/.test(await p.textContent('.note')),'보내기 전에 저장된다는 것과 적지 말 것을 알려 준다');
  await p.screenshot({path:OUT+'/feedback-390.png',fullPage:true});
  await p.click('#fb-send');await p.waitForTimeout(200);ok(/적어 주세요/.test(await p.textContent('#fb-status'))&&await p.isVisible('#form-wrap'),'빈 채로는 보내지 않는다');
  await p.fill('#fb-text',stamp+'\n주문 수량 칸이 헷갈렸어요 <b>굵게</b>');ok(/ \/ 1,000자/.test(await p.textContent('#fb-count')),'글자 수가 보인다');
  await p.click('input[name="kind"][value="agent"]',{force:true});await p.click('input[name="fit"][value="no"]',{force:true});await p.click('input[name="pay"][value="10k"]',{force:true});
  await p.click('input[name="fit"][value="no"]',{force:true});ok(!(await p.isChecked('input[name="fit"][value="no"]')),'같은 답을 한 번 더 누르면 풀린다');
  await p.click('#fb-send');await p.waitForSelector('#fb-done:not([hidden])',{timeout:8000});ok(!(await p.isVisible('#form-wrap'))&&/잘 받았어요/.test(await p.textContent('#fb-done')),'보내면 고맙다는 화면으로 바뀐다');
  await p.screenshot({path:OUT+'/feedback-done.png',fullPage:true});
  const q=await open(320);await q.goto(U+'/feedback',{waitUntil:'networkidle'});await q.waitForTimeout(300);ok(await over(q)<=0,'320px 넘치지 않음');await q.screenshot({path:OUT+'/feedback-320.png',fullPage:true});await q.context().close();
  await p.context().close()}

 console.log('== 4. 받은 의견 읽기');
 {const p=await open(390);await p.goto(U+'/read',{waitUntil:'networkidle'});await p.waitForTimeout(300);
  await p.fill('#rd-key','wrong-key');await p.click('#rd-go');await p.waitForTimeout(700);ok(/열쇠가 맞지 않거나/.test(await p.textContent('#rd-status'))&&!(await p.isVisible('#rd-out')),'틀린 열쇠로는 아무것도 안 나온다');
  await p.fill('#rd-key',KEY);await p.click('#rd-go');await p.waitForSelector('#rd-out:not([hidden])',{timeout:8000});
  const first=await p.evaluate(()=>{const f=document.querySelector('#rd-list .fb');return f?{text:f.querySelector('p').textContent,meta:f.querySelector('.meta').textContent,html:f.querySelector('p').innerHTML}:null});
  console.log('     맨 위:',JSON.stringify(first).slice(0,220));
  ok(first&&first.text.startsWith(stamp)&&/구매대행/.test(first.meta)&&/1만 원/.test(first.meta)&&!/안 맞음/.test(first.meta),'방금 보낸 의견이 맨 위에, 고른 답과 함께 나온다');
  ok(first&&/&lt;b&gt;/.test(first.html)&&!(await p.evaluate(()=>!!document.querySelector('#rd-list b'))),'남이 적은 글은 글자로만 보인다(태그로 바뀌지 않는다)');
  ok(/모두 \d+건/.test(await p.textContent('#rd-total')),'모두 몇 건인지 나온다');ok(await over(p)<=0,'넘치지 않음');
  ok(await p.evaluate(()=>{try{return Object.keys(localStorage).length===0&&Object.keys(sessionStorage).length===0}catch(e){return true}})&&!p.url().includes(KEY),'열쇠는 화면에도 주소에도 남기지 않는다');
  await p.context().close()}
 console.log('오류',errs.length,errs.slice(0,5));if(errs.length)bad++;
 console.log(bad?'실패 '+bad:'모두 통과');await b.close();process.exit(bad?1:0)})();
