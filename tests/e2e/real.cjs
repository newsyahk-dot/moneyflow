const {chromium}=require('playwright');const path=require('path');
const U='http://127.0.0.1:8790',TOOL=path.join(__dirname,'..','files');
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:800}})).newPage();
await p.route(/fonts\./,r=>r.abort());const errs=[];p.on('pageerror',e=>errs.push(String(e)));
const go=async v=>{await p.evaluate(v=>{location.hash=v},v);await p.waitForTimeout(300)};
const msgs=async()=>p.$$eval('#ai-msgs .msg',ms=>ms.map(m=>(m.classList.contains('user')?'Q: ':m.classList.contains('err')?'⚠ ':'A: ')+m.innerText.replace(/\n+/g,' / ')));
const waitAns=async n=>{await p.waitForFunction(n=>{const a=[...document.querySelectorAll('#ai-msgs .msg.ai:not(.err)')];return a.length>=n&&!a[a.length-1].classList.contains('wait')&&!document.getElementById('ai-send').disabled},n,{timeout:90000});await p.waitForTimeout(300)};
await p.goto(U+'/');await p.waitForTimeout(800);await go('ask');await p.waitForSelector('#ai-chips button',{timeout:5000});
await p.click('#ai-chips button:has-text("빠듯한")');await waitAns(1);
await p.click('#ai-chips button:has-text("20%")');await waitAns(2);
await p.fill('#ai-q','그럼 정산을 주정산으로 바꾸면 그때는 어떻게 돼요?');await p.click('#ai-send');await waitAns(3);
await p.fill('#ai-q','돈이 모자라면 선정산 업체 어디가 좋은지 추천해 주세요.');await p.click('#ai-send');await waitAns(4);
console.log('── 물어보기');(await msgs()).forEach(m=>console.log(m));
await go('look');await p.click('#btn-look');await p.waitForFunction(()=>{const s=document.getElementById('st-look').textContent;return document.querySelectorAll('#look-list li').length>0||/찾지 못했|멈췄|문제|못/.test(s)},{timeout:90000});
console.log('── 살펴보기');console.log((await p.evaluate(()=>[...document.querySelectorAll('#look-list li')].map(l=>'· '+l.innerText.replace(/\n+/g,' / ')).join('\n')))||'(메모 없음)');
console.log('물어볼 것:',await p.evaluate(()=>[...document.querySelectorAll('#look-qs li')].map(l=>l.innerText).join(' | ')),'| 상태:',await p.textContent('#st-look'));
// 내 파일: 재고와 광고비 파일을 서로 바꿔 올린다
await go('input');await p.setInputFiles('#f-sales',TOOL+'/r-sales.xlsx');await p.waitForTimeout(700);
await go('stock');await p.setInputFiles('#f-stock',TOOL+'/r-ad.xlsx');await p.waitForTimeout(500);
await go('adfile');await p.setInputFiles('#f-ad',TOOL+'/r-stock.xlsx');await p.waitForTimeout(500);
await go('check');await p.evaluate(()=>{const d=document.getElementById('mapbox');if(d)d.open=true});
if(await p.evaluate(()=>!document.getElementById('aimap-row').hidden)){await p.click('#btn-aimap');await p.waitForFunction(()=>!document.getElementById('ai-read').hidden||/못|멈췄|문제/.test(document.getElementById('st-ai').textContent),{timeout:90000});
  console.log('── 파일 읽기 맡기기');console.log(await p.evaluate(()=>document.getElementById('ai-read').innerText.replace(/\n+/g,' / ')||document.getElementById('st-ai').textContent));
  if(await p.$('#ai-read .btn.primary')){await p.click('#ai-read .btn.primary');await p.waitForTimeout(400);console.log('적용 뒤:',await p.textContent('#st-ai'),'|',await p.evaluate(()=>['st-sales','st-stock','st-ad'].map(i=>document.getElementById(i).textContent).join(' | ')))}}
else console.log('읽기 맡기기 버튼 없음');
const u=await (await fetch(U+'/__usage')).json();console.log('── 사용량',JSON.stringify(u.days),'| 응답',u.log.map(l=>l.status+(l.error?':'+l.error:'')+(l.stop?'/'+l.stop:'')).join(' '));
console.log('page errors',errs.length,errs.slice(0,2));await b.close()})();
