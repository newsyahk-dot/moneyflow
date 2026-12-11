// 사입 / 구매대행 방식 고르기: 방식마다 계산이 달라지는지, 통장 돈이 맞는지, 화면이 넘치지 않는지(서버 없이 돈다)
const {chromium}=require('playwright');const fs=require('fs');
const TMP=require('os').tmpdir()+'/mf-mode.html',SHOTS=require('path').join(__dirname,'..','..','.shots');fs.mkdirSync(SHOTS,{recursive:true});
const FILES=__dirname+'/../files';
{let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>').replace('loadExample();route(true);',()=>'window.__ev=s=>eval(s);loadExample();route(true);');
  fs.writeFileSync(TMP,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light dark}body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'+src+'</body></html>')}
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  !!  ')+m);if(!c)bad++};
/* 통장 = 시작 + 들어온 돈 − 물건값 − 매달 나가는 돈 − 부가세 − 서비스 이용료 */
const CONS=`(()=>{const r=R.now;let inn=0,out=0,fx=0;for(let t=0;t<H;t++){inn+=r.inn[t];out+=r.stockOut[t];if(dayOf(t).getDate()===25)fx+=R.fixed}const tax=r.taxes.reduce((a,x)=>a+x[1],0);
  return {diff:Math.round(r.end-(R.start+inn-out-fx-tax-r.svcPaid)),inn:Math.round(inn),out:Math.round(out),min:Math.round(r.min),mi:r.mi,end:Math.round(r.end),acc:Math.round(r.acc),buys:r.buys.length,tax:Math.round(tax),days:[...r.stockOut].map((v,t)=>v>0?dayOf(t).getDate():0).filter(Boolean)}})()`;
(async()=>{const b=await chromium.launch();const errs=[];
 const open=async(w)=>{const ctx=await b.newContext({viewport:{width:w||390,height:800},deviceScaleFactor:2});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/.test(m.text()))errs.push(m.text())});
   await p.addInitScript(()=>{const sample=async()=>({text:"",truncated:false});sample.json=async()=>({});sample.limits=async()=>({tools:true});window.claude={use:n=>Promise.resolve(n==="sample"?sample:null)}});
   await p.goto('file://'+TMP,{waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(600);return p};
 const E=(p,c)=>p.evaluate(c=>window.__ev(c),c);const go=async(p,h)=>{await p.evaluate(h=>{location.hash=h},h);await p.waitForTimeout(350)};
 const over=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 const vis=(p,sel)=>p.evaluate(sel=>{const e=document.querySelector(sel);return !!e&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0},sel);
 const shot=(p,n)=>p.screenshot({path:SHOTS+'/mode-'+n+'.png',fullPage:true});

 console.log('== 1. 사입(기본)');
 const p=await open(390);const st=await E(p,CONS);
 console.log('     사입:',JSON.stringify({min:st.min,mi:st.mi,end:st.end,acc:st.acc}));
 ok(st.diff===0&&st.buys>0,'사입: 통장 돈이 1원도 안 틀리고, 미리 넣는 주문이 있다 (차이 '+st.diff+')');
 console.log('== 2. 구매대행으로 바꾸기');
 await go(p,'costs');
 ok(await vis(p,'#seg-biz')&&await vis(p,'#clist')&&!(await vis(p,'#rate-wrap')),'물건값 화면에 방식 고르기가 있고, 사입은 상품별 칸이 보인다');
 await shot(p,'costs-stock');
 await p.click('#seg-biz label:nth-child(2)');await p.waitForTimeout(400);
 ok(await vis(p,'#rate-wrap')&&!(await vis(p,'#clist')),'구매대행은 비율 한 칸만 묻는다');
 ok((await p.inputValue('#in-rate'))==='60','예시 가게는 60%가 들어 있다');
 console.log('     설명:',await p.textContent('#biz-s'),'|',await p.textContent('#cnote'));
 ok(await over(p)<=0,'물건값 화면 넘치지 않음');await shot(p,'costs-agent');
 const ag=await E(p,CONS);console.log('     구매대행:',JSON.stringify({min:ag.min,mi:ag.mi,end:ag.end,acc:ag.acc,out:ag.out,inn:ag.inn,tax:ag.tax}));
 ok(await E(p,'R.B.agent===true&&R.ps.every(x=>x.agent)'),'계산이 구매대행 방식으로 돈다');
 ok(ag.buys===0,'미리 넣는 주문이 없다');
 ok(ag.diff===0,'구매대행: 통장 돈이 1원도 안 틀린다 (차이 '+ag.diff+')');
 {const exp=await E(p,'Math.round(R.ps.reduce((a,x)=>a+x.units/30*x.cost,0)*H)');ok(Math.abs(ag.out-exp)<=2,'물건값은 날마다 판 만큼 나간다: '+ag.out+' = '+exp)}
 ok(ag.min!==st.min,'사입과 결과가 다르다');
 ok(await E(p,'R.ps.every(x=>x.logi===0&&x.stor===0&&x.retc===0&&!x.promo)'),'쿠팡 입출고·보관·회수비는 넣지 않는다');
 {const u=await E(p,'(()=>{const x=R.ps[0];return {price:x.price,cost:x.cost,r:x.r,rev:x.u0.rev,c:x.u0.cost}})()');ok(Math.abs(u.cost-u.price*.6)<.01&&Math.abs(u.c-u.cost/1.1)<.01,'한 개 물건값 = 판매가의 60%, 반품돼도 물건값은 다 든다')}
 await go(p,'summary');ok(/구매대행으로 계산/.test(await p.evaluate(()=>[...document.querySelectorAll('#sum .eye')].filter(e=>e.getClientRects().length).map(e=>e.innerText).join(' '))),'결과 첫 줄에 구매대행으로 계산했다고 보인다');await shot(p,'sum-agent');
 await go(p,'pick');{const t=await p.evaluate(()=>[...document.querySelectorAll('#pick-rows a')].map(a=>a.getAttribute('href')).join(' '));console.log('     더 궁금한 것:',t);ok(!/#order/.test(t)&&/#cal/.test(t)&&/#stress/.test(t),'‘이 주문, 넣어도 되나요’는 빠진다')}
 await go(p,'tune');{const t=await p.evaluate(()=>[...document.querySelectorAll('#tune-rows a')].map(a=>a.getAttribute('href')+'='+a.querySelector('.v').textContent).join(' '));console.log('     더 정확하게:',t);
   ok(/#buy=산 날 바로/.test(t)&&/#ship=10일/.test(t)&&!/#promo|#storage|#p1/.test(t),'구매대행에 맞는 줄만 나온다');ok(await over(p)<=0,'더 정확하게 넘치지 않음')}
 await go(p,'cal');{const t=await p.evaluate(()=>document.getElementById('cal-out').innerText);ok(/물건값\(이 주에 사는 만큼/.test(t)&&!/주문할 때/.test(t),'달력은 물건값을 한 주씩 묶어 보여 준다');
   const sum=await E(p,'Math.round(calEvents().filter(e=>e.k==="out"&&/물건값/.test(e.label)).reduce((a,e)=>a-e.amt,0))');ok(Math.abs(sum-ag.out)<=2,'달력의 물건값 합계 = 계산의 물건값 합계');ok(await over(p)<=0,'달력 넘치지 않음')}
 await go(p,'detail-notes');{const t=await p.evaluate(()=>document.getElementById('det').innerText);ok(/구매대행 방식으로 계산했어요/.test(t)&&/판매가의 60%/.test(t)&&/대행 수수료/.test(t)&&!/주문할 때 물건값의 절반/.test(t),'계산 기준에 구매대행 가정이 적혀 있다')}
 await go(p,'growth');ok(!/재고/.test(await p.evaluate(()=>document.getElementById('g-out').innerText)),'키우기 화면에 재고 이야기가 없다');
 await go(p,'stress');ok(await over(p)<=0,'버티기 화면 넘치지 않음');
 {const ai=await E(p,'JSON.stringify(aiOverview())');ok(/구매대행/.test(ai)&&!/지금_재고/.test(ai),'AI에게 주는 자료에 방식이 들어간다')}

 console.log('== 3. 카드로 사는 경우');
 await go(p,'buy');ok(await vis(p,'#seg-pay')&&!(await vis(p,'#card-wrap')),'물건값이 나가는 때를 묻는다');await shot(p,'buy');
 await p.click('#seg-pay label:nth-child(2)');await p.waitForTimeout(300);ok(await vis(p,'#card-wrap'),'카드를 고르면 결제일을 묻는다');
 await p.fill('#in-cardday','14');await p.waitForTimeout(300);ok(await over(p)<=0,'카드 화면 넘치지 않음');await shot(p,'buy-card');
 const cd=await E(p,CONS);console.log('     카드:',JSON.stringify({min:cd.min,mi:cd.mi,end:cd.end,out:cd.out,days:[...new Set(cd.days)]}));
 ok(cd.diff===0,'카드: 통장 돈이 1원도 안 틀린다 (차이 '+cd.diff+')');
 ok(cd.days.length>=5&&cd.days.every(d=>d===14),'물건값은 매달 14일에만 나간다 ('+cd.days.length+'번)');
 ok(Math.abs(cd.acc-ag.acc)<=2,'치르는 때만 다르고 남는 돈은 같다');
 await go(p,'cal');ok(/카드값\(지난달 산 물건값/.test(await p.evaluate(()=>document.getElementById('cal-out').innerText)),'달력에 카드값이 나온다');
 ok(/카드값 나가는 날/.test(await E(p,'icsText()')),'달력 파일에 카드값 나가는 날이 들어간다');
 await go(p,'flow');console.log('     흐름:',(await p.evaluate(()=>[...document.querySelectorAll('#sum .marks li')].map(l=>l.innerText.replace(/\s+/g,' ')).join(' / '))).slice(0,300));

 console.log('== 4. 배송에 걸리는 날');
 await go(p,'ship');ok(await vis(p,'#in-ship'),'배송 일수를 묻는다');await shot(p,'ship');
 const c0=await E(p,'CONF');await p.fill('#in-ship','20');await p.waitForTimeout(300);const c1=await E(p,'CONF');const sh=await E(p,CONS);
 ok(c0===17&&c1===27,'구매확정까지 = 배송 + 7일 ('+c0+' → '+c1+')');ok(sh.diff===0,'배송 20일: 통장 돈이 안 틀린다');ok(await over(p)<=0,'배송 화면 넘치지 않음');
 await go(p,'tune');ok(/#buy=카드 · 매달 14일/.test(await p.evaluate(()=>[...document.querySelectorAll('#tune-rows a')].map(a=>a.getAttribute('href')+'='+a.querySelector('.v').textContent).join(' '))),'고친 값이 목록에 보인다');

 console.log('== 5. 내 파일을 구매대행으로');
 await go(p,'input');ok(!(await vis(p,'#dz-stock')),'재고 파일 칸은 숨는다');
 await p.setInputFiles('#f-sales',FILES+'/r-sales.xlsx');await p.waitForTimeout(900);
 console.log('     파일:',await p.textContent('#st-sales'));
 const path=[];for(let k=0;k<6;k++){const s=await p.evaluate(()=>document.body.dataset.screen+'|'+document.getElementById('nav-next-t').textContent);path.push(s.split('|')[0]);ok(!/다음/.test(s),'단추 글: '+s);if(s.startsWith('costs'))break;await p.click('#nav-next');await p.waitForTimeout(350);if(path[path.length-1]==='money'&&k===1){}}
 ok(path.join('>')==='input>money>costs','앞길은 그대로 세 장: '+path.join('>'));
 await go(p,'money');await p.fill('#in-cash','6000000');await p.fill('#in-fixed','800000');await go(p,'summary');
 ok(/물건값 비율을 적어 주세요/.test(await p.evaluate(()=>document.getElementById('sum').innerText)),'비율이 비어 있으면 적어 달라고 한다');
 await go(p,'costs');ok((await p.inputValue('#in-rate'))===''&&await vis(p,'#rate-wrap'),'내 파일에서는 비율이 비어 있다');await shot(p,'costs-agent-empty');
 await p.fill('#in-rate','65');await p.waitForTimeout(400);const my=await E(p,CONS);
 const info=await E(p,'JSON.stringify({rows:R.B.rows.length,all:D.agg.list.length,restIn:R.B.restIn,last:R.B.rows[R.B.rows.length-1].name,card:R.B.card,ship:R.B.ship})');console.log('     ',info,JSON.stringify({min:my.min,end:my.end,acc:my.acc}));
 ok(my.diff===0,'내 파일: 통장 돈이 1원도 안 틀린다 (차이 '+my.diff+')');
 {const j=JSON.parse(info);ok(j.rows===Math.min(j.all,10)+(j.all>10?1:0),'상품을 빼지 않고 모두 계산한다 ('+j.rows+'줄 / 상품 '+j.all+'개)');ok(j.card===0&&j.ship===10,'내 가게의 기본값은 바로 결제·배송 10일')}
 await p.reload({waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(700);
 ok(await E(p,'S.biz==="agent"&&S.agentRate==="65"&&!D.example&&R&&R.B.agent'),'다시 열어도 구매대행과 비율이 남아 있다');
 const my2=await E(p,CONS);ok(my2.min===my.min,'다시 열어도 결과가 같다');

 console.log('== 5-2. 상품이 14개인 가게');
 await E(p,`(()=>{const aoa=[["주문일","상품명","판매가","판매수량","매출금액","판매수수료"]];for(let d=60;d>=1;d--){const day=dayOf(-d),ds=iso(day);for(let i=0;i<14;i++){const pr=20000+i*1500,q=i<3?3:1;if(i>=3&&d%(i-1))continue;aoa.push([ds,"해외상품 "+(i+1),pr,q,pr*q,Math.round(pr*q*.108)])}}D={example:false,sales:null,stock:null,ad:null};setFile("sales",aoa,"many.xlsx");recalc(true)})()`);await p.waitForTimeout(300);
 {const j=JSON.parse(await E(p,'JSON.stringify({rows:R.B.rows.length,all:D.agg.list.length,last:R.B.rows[R.B.rows.length-1].name,restIn:R.B.restIn,u:Math.round(R.ps.reduce((a,x)=>a+x.units*x.price,0)),tot:Math.round(D.agg.list.reduce((a,o)=>a+o.amt,0)/R.B.days*30)})'));const m=await E(p,CONS);console.log('     ',JSON.stringify(j),JSON.stringify({min:m.min,acc:m.acc}));
  ok(j.all===14&&j.rows===11&&/그 밖의 상품 4개/.test(j.last)&&j.restIn===4,'11위 아래 4개는 한 줄로 묶여 들어간다');ok(Math.abs(j.u-j.tot)<=2,'계산에 넣은 한 달 매출 = 파일 전체 한 달 매출');ok(m.diff===0,'14개 가게: 통장 돈이 안 틀린다');
  await go(p,'detail');ok(/그 밖의 상품 4개/.test(await p.evaluate(()=>document.getElementById('det').innerText)),'상품별 표에 묶은 줄이 나온다');ok(await over(p)<=0,'표 화면 넘치지 않음');
  await go(p,'costs');await p.click('#seg-biz label:nth-child(1)');await p.waitForTimeout(300);ok(await E(p,'R.B.rows.length===10&&R.B.rest.n===4'),'사입으로 바꾸면 전처럼 10개만 묻는다');await p.click('#seg-biz label:nth-child(2)');await p.waitForTimeout(300)}
 console.log('== 6. 사입으로 되돌리기');
 await go(p,'costs');await p.click('#seg-biz label:nth-child(1)');await p.waitForTimeout(400);
 ok(await vis(p,'#clist')&&!(await vis(p,'#rate-wrap'))&&await E(p,'R.B.agent===false&&CONF===9'),'사입으로 돌아오면 상품별 칸과 원래 계산으로 돌아온다');
 await E(p,'loadExample()');await p.waitForTimeout(300);const st2=await E(p,CONS);ok(st2.min===st.min&&st2.end===st.end,'예시 가게(사입) 결과가 처음과 같다');
 await go(p,'pick');ok(/#order/.test(await p.evaluate(()=>[...document.querySelectorAll('#pick-rows a')].map(a=>a.getAttribute('href')).join(' '))),'‘이 주문, 넣어도 되나요’가 다시 나온다');
 await p.context().close();

 console.log('== 7. 좁은 화면(320)과 넓은 화면(1000)');
 for(const w of [320,1000]){const q=await open(w);await go(q,'costs');await q.click('#seg-biz label:nth-child(2)');await q.waitForTimeout(300);
   for(const h of ['costs','buy','ship','tune','summary','flow','cal','detail-notes','growth']){await go(q,h);if(h==='buy'){await q.click('#seg-pay label:nth-child(2)');await q.waitForTimeout(200)}const o=await over(q);if(o>0)ok(false,w+' '+h+' 넘침 '+o)}
   if(w===320)await shot(q,'costs-agent-320');ok(true,w+'px 아홉 화면 확인');await q.evaluate(()=>localStorage.clear());await q.context().close()}
 console.log('오류',errs.length,errs.slice(0,5));if(errs.length)bad++;
 console.log(bad?'실패 '+bad:'모두 통과');await b.close();process.exit(bad?1:0)})();
