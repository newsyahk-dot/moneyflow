// 지금 얼마까지 써도 되나요: 정산이 2주 늦어져도 버티는 금액인지, 주문 수량·재고가 비면 금액을 말하지 않는지, 줄들의 합이 맞는지(서버 없이 돈다)
const {chromium}=require('playwright');const fs=require('fs');
const TMPF=require('os').tmpdir()+'/mf-spend.html',SHOTS=require('path').join(__dirname,'..','..','.shots');fs.mkdirSync(SHOTS,{recursive:true});
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  !!  ')+m);if(!c)bad++};
const CHK=`(()=>{const s=spendInfo(),r=s.late?R.late:R.now,lhs=R.start+s.inn-s.buy-s.fx-s.tax-s.svc;
  const mn=(x,o)=>Math.round(run(R.ps,R.settle,R.start-x,R.fixed,o).min),L=stressOpt({delay:14});
  return {diff:Math.round(lhs-r.cash[s.mi]),sp:Math.round(s.sp),plain:Math.round(s.plain),late:s.late,guess:s.guess,today:s.today,buf:Math.round(R.buf),start:Math.round(R.start),
    nowMin:Math.round(R.now.min),lateMin:Math.round(R.late.min),a0:mn(s.sp),aL:mn(s.sp,L),b0:mn(s.sp+10000),bL:mn(s.sp+10000,L)}})()`;
(async()=>{const b=await chromium.launch();const errs=[];
 {let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>').replace('loadExample();route(true);',()=>'window.__ev=s=>eval(s);loadExample();route(true);');
  fs.writeFileSync(TMPF,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light dark}body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'+src+'</body></html>')}
 const open=async w=>{const ctx=await b.newContext({viewport:{width:w||390,height:800},deviceScaleFactor:2});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/.test(m.text()))errs.push(m.text())});
   await p.addInitScript(()=>{const sample=async()=>({text:"",truncated:false});sample.json=async()=>({});sample.limits=async()=>({tools:true});window.claude={use:n=>Promise.resolve(n==="sample"?sample:null)}});
   await p.goto('file://'+TMPF,{waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(600);return p};
 const p=await open(390);const E=c=>p.evaluate(c=>window.__ev(c),c);const go=async h=>{await p.evaluate(h=>{location.hash=h},h);await p.waitForTimeout(350)};
 const over=()=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 const text=()=>p.evaluate(()=>document.getElementById('sp-out').innerText.replace(/\n+/g,' | '));
 const sumText=()=>p.evaluate(()=>[...document.querySelectorAll('#sum [data-part="summary"]')].map(e=>e.innerText).join(' ').replace(/\n+/g,' | '));
 const shot=n=>p.screenshot({path:SHOTS+'/spend-'+n+'.png',fullPage:true});
 /* 금액이 맞는지: 줄들의 합, 정의, 그만큼 꺼낸 뒤에도 두 경우 모두 버티는지, 1만 원 더 꺼내면 깨지는지 */
 const check=async tag=>{const c=await E(CHK);console.log('     '+tag,JSON.stringify(c));
   ok(c.diff===0,tag+': 지금 통장에서 가장 적은 날 통장까지 줄들의 합이 1원도 안 틀린다 (차이 '+c.diff+')');
   ok(c.sp===Math.max(Math.min(c.nowMin,c.lateMin,c.start)-c.buf,0),tag+': 써도 되는 돈 = (예상대로·정산 2주 지연·지금 통장 중 가장 적은 것) − 남겨 둘 돈');
   ok(c.sp<=c.plain,tag+': 예상대로일 때의 금액보다 크지 않다 ('+c.sp+' ≤ '+c.plain+')');
   if(c.sp>0){ok(c.a0>=c.buf-1&&c.aL>=c.buf-1,tag+': 그만큼 꺼내도 예상대로일 때와 정산이 2주 늦을 때 모두 남겨 둘 돈이 남는다 ('+c.a0+', '+c.aL+' / '+c.buf+')');
     ok(c.today||c.b0<c.buf||c.bL<c.buf,tag+': 1만 원 더 꺼내면 둘 중 하나는 깨진다')}return c};

 await E('EXS.cash="13000000";recalc(true)'); // 이 검사는 통장 1,300만 원인 가게를 전제로 쓴 것이라 예시 가게의 통장을 직접 정한다
 console.log('== 1. 예시 가게(사입, 주문 수량·재고가 다 적혀 있음)');
 {const c=await check('사입');await go('spend');const t=await text();console.log('     화면:',t.slice(0,300));
  ok(!c.guess,'예시 가게는 금액을 말한다');
  ok(c.sp>0?/써도 돼요/.test(t):/여유가 없어요/.test(t)&&(!c.late||/정산이 2주 늦어지면/.test(t)),'결론이 금액과 맞는다');
  ok(!c.late||/쿠팡 정산이 2주 늦어지는 경우로 계산했어요/.test(t)&&/\(2주 늦게\)/.test(t),'정산 지연 쪽이 더 적으면 그 경우로 계산했다고 적는다');
  ok(!(c.late&&c.plain>c.sp)||/정산이 예상한 날에 들어오면/.test(t),'예상대로일 때의 금액도 작게 알려 준다');
  ok(await over()<=0,'넘치지 않음');await shot('stock');
  await go('summary');const st=await sumText();console.log('     결론:',st.slice(0,200));ok(/지금 써도 되는 돈/.test(st)&&!/더 정확해져요/.test(st),'결론 화면에 한 줄이 있고, 적어 달라는 말은 없다');await shot('sum');
  await go('pick');ok(/^#spend/.test(await p.evaluate(()=>[...document.querySelectorAll('#pick-rows a')].map(a=>a.getAttribute('href')).join(' '))),'‘더 궁금한 것’의 첫 줄이다')}
 console.log('== 2. 통장이 넉넉한 사입 가게');
 await E('EXS.cash="30000000";recalc(true)');{const c=await check('넉넉한 사입');await go('spend');const t=await text();console.log('     화면:',t.slice(0,330));ok(c.sp>0&&/써도 돼요/.test(t)&&/물건값\(재고 주문\)/.test(t)&&/남겨 둘 돈/.test(t),'금액과 줄들이 나온다');ok(await over()<=0,'넘치지 않음');await shot('stock-rich');
   const s=await p.evaluate(()=>({next:document.getElementById('nav-next-t').textContent,back:document.getElementById('nav-back').getAttribute('href')}));ok(s.back==='#pick'&&!/다음/.test(s.next),'뒤로는 ‘더 궁금한 것’으로')}
 console.log('== 3. 사입인데 주문 수량을 비워 둔 가게');
 await E('Object.keys(EXS.prod).forEach(k=>{EXS.prod[k]={cost:EXS.prod[k].cost}});recalc(true)');
 {const c=await E(CHK);console.log('     ',JSON.stringify({guess:c.guess,sp:c.sp}));ok(c.guess===true,'어림으로 채운 계산이라고 표시된다');
  await go('spend');const t=await text();console.log('     화면:',t);ok(/주문 수량과 재고를 적으면/.test(t)&&!/써도 돼요/.test(t)&&!/만 원까지/.test(t),'금액을 말하지 않고 적어 달라고 한다');ok(await over()<=0,'넘치지 않음');await shot('guess');
  await go('summary');const st=await sumText();ok(!/지금 써도 되는 돈/.test(st)&&/주문 수량과 재고를 적으면 더 정확해져요/.test(st)&&/주문 수량을 어림한 계산/.test(st),'결론 화면에도 금액 대신 적어 달라는 줄과 어림이라는 표시가 나온다');await shot('sum-guess');
  ok(/알 수 없음/.test(await E('aiOverview().지금_써도_되는_돈')),'AI에게도 알 수 없다고 준다');
  await go('spend');await p.click('#sp-out .morelink');await p.waitForTimeout(400);ok(await p.evaluate(()=>document.body.dataset.screen)==='costs','누르면 주문 수량을 적는 물건값 화면으로 간다');
  ok(await p.isVisible('#cq-0')&&!(await p.isVisible('#cs-0')),'물건값 화면에 주문 수량 칸이 있고, 재고 파일이 있으면 재고는 묻지 않는다');
  await p.fill('#cq-0','3000');await p.waitForTimeout(300);ok(await E('R.guess')===true,'한 상품만 적으면 아직 어림이다');
  await E('Object.keys(EXS.prod).forEach(k=>{EXS.prod[k].qty="1500"});recalc(true)');ok(await E('R.guess')===false,'다 적으면 어림 표시가 풀린다');
  await go('spend');ok(/써도 돼요|여유가 없어요/.test(await text()),'다 적으면 금액을 말한다')}
 console.log('== 4. 구매대행');
 await E('loadExample();EXS.cash="13000000";S.biz="agent";recalc(true)');{const c=await check('구매대행(바로)');ok(!c.guess,'구매대행은 주문 수량을 묻지 않으니 금액을 말한다');await go('spend');const t=await text();console.log('     화면:',t.slice(0,300));ok(!/재고/.test(t),'재고 이야기가 없다');ok(await over()<=0,'넘치지 않음');await shot('agent')}
 await E('EXS.payMode="card";EXS.cardDay=String(dayOf(0).getDate()%28+1);recalc(true)');{const c=await check('구매대행(카드, 결제일이 며칠 뒤)');await go('spend');const t=await text();console.log('     화면:',t.slice(0,300));ok(c.today?/지금 통장을 기준으로/.test(t):/카드값\(카드로 산 물건값\)/.test(t),c.today?'카드: 지금이 가장 적으면 지금 통장을 기준으로 한다':'카드: 카드값 줄이 나온다');ok(await over()<=0,'넘치지 않음');await shot('card')}
 console.log('== 5. 여유가 없을 때와 모자랄 때');
 await E('loadExample();EXS.cash="13000000";S.biz="stock";EXS.bufMode="custom";EXS.bufVal="9000000";recalc(true)');{const c=await check('남겨 둘 돈이 큼');await go('spend');const t=await text();ok(c.sp===0&&/여유가 없어요/.test(t),'남겨 둘 돈보다 적으면 여유가 없다고 한다');await shot('none')}
 await E('EXS.bufMode="fixed";EXS.cash="3000000";recalc(true)');{const c=await check('모자람');await go('spend');const t=await text();console.log('     화면:',t.slice(0,150));ok(c.sp===0&&c.nowMin<0&&/꺼내 쓸 돈이/.test(t)&&/모자라요/.test(t),'통장이 모자라는 가게에는 꺼낼 돈이 없다고 한다');ok(await over()<=0,'넘치지 않음');await shot('neg');
   await go('summary');ok(!/지금 써도 되는 돈/.test(await sumText()),'그때는 결론 화면에 그 줄이 없다')}
 console.log('== 6. 통장이 계속 늘기만 하는 가게');
 await E('EXS.cash="30000000";EXS.fixed="0";EXS.bufMode="none";S.biz="agent";EXS.agentRate="30";EXS.settle="cp_fast";recalc(true)');{const c=await check('늘기만');ok(c.sp<=c.start,'지금 통장보다 많이 꺼낼 수는 없다 ('+c.sp+' ≤ '+c.start+')')}
 ok(/정산이 2주 늦어져도/.test(await E('aiOverview().지금_써도_되는_돈')),'AI에게 주는 자료에 기준이 적혀 있다');
 await E('S.biz="stock"');await p.evaluate(()=>localStorage.clear());await p.context().close();
 console.log('== 7. 좁은 화면(320)');
 {const q=await open(320);for(const h of ['spend','summary']){await q.evaluate(h=>{location.hash=h},h);await q.waitForTimeout(400);ok(await q.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=0,'320px '+h+' 넘치지 않음')}await q.screenshot({path:SHOTS+'/spend-320.png',fullPage:true});await q.context().close()}
 console.log('오류',errs.length,errs.slice(0,5));if(errs.length)bad++;
 console.log(bad?'실패 '+bad:'모두 통과');await b.close();process.exit(bad?1:0)})();
