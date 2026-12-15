// 자료 넣기: 앞길 세 장(파일 → 통장 → 물건값)과 '더 정확하게 맞추기'를 넘기며 버튼·넘침·오류를 본다(서버 없이 돈다)
const {chromium}=require('playwright');const fs=require('fs');
const TMP=require('os').tmpdir()+'/mf-input.html',SHOTS=require('path').join(__dirname,'..','..','.shots');fs.mkdirSync(SHOTS,{recursive:true});
const FILES=__dirname+'/../files';
(async()=>{const b=await chromium.launch();
let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>');
fs.writeFileSync(TMP,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light dark}body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'+src+'</body></html>');
let bad=0;const ok=(c,m)=>{if(!c){bad++;console.log('  !! '+m)}};
for(const [tag,w,scheme] of [['m',390,'light'],['s',320,'light'],['d',1000,'light'],['k',390,'dark']]){
 const ctx=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:tag==='m'||tag==='k'?2:1,colorScheme:scheme});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/.test(m.text()))errs.push(m.text())});
 await p.addInitScript(()=>{const sample=async()=>({text:"",truncated:false});sample.json=async()=>({});sample.limits=async()=>({tools:true});window.claude={use:n=>Promise.resolve(n==="sample"?sample:null)}});
 await p.goto('file://'+TMP,{waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(700);
 const st=()=>p.evaluate(()=>{const vis=e=>e&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0;return {cur:document.body.dataset.screen,over:document.documentElement.scrollWidth-document.documentElement.clientWidth,h:document.documentElement.scrollHeight,next:document.getElementById('nav-next-t').textContent+'→'+document.getElementById('nav-next').getAttribute('href'),back:vis(document.getElementById('nav-back'))?document.getElementById('nav-back').getAttribute('href'):'-',prog:vis(document.getElementById('prog'))?document.getElementById('prog').getAttribute('aria-valuetext'):'-',q:[...document.querySelectorAll('.q')].filter(vis).map(e=>e.innerText.replace(/\n/g,' ')).join('|')}});
 const shot=n=>tag==='m'||tag==='k'||tag==='s'?p.screenshot({path:SHOTS+'/in-'+tag+'-'+n+'.png',fullPage:true}):null;
 const line=(r)=>console.log(' ',r.cur.padEnd(8),'| 높이',String(r.h).padStart(4),'| 뒤로',r.back.padEnd(8),'| 버튼',r.next.padEnd(22),'|',r.prog,'|',r.q,r.over>0?'| 넘침 '+r.over:'');
 console.log('== '+tag+' '+w+' '+scheme+' · 예시 가게');
 // 예시 가게로 앞길 세 장
 await p.evaluate(()=>{location.hash='input'});await p.waitForTimeout(350);
 const path=[];for(let k=0;k<8;k++){const r=await st();path.push(r.cur);line(r);ok(r.over<=0,r.cur+' 넘침');await shot('ex-'+r.cur);if(r.cur==='summary')break;await p.click('#nav-next');await p.waitForTimeout(350)}
 ok(path.join('>')==='input>money>costs>summary','앞길이 세 장이 아님: '+path.join('>'));
 // 내 파일
 console.log('   · 내 파일');
 await p.evaluate(()=>{location.hash='input'});await p.waitForTimeout(300);
 await p.setInputFiles('#f-sales',FILES+'/r-sales.xlsx');await p.waitForTimeout(900);
 console.log('   파일 상태:',await p.textContent('#st-sales'));
 let r=await st();line(r);await shot('f-input');ok(r.over<=0,'input 넘침');
 ok(await p.evaluate(()=>!document.getElementById('check-wrap').hidden),'파일을 넣으면 칸 확인이 보여야 함');
 {const v=await p.evaluate(()=>{const e=document.getElementById('btn-aimap'),r=e.getBoundingClientRect();return {vis:e.getClientRects().length>0,top:Math.round(r.top+scrollY),inDetails:!!e.closest('details')}});console.log('   AI 읽기 단추:',JSON.stringify(v));ok(v.vis&&!v.inDetails,'AI 읽기 단추가 접힌 칸 밖에서 바로 보여야 함');ok(v.top<800,'AI 읽기 단추가 첫 화면 안에 있어야 함 '+v.top)}
 await p.click('#morefiles summary');await p.waitForTimeout(200);await p.setInputFiles('#f-ad',FILES+'/r-ad.xlsx').catch(()=>{});await p.waitForTimeout(600);await shot('f-input-more');
 await p.click('#nav-next');await p.waitForTimeout(350);r=await st();line(r);ok(r.cur==='money','money 아님');
 await p.fill('#in-cash','8000000');await p.fill('#in-fixed','1200000');await p.click('#seg-settle label:nth-child(2)');await p.waitForTimeout(200);await shot('f-money');
 await p.click('#nav-next');await p.waitForTimeout(350);r=await st();line(r);ok(r.cur==='costs','costs 아님');await shot('f-costs-empty');
 const n=await p.evaluate(()=>document.querySelectorAll('#clist input').length);console.log('   물건값 칸',n,'개 |',await p.textContent('#cnote'));
 // 한 글자씩 쳐도 칸이 유지되는지
 ok(/주문 수량이나 재고를 비워 둔 상품/.test(await p.textContent('#cnote'))||n===0,'비워 두면 한 달 치로 계산한다고 알려 준다');
 // 물건값 → 한 번에 주문 → 지금 재고 → 다음 상품 물건값 순서로 탭이 넘어가고, 한 글자씩 쳐도 칸이 유지되는지
 await p.click('#cc-0');for(const v of ['6000','300','250','2500']){await p.keyboard.type(v,{delay:40});await p.keyboard.press('Tab')}await p.waitForTimeout(300);
 const vals=await p.evaluate(()=>['cc-0','cq-0','cs-0','cc-1'].map(i=>(document.getElementById(i)||{}).value));console.log('   적은 값',JSON.stringify(vals),'| 상품 화면 같은 칸',await p.evaluate(()=>[document.getElementById('pc-0').value,document.querySelector('#pm-0 input[data-k="qty"]').value,document.querySelector('#pm-0 input[data-k="stock"]').value].join('/')));
 ok(vals.join('|')==='6,000|300|250|2,500','물건값·주문 수량·재고가 제대로 안 들어감 '+JSON.stringify(vals));
 ok(await p.evaluate(()=>document.getElementById('pc-0').value==='6,000'&&document.querySelector('#pm-0 input[data-k="qty"]').value==='300'&&document.querySelector('#pm-0 input[data-k="stock"]').value==='250'),'상품 화면의 같은 칸이 안 맞음');
 r=await st();ok(r.over<=0,'물건값 화면 넘침 '+r.over);
 await shot('f-costs');
 // 더 정확하게
 await p.click('.morelink[href="#tune"]');await p.waitForTimeout(350);r=await st();line(r);ok(r.cur==='tune','tune 아님');ok(r.over<=0,'tune 넘침');await shot('f-tune');
 const rows=await p.evaluate(()=>[...document.querySelectorAll('#tune-rows a')].map(a=>a.getAttribute('href')+' '+a.children[0].textContent+' = '+a.children[1].textContent));rows.forEach(x=>console.log('     ',x));
 for(const id of ['buffer','promo','storage','returns','service']){await p.click('#tune-rows a[href="#'+id+'"]');await p.waitForTimeout(300);r=await st();line(r);ok(r.cur===id&&r.back==='#tune'&&/→#tune$/.test(r.next),id+' 화면 이동');ok(r.over<=0,id+' 넘침');if(id==='buffer'){await p.click('#seg-buf label:nth-child(1)');await p.waitForTimeout(200)}await shot('f-'+id);await p.click('#nav-next');await p.waitForTimeout(300)}
 console.log('   남겨 둘 돈을 없음으로 바꾼 뒤 줄:',await p.evaluate(()=>document.querySelector('#tune-rows a[href="#buffer"] .v').textContent));
 await p.click('#tune-rows a[href="#p1"]');await p.waitForTimeout(300);
 for(let k=0;k<12;k++){r=await st();if(k<2||!/^p/.test(r.cur))line(r);ok(r.over<=0,r.cur+' 넘침');if(r.cur==='p1'){await p.fill('#pm-0 input[data-k="qty"]','500');await shot('f-p1');ok(r.back==='#tune','p1 뒤로')}if(r.cur==='tune')break;await p.click('#nav-next');await p.waitForTimeout(250)}
 ok(r.cur==='tune','상품 화면 끝이 tune 아님');
 await p.click('#nav-back');await p.waitForTimeout(300);r=await st();ok(r.cur==='costs','tune 뒤로가 costs 아님 '+r.cur);
 await p.evaluate(()=>{location.hash='tune'});await p.waitForTimeout(250);await p.click('#nav-next');await p.waitForTimeout(400);r=await st();line(r);ok(r.cur==='summary','결과로 안 감');await shot('f-summary');
 console.log('   결과 첫 줄:',(await p.evaluate(()=>document.getElementById('sum').innerText)).replace(/\n+/g,' | ').slice(0,150));
 // 옛 주소
 for(const [o,nw] of [['cash','money'],['settle','money'],['check','input'],['products','costs']]){await p.evaluate(h=>{location.hash=h},o);await p.waitForTimeout(200);ok((await st()).cur===nw,'옛 주소 '+o)}
 await p.evaluate(()=>{location.hash='menu'});await p.waitForTimeout(300);await shot('f-menu');console.log('   메뉴 자료 넣기:',await p.evaluate(()=>[...document.querySelectorAll('#menu-in a')].map(a=>a.firstChild.textContent).join(' / ')));
 ok(!(await p.evaluate(()=>[...document.querySelectorAll('#nav-next-t')].some(e=>/다음/.test(e.textContent)))),'다음 글자');
 console.log('  오류',errs.length,errs.slice(0,3));bad+=errs.length;await ctx.close()}
console.log(bad?'문제 '+bad+'건':'모두 통과');await b.close();process.exit(bad?1:0)})();
