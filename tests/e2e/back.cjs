// 다시 왔을 때: 기억한 자료로 바로 결과 → 잔액만 고치기 → 지난 예측과 비교. 달력 화면과 달력 파일(서버 없이 돈다. 시계를 돌려 가며 본다)
const {chromium}=require('playwright');const fs=require('fs');
const TMP=require('os').tmpdir()+'/mf-back.html',SHOTS=require('path').join(__dirname,'..','..','.shots');fs.mkdirSync(SHOTS,{recursive:true});
const FILES=__dirname+'/../files';
(async()=>{const b=await chromium.launch();
let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>').replace('loadExample();route(true);',()=>'window.__ev=s=>eval(s);loadExample();route(true);');
fs.writeFileSync(TMP,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light dark}body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'+src+'</body></html>');
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  FAIL ')+m);if(!c)bad++};
const ctx=await b.newContext({viewport:{width:390,height:800},deviceScaleFactor:2,acceptDownloads:true});const errs=[];
const open=async(time)=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/.test(m.text()))errs.push(m.text())});await p.clock.install({time:new Date(time)});
 await p.addInitScript(()=>{const sample=async()=>({text:"",truncated:false});sample.json=async()=>({});sample.limits=async()=>({tools:true});window.claude={use:n=>Promise.resolve(n==="sample"?sample:null)}});
 await p.goto('file://'+TMP,{waitUntil:'load'});await p.clock.runFor(800);return p};
const E=(p,c)=>p.evaluate(c=>window.__ev(c),c);const go=async(p,h)=>{await p.evaluate(h=>{location.hash=h},h);await p.clock.runFor(400)};
const over=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
const shot=(p,n)=>p.screenshot({path:SHOTS+'/back-'+n+'.png',fullPage:true});

console.log('== 1일째 (12월 10일): 파일을 넣고 적는다');
let p=await open('2026-12-10T09:00:00+09:00');
ok(await E(p,'D.example')===true,'처음에는 예시 가게');
await go(p,'pick');ok(!(await p.evaluate(()=>[...document.querySelectorAll('#pick-rows a')].some(a=>/지난 예측/.test(a.textContent)))),'예시 가게에서는 지난 예측 줄이 없다');
ok(await p.evaluate(()=>[...document.querySelectorAll('#pick-rows a')].some(a=>/들어오고 나가는/.test(a.textContent))),'고르는 화면에 달력 줄이 있다');
await go(p,'cal');await shot(p,'cal-ex');ok(await over(p)<=0,'달력 화면이 넘치지 않는다');
{const c=await p.evaluate(()=>({months:document.querySelectorAll('#cal-out details').length,open:document.querySelectorAll('#cal-out details[open]').length,rows:document.querySelectorAll('#cal-out .ev').length,low:document.querySelectorAll('#cal-out .ev.k-low').length,first:document.querySelector('#cal-out').innerText.replace(/\n+/g,' | ').slice(0,260)}));
 console.log('     달력:',JSON.stringify(c));ok(c.months>=6&&c.months<=7&&c.open===3,'달마다 묶고 앞의 두 달과 가장 적은 날이 든 달을 펼친다');ok(c.rows>10&&(c.low===1||c.low===2),'일정 줄이 있고 가장 적은 날(모자라면 모자라기 시작하는 날도)이 나온다');
 const chk=await E(p,'(()=>{const ev=calEvents(),r=R.now;const si=ev.filter(e=>e.k==="in").reduce((a,e)=>a+e.amt,0),ri=r.inn.reduce((a,v)=>a+(v>=5000?v:0),0);const so=-ev.filter(e=>e.k==="out").reduce((a,e)=>a+e.amt,0);let ro=r.stockOut.reduce((a,v)=>a+v,0)+r.taxes.reduce((a,x)=>a+x[1],0)+r.svcPaid;for(let t=0;t<H;t++)if(dayOf(t).getDate()===25)ro+=R.fixed;return [Math.round(si),Math.round(ri),Math.round(so),Math.round(ro),Math.round(R.start+si-so),Math.round(r.end)]})()');
 console.log('     합계 대조 [들어옴 달력,계산 / 나감 달력,계산 / 시작+들어옴−나감, 6개월 뒤 통장]:',JSON.stringify(chk));
 ok(chk[0]===chk[1],'달력의 들어오는 돈 합 = 계산의 정산 합');ok(chk[2]===chk[3],'달력의 나가는 돈 합 = 계산의 지출 합');ok(Math.abs(chk[4]-chk[5])<=2,'시작 통장 + 들어온 돈 − 나간 돈 = 6개월 뒤 통장')}
// 주정산: 주마다 한 번(70%)과 달마다 한 번(30%) 들어온다. 판 날에서 3주 넘게 지나서 들어온다
await E(p,'EXS.settle="cp_week";recalc(true)');await go(p,'cal');{const n=await p.evaluate(()=>[...document.querySelectorAll('#cal-out .ev.k-in')].length);
 const d=JSON.parse(await E(p,'JSON.stringify([payDay(0,"weekly"),payDay(0,"final"),payDay(0,"monthly"),dayOf(payDay(0,"weekly")).getDay(),dayOf(payDay(0,"final")).getDate()])'));
 console.log('     주정산 정산 줄',n,'| 오늘 판 것: 70%는',d[0],'일 뒤, 30%는',d[1],'일 뒤 (월정산이면',d[2],'일 뒤)');
 ok(n>=26&&n<=40,'주정산은 주마다 들어와서 6개월에 서른 줄쯤이다');ok(d[0]>=24&&d[0]<=36,'주정산 70%는 판 날에서 4~5주 뒤(구매확정 9일 + 주 마감 + 15영업일)');ok(d[1]>d[0]&&d[1]>=45&&d[4]<=3,'주정산 30%는 다다음 달 초');ok(d[3]>=1&&d[3]<=5,'들어오는 날은 평일이다')}
// 빠른정산은 날마다 들어오므로 한 주씩 묶는다
await E(p,'EXS.settle="cp_fast";recalc(true)');await go(p,'cal');{const n=await p.evaluate(()=>[...document.querySelectorAll('#cal-out .ev.k-in')].length);const lab=await p.evaluate(()=>document.querySelector('#cal-out .ev.k-in .l').textContent);console.log('     빠른정산 정산 줄',n,lab);ok(n<=40&&/이 주 합계/.test(lab),'날마다 들어오는 정산은 한 주씩 묶는다')}
await E(p,'EXS.settle="cp_month";recalc(true)');
// 달력 파일
await go(p,'cal');{const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#btn-ics')]);const path=await dl.path();const raw=fs.readFileSync(path);const txt=raw.toString('utf8');
 const lines=txt.split('\r\n');const maxb=Math.max(...lines.map(l=>Buffer.byteLength(l)));const evs=(txt.match(/BEGIN:VEVENT/g)||[]).length;
 const unf=txt.replace(/\r\n /g,'');const sums=[...unf.matchAll(/SUMMARY:(.*)\r\n/g)].map(m=>m[1]);const starts=[...unf.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map(m=>m[1]);
 console.log('     파일 이름',dl.suggestedFilename(),'| 일정',evs,'개 | 가장 긴 줄',maxb,'바이트');sums.forEach((x,i)=>console.log('       ',starts[i],x));
 ok(dl.suggestedFilename().endsWith('.ics'),'ics 파일로 내려받는다');ok(txt.startsWith('BEGIN:VCALENDAR\r\n')&&txt.endsWith('END:VCALENDAR\r\n'),'달력 파일 틀이 맞다');ok(!/[^\r]\n/.test(txt),'줄 끝이 모두 CRLF');ok(maxb<=75,'한 줄이 75바이트를 넘지 않는다');
 ok(evs===sums.length&&evs===starts.length&&evs>=4,'일정마다 제목과 날짜가 있다');ok(sums.some(x=>/통장이 가장 적은 날|통장이 모자라기 시작하는 날/.test(x))&&sums.some(x=>/부가세/.test(x))&&sums.some(x=>/발주할 날/.test(x))&&sums.some(x=>/다시 확인/.test(x)),'네 가지 일정이 들어 있다');
 ok(starts.every(d=>d>='20261210'&&d<='20270615'),'날짜가 오늘부터 6개월 안이다');ok(starts.includes('20261224'),'2주 뒤 다시 확인하기가 12월 24일이다');ok(!/�/.test(txt),'글자가 깨지지 않았다');
 ok((await p.textContent('#st-ics')).includes('내려받았어요'),'내려받았다고 알려 준다')}
// 내 파일
await go(p,'input');await p.setInputFiles('#f-sales',FILES+'/r-sales.xlsx');await p.clock.runFor(1200);
await go(p,'money');await p.fill('#in-cash','8000000');await p.fill('#in-fixed','1200000');await go(p,'costs');await p.fill('#cc-0','6000');await p.fill('#cc-1','2500');await p.fill('#cc-2','7000');await p.clock.runFor(400);
const st1=await p.evaluate(()=>({data:localStorage.getItem('moneyflow.data.v1'),track:localStorage.getItem('moneyflow.track.v1'),s:localStorage.getItem('moneyflow.v1')}));
ok(!!st1.data&&!!st1.track,'파일 합계와 예측 기록을 브라우저에 남긴다');
ok(!/김민수|이서연|박지훈|010-|서울|수취인|배송지/.test(st1.data+st1.track),'남긴 것에 구매자 이름·전화·주소가 없다');
console.log('     남긴 크기: 합계',st1.data.length,'자 · 예측',st1.track.length,'자 | 합계에 든 것:',Object.keys(JSON.parse(st1.data)).join(','),'| 상품',JSON.parse(st1.data).agg.list.length,'개');
const tr1=JSON.parse(st1.track);ok(tr1.length===1&&tr1[0].d==='2026-12-10'&&tr1[0].s===8000000&&tr1[0].c.length===182,'오늘 기록 하나(182일치)');
const pred7=tr1[0].c[6]*1000,min1=await E(p,'Math.round(R.now.min)');
await go(p,'summary');ok(!(await p.$('.backcard'))&&!(await p.$('.backline')),'오늘 적은 날에는 결론 위에 아무것도 없다');
await go(p,'track');await shot(p,'track-first');ok((await p.textContent('#track-out')).includes('기억해 뒀어요'),'첫날에는 기억해 뒀다고 알려 준다');
await p.close();

console.log('== 8일째 (12월 17일): 다시 온다');
p=await open('2026-12-17T10:00:00+09:00');
ok(await E(p,'D.example')===false&&await E(p,'D.kept')===true,'예시가 아니라 내 가게로 바로 열린다');
ok(await p.evaluate(()=>document.body.dataset.screen)==='summary','결론 화면에서 시작한다');
{const t=await p.textContent('.backcard').catch(()=>'');console.log('     카드:',t.replace(/\s+/g,' '));ok(/7일 전에 적은 잔액/.test(t),'7일 전 잔액이라고 알려 준다');ok(await p.inputValue('#back-cash')==='8,000,000','지난번 잔액이 미리 들어 있다')}
await shot(p,'back-card');ok(await over(p)<=0,'카드가 넘치지 않는다');
await go(p,'input');{const t=await p.textContent('#st-sales');console.log('     파일 화면:',t);ok(/12월 10일에 넣은 파일/.test(t),'파일 화면에 지난번 파일로 계산한다고 나온다');ok(await p.evaluate(()=>document.getElementById('check-wrap').hidden),'파일이 없으니 칸 고르기·AI 읽기는 숨긴다')}
await go(p,'costs');ok(await p.inputValue('#cc-0')==='6,000','물건값도 그대로 남아 있다');
await go(p,'track');ok((await p.textContent('#track-out')).includes('오늘 통장 잔액을 먼저'),'잔액을 고치기 전에는 먼저 적으라고 한다');
await go(p,'summary');const real=pred7-400000;await p.fill('#back-cash',String(real));await p.click('#back-go');await p.clock.runFor(500);
{const t=await p.textContent('.backline').catch(()=>'');console.log('     한 줄:',t);ok(/12월 10일 예측과 40만 원 차이/.test(t),'결론 위에 지난 예측과의 차이가 한 줄로 나온다');ok(!(await p.$('.backcard')),'카드는 사라진다')}
ok(await E(p,'Math.round(R.start)')===real,'새 잔액으로 다시 계산했다');
await shot(p,'back-line');await p.click('.backline a');await p.waitForFunction(()=>document.body.dataset.screen==='track',null,{timeout:3000}).catch(()=>{});await p.clock.runFor(400);ok(await p.evaluate(()=>document.body.dataset.screen)==='track','한 줄을 누르면 비교 화면으로 간다 ('+await p.evaluate(()=>location.hash+' '+document.body.dataset.screen)+')');
{const t=(await p.evaluate(()=>document.getElementById('track-out').innerText)).replace(/\n+/g,' | ');console.log('     비교:',t.slice(0,330));
 ok(t.includes(Math.round(pred7/1e4).toLocaleString('ko-KR')+'만 원'),'예상한 금액이 12월 10일 기록의 7일째 값이다');ok(t.includes(Math.round(real/1e4).toLocaleString('ko-KR')+'만 원'),'오늘 적은 금액이 나온다');ok(/40만 원 적어요/.test(t),'차이를 말해 준다')}
await shot(p,'track');ok(await over(p)<=0,'비교 화면이 넘치지 않는다');
ok(JSON.parse(await p.evaluate(()=>localStorage.getItem('moneyflow.track.v1'))).length===2,'기록이 두 개가 됐다');
await p.close();

console.log('== 30일째 (1월 8일): 크게 다를 때, 지난 기록');
p=await open('2027-01-08T10:00:00+09:00');
{const t=await p.textContent('.backcard');ok(/22일 전에 적은 잔액/.test(t)&&/12월 10일에 넣은/.test(t),'오래된 파일이면 새 파일을 권한다')}
await p.fill('#back-cash','1000000');await p.keyboard.press('Enter');await p.clock.runFor(500);await go(p,'track');
{const t=(await p.evaluate(()=>document.getElementById('track-out').innerText)).replace(/\n+/g,' | ');console.log('     비교:',t.slice(0,400));ok(/달라요/.test(t)&&/지난 기록/.test(t)&&/12월 10일 → 12월 17일/.test(t),'크게 다르면 다르다고 하고 지난 기록도 보여 준다')}
await shot(p,'track-far');ok(await over(p)<=0,'넘치지 않는다');
// 예시로 갔다가 돌아오기
await go(p,'menu');await p.click('#btn-example');await p.clock.runFor(400);ok(await E(p,'D.example')===true,'예시 가게로 간다');
await go(p,'menu');ok(await p.evaluate(()=>!document.getElementById('btn-mine').hidden),'예시에서는 내 가게로 돌아가기 단추가 보인다');await shot(p,'menu-mine');
await p.click('#btn-mine');await p.clock.runFor(500);ok(await E(p,'D.example')===false&&await E(p,'Math.round(R.start)')===1000000,'내 가게로 돌아온다');
// 지우기
await go(p,'menu');await p.click('#btn-reset');await p.click('#btn-reset');await p.clock.runFor(500);
ok(await p.evaluate(()=>!localStorage.getItem('moneyflow.data.v1')&&!localStorage.getItem('moneyflow.track.v1')&&!localStorage.getItem('moneyflow.v1')),'모두 지우기를 누르면 남긴 것이 다 지워진다');ok(await E(p,'D.example')===true,'지운 뒤에는 예시 가게');
await p.close();p=await open('2027-01-09T10:00:00+09:00');ok(await E(p,'D.example')===true,'지운 다음 날에는 예시로 열린다');await p.close();
console.log('오류',errs.length,errs.slice(0,3));bad+=errs.length;
console.log(bad?'문제 '+bad+'건':'모두 통과');await b.close();process.exit(bad?1:0)})();
