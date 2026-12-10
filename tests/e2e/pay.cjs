// 정산 현황 파일: 지급 예정 금액을 그대로 계산에 넣는지(서버 없이 돈다. 시험 파일은 지어낸 것이고 tests/e2e/mkpay.cjs 가 만든다)
const {chromium}=require('playwright');const fs=require('fs');
const TMP=require('os').tmpdir()+'/mf-pay.html',SHOTS=require('path').join(__dirname,'..','..','.shots');fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const b=await chromium.launch();
let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>').replace('loadExample();route(true);',()=>'window.__ev=s=>eval(s);loadExample();route(true);');
fs.writeFileSync(TMP,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light dark}body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'+src+'</body></html>');
const FILES=__dirname+'/../files';
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  FAIL ')+m);if(!c)bad++};
const ctx=await b.newContext({viewport:{width:390,height:800},deviceScaleFactor:2});const errs=[];
const open=async(time)=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/.test(m.text()))errs.push(m.text())});await p.clock.install({time:new Date(time)});
 await p.addInitScript(()=>{const sample=async()=>({text:"",truncated:false});sample.json=async()=>({});sample.limits=async()=>({tools:true});window.claude={use:n=>Promise.resolve(n==="sample"?sample:null)}});
 await p.goto('file://'+TMP,{waitUntil:'load'});await p.clock.runFor(800);return p};
const E=(p,c)=>p.evaluate(c=>window.__ev(c),c);const go=async(p,h)=>{await p.evaluate(h=>{location.hash=h},h);await p.clock.runFor(400)};
const over=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
const shot=(p,n)=>p.screenshot({path:SHOTS+'/pay-'+n+'.png',fullPage:true});
const put=async(p,f)=>{await go(p,'input');await p.setInputFiles('#f-pay',FILES+'/'+f);await p.clock.runFor(1200)};

let p=await open('2026-12-10T09:00:00+09:00');
await go(p,'input');await p.setInputFiles('#f-sales',FILES+'/r-sales.xlsx');await p.clock.runFor(1200);
await go(p,'money');await p.fill('#in-cash','8000000');await p.fill('#in-fixed','1200000');await go(p,'costs');await p.fill('#cc-0','6000');await p.fill('#cc-1','2500');await p.fill('#cc-2','7000');await p.clock.runFor(400);
const before=JSON.parse(await E(p,'JSON.stringify({min:Math.round(R.now.min),mi:R.now.mi,end:Math.round(R.now.end),inn:Math.round(R.now.inn.reduce((a,v)=>a+v,0)),pay:R.pay})'));
console.log('     정산 파일 넣기 전:',JSON.stringify(before));ok(before.pay===null,'정산 파일이 없으면 어림으로만 계산한다');
console.log('== 정산 현황 파일을 넣는다');
await put(p,'r-pay.xlsx');
{const st=await p.textContent('#st-pay');console.log('     상태:',st);ok(/앞으로 들어올 정산 2건/.test(st)&&/920만 원/.test(st)&&/1월 20일까지/.test(st),'앞으로 들어올 2건, 920만 원으로 읽는다(지급완료와 합계 줄은 뺀다)');ok(await p.evaluate(()=>document.getElementById('st-pay').className)==='ok','상태가 정상이다')}
ok(await p.evaluate(()=>document.getElementById('morefiles').open),'파일 칸이 펼쳐져 있다');await shot(p,'input');ok(await over(p)<=0,'넘치지 않는다');
const a=JSON.parse(await E(p,'JSON.stringify({map:D.pay.map,pay:R.pay,list:PAY.list,cover:PAY.cover,at11:Math.round(R.now.payIn[11]),at41:Math.round(R.now.payIn[41]),min:Math.round(R.now.min),mi:R.now.mi,end:Math.round(R.now.end),inn:Math.round(R.now.inn.reduce((a,v)=>a+v,0)),skip:Math.round(R.now.paySkip)})'));
console.log('     넣은 뒤:',JSON.stringify(a));
ok(a.map.amt===6&&a.map.date===3&&a.map.status===7,'지급 예정일·최종지급액·지급상태 칸을 찾는다');
ok(a.at11===5000000&&a.at41===4200000,'12월 21일에 500만 원, 1월 20일에 420만 원이 들어온다');
ok(a.pay.n===2&&a.pay.total===9200000&&a.cover===44,'파일이 덮는 날은 1월 23일까지');
ok(a.skip>0&&Math.abs((a.inn-before.inn)-(9200000-a.skip))<=2,'어림한 지난 판매분 정산('+Math.round(a.skip/1e4)+'만 원)을 빼고 파일 금액(920만 원)을 넣었다');
ok(Math.abs((a.end-before.end)-(a.inn-before.inn))<=2,'6개월 뒤 통장이 바뀐 만큼만 달라졌다');
{const chk=await E(p,'(()=>{const ev=calEvents(),r=R.now;const si=ev.filter(e=>e.k==="in").reduce((a,e)=>a+e.amt,0);const so=-ev.filter(e=>e.k==="out").reduce((a,e)=>a+e.amt,0);return [Math.round(R.start+si-so),Math.round(r.end),ev.filter(e=>/정산 파일 금액/.test(e.label)).map(e=>[e.t,e.amt]),ev.filter(e=>e.k==="in"&&!/정산 파일/.test(e.label)).slice(0,2).map(e=>e.label+"@"+e.t)]})()');
 console.log('     달력 대조:',JSON.stringify(chk));ok(Math.abs(chk[0]-chk[1])<=50000,'달력의 들어오고 나가는 돈으로 6개월 뒤 통장이 맞는다');ok(chk[2].length===2&&chk[2][0][0]===11&&chk[2][0][1]===5000000,'달력에 파일 금액 두 줄이 그 날짜에 나온다');ok(/어림/.test(chk[3][0]||''),'나머지 정산은 어림이라고 적는다')}
await go(p,'cal');await shot(p,'cal');ok(await p.evaluate(()=>[...document.querySelectorAll('#cal-out .ev .l')].filter(e=>/정산 파일 금액/.test(e.textContent)).length)>=1,'달력 화면에 파일 금액 줄이 보인다');ok(await over(p)<=0,'달력이 넘치지 않는다');
await go(p,'detail-notes');ok((await p.evaluate(()=>document.getElementById('det').innerText)).includes('정산 현황 파일에 있는 지급 예정 2건'),'계산 기준에 정산 파일을 어떻게 썼는지 적는다');
// 정산이 늦어지는 경우에는 파일 금액도 같이 늦어진다
{const d=JSON.parse(await E(p,'(()=>{const r=run(R.ps,R.settle,R.start,R.fixed,{delay:14});return JSON.stringify([Math.round(r.payIn[11]),Math.round(r.payIn[25]),Math.round(r.payIn[55])])})()'));ok(d[0]===0&&d[1]===5000000&&d[2]===4200000,'정산이 2주 늦어지는 경우에는 파일 금액도 2주 뒤로 간다')}
// 칸 고르기
await go(p,'input');ok(await p.evaluate(()=>!!document.getElementById('m-pay-amt')&&!!document.getElementById('m-pay-date')),'칸을 직접 고르는 곳에 정산 파일 칸이 나온다');
await p.evaluate(()=>{document.getElementById('mapbox').open=true});await p.selectOption('#m-pay-amt','4');await p.clock.runFor(500);ok(await E(p,'Math.round(PAY.total)')===12500000,'금액 칸을 판매액으로 바꾸면 그 값으로 다시 계산한다');await p.selectOption('#m-pay-amt','6');await p.clock.runFor(500);
// 남기는 것
{const k=JSON.parse(await p.evaluate(()=>localStorage.getItem('moneyflow.data.v1')));console.log('     브라우저에 남긴 정산:',JSON.stringify(k.pay));ok(k.pay&&k.pay.items.length===2&&k.pay.items[0][0]==='2026-12-21'&&k.pay.items[0][1]===5000000,'지급 예정일과 금액만 남긴다');ok(!JSON.stringify(k).includes('aoa'),'파일 줄은 남기지 않는다')}
console.log('== 이상한 파일');
await put(p,'r-pay-past.xlsx');{const st=await p.textContent('#st-pay');console.log('     지난 것만:',st);ok(/앞으로 들어올 정산을 찾지 못했어요/.test(st)&&await E(p,'PAY')===null,'지난 지급만 있으면 못 찾았다고 하고 계산은 어림으로 돌아간다');ok(await E(p,'Math.round(R.now.end)')===before.end,'결과가 넣기 전과 같다')}
await put(p,'r-pay-odd.xlsx');{const st=await p.textContent('#st-pay');console.log('     엉뚱한 파일:',st);ok(/칸을 찾지 못했어요/.test(st)&&await E(p,'Math.round(R.now.end)')===before.end,'칸을 못 찾으면 알려 주고 계산은 그대로')}
await put(p,'r-pay-huge.xlsx');{const st=await p.textContent('#st-pay');console.log('     너무 큰 금액:',st);ok(/많이 달라요/.test(st)&&await p.evaluate(()=>document.getElementById('st-pay').className)==='bad','어림과 크게 다르면 경고한다')}
await put(p,'r-pay.xlsx');await p.close();
console.log('== 15일 뒤 다시 온다 (12월 25일)');
p=await open('2026-12-25T10:00:00+09:00');
{const k=JSON.parse(await E(p,'JSON.stringify({kept:D.kept,list:PAY&&PAY.list,n:R.pay&&R.pay.n})'));console.log('    ',JSON.stringify(k));ok(k.kept&&k.n===1&&k.list[0][0]===26&&k.list[0][1]===4200000,'지난 지급(12월 21일)은 빠지고 1월 20일 것만 남는다')}
await go(p,'input');{const st=await p.textContent('#st-pay');console.log('     상태:',st);ok(/지난번에 넣은 정산 파일/.test(st)&&/1건/.test(st),'지난번 정산 파일로 계산한다고 알려 준다')}
await p.close();
p=await open('2027-02-01T10:00:00+09:00');ok(await E(p,'PAY')===null&&await E(p,'!!R&&!R.empty'),'지급일이 다 지나면 어림으로만 계산한다');await p.close();
console.log('오류',errs.length,errs.slice(0,3));bad+=errs.length;
console.log(bad?'문제 '+bad+'건':'모두 통과');await b.close();process.exit(bad?1:0)})();
