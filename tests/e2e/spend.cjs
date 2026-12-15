// 지금 얼마까지 써도 되나요: 숫자가 맞는지, 방식마다 줄이 맞게 나오는지, 화면이 넘치지 않는지(서버 없이 돈다)
const {chromium}=require('playwright');const fs=require('fs');
const TMP=require('os').tmpdir()+'/mf-spend.html',SHOTS=require('path').join(__dirname,'..','..','.shots');fs.mkdirSync(SHOTS,{recursive:true});
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  !!  ')+m);if(!c)bad++};
const CHK=`(()=>{const s=spendInfo(),n=R.now;const lhs=R.start+s.inn-s.buy-s.fx-s.tax-s.svc;
  const w=run(R.ps,R.settle,R.start-s.sp,R.fixed),w1=run(R.ps,R.settle,R.start-s.sp-10000,R.fixed);
  return {diff:Math.round(lhs-n.cash[s.mi]),sp:Math.round(s.sp),min:Math.round(n.min),buf:Math.round(R.buf),start:Math.round(R.start),today:s.today,after:Math.round(w.min),after1:Math.round(w1.min),mi:s.mi}})()`;
(async()=>{const b=await chromium.launch();const errs=[];
 const open=async w=>{const ctx=await b.newContext({viewport:{width:w||390,height:800},deviceScaleFactor:2});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/.test(m.text()))errs.push(m.text())});
   await p.addInitScript(()=>{const sample=async()=>({text:"",truncated:false});sample.json=async()=>({});sample.limits=async()=>({tools:true});window.claude={use:n=>Promise.resolve(n==="sample"?sample:null)}});
   await p.goto('file://'+TMP,{waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(600);return p};
 {let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>').replace('loadExample();route(true);',()=>'window.__ev=s=>eval(s);loadExample();route(true);');
  fs.writeFileSync(TMP,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light dark}body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'+src+'</body></html>')}
 const p=await open(390);const E=c=>p.evaluate(c=>window.__ev(c),c);const go=async h=>{await p.evaluate(h=>{location.hash=h},h);await p.waitForTimeout(350)};
 const over=()=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 const text=()=>p.evaluate(()=>document.getElementById('sp-out').innerText.replace(/\n+/g,' | '));
 const shot=n=>p.screenshot({path:SHOTS+'/spend-'+n+'.png',fullPage:true});
 const check=async tag=>{const c=await E(CHK);console.log('     '+tag,JSON.stringify(c));
   ok(c.diff===0,tag+': 지금 통장에서 가장 적은 날 통장까지 줄들의 합이 1원도 안 틀린다 (차이 '+c.diff+')');
   ok(c.sp===Math.max(Math.min(c.min,c.start)-c.buf,0),tag+': 써도 되는 돈 = 가장 적은 통장 − 남겨 둘 돈');
   if(c.sp>0){ok(Math.abs(c.after-c.buf)<=1||(c.today&&c.after>=c.buf-1),tag+': 그만큼 꺼내고 다시 계산하면 가장 적은 날에 남겨 둘 돈이 남는다 ('+c.after+' / '+c.buf+')');ok(c.after1<c.buf||c.today,tag+': 1만 원 더 꺼내면 남겨 둘 돈이 깨진다')}return c};
 console.log('== 1. 예시 가게(사입)');
 const a=await check('사입');
 await go('summary');{const t=await p.evaluate(()=>document.getElementById('sum').innerText);ok(/지금 써도 되는 돈/.test(t),'결론 화면에 ‘지금 써도 되는 돈’ 한 줄이 있다');await p.screenshot({path:SHOTS+'/spend-sum.png',fullPage:true})}
 await go('pick');{const t=await p.evaluate(()=>[...document.querySelectorAll('#pick-rows a')].map(a=>a.getAttribute('href')+':'+a.innerText.replace(/\s+/g,' ')).join(' / '));console.log('     더 궁금한 것:',t);ok(/^#spend/.test(t),'‘더 궁금한 것’의 첫 줄이다')}
 await go('spend');{const t=await text();console.log('     화면:',t.slice(0,520));ok(/써도 돼요/.test(t)&&/어떻게 나온 금액인가요/.test(t)&&/물건값\(재고 주문\)/.test(t)&&/남겨 둘 돈/.test(t),'사입: 결론과 줄들이 나온다');ok(await over()<=0,'넘치지 않음');await shot('stock');
   const s=await p.evaluate(()=>({next:document.getElementById('nav-next-t').textContent,back:document.getElementById('nav-back').getAttribute('href')}));ok(s.back==='#pick'&&!/다음/.test(s.next),'뒤로는 ‘더 궁금한 것’으로: '+JSON.stringify(s))}
 console.log('== 2. 구매대행');
 await E('S.biz="agent";recalc(true)');await check('구매대행(바로)');await go('spend');{const t=await text();ok(/물건값/.test(t)&&!/재고/.test(t),'구매대행: 재고 이야기가 없다');await shot('agent')}
 await E('EXS.payMode="card";EXS.cardDay=String(dayOf(0).getDate()%28+1);recalc(true)');{const c=await check('구매대행(카드, 결제일이 며칠 뒤)');await go('spend');const t=await text();console.log('     화면:',t.slice(0,420));ok(c.today?/지금 통장을 기준으로/.test(t):/카드값\(카드로 산 물건값\)/.test(t),c.today?'카드: 통장이 지금이 가장 적으면 지금 통장을 기준으로 한다':'카드: 카드값 줄이 나온다');ok(await over()<=0,'넘치지 않음');await shot('card')}
 console.log('== 3. 여유가 없을 때와 모자랄 때');
 await E('EXS.payMode="now";S.biz="stock";EXS.bufMode="custom";EXS.bufVal="9000000";recalc(true)');{const c=await check('여유 없음');await go('spend');const t=await text();console.log('     화면:',t.slice(0,160));ok(c.sp===0&&/여유가 없어요/.test(t),'남겨 둘 돈보다 적으면 여유가 없다고 한다');
   await go('summary');ok(!/지금 써도 되는 돈/.test(await p.evaluate(()=>document.getElementById('sum').innerText)),'그때는 결론 화면에 그 줄이 없다');await shot('none')}
 await E('EXS.bufMode="fixed";EXS.cash="3000000";recalc(true)');{const c=await check('모자람');await go('spend');const t=await text();console.log('     화면:',t.slice(0,160));ok(c.sp===0&&c.min<0&&/꺼내 쓸 돈이/.test(t)&&/모자라요/.test(t),'통장이 모자라는 가게에는 꺼낼 돈이 없다고 한다');ok(await over()<=0,'넘치지 않음');await shot('neg')}
 console.log('== 4. 통장이 계속 늘기만 하는 가게');
 await E('EXS.cash="30000000";EXS.fixed="0";EXS.bufMode="none";S.biz="agent";EXS.agentRate="30";EXS.settle="cp_fast";recalc(true)');{const c=await check('늘기만');await go('spend');const t=await text();console.log('     화면:',t.slice(0,260));ok(c.sp<=c.start,'지금 통장보다 많이 꺼낼 수는 없다 ('+c.sp+' ≤ '+c.start+')')}
 {const ai=await E('JSON.stringify(aiOverview())');ok(/지금_써도_되는_돈/.test(ai),'AI에게 주는 자료에 들어간다')}
 await p.context().close();
 console.log('== 5. 좁은 화면(320)');
 {const q=await open(320);await q.evaluate(()=>{location.hash='spend'});await q.waitForTimeout(400);ok(await q.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=0,'320px 넘치지 않음');await q.screenshot({path:SHOTS+'/spend-320.png',fullPage:true});await q.context().close()}
 console.log('오류',errs.length,errs.slice(0,5));if(errs.length)bad++;
 console.log(bad?'실패 '+bad:'모두 통과');await b.close();process.exit(bad?1:0)})();
