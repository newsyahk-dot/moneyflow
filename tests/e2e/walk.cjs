const {chromium}=require('playwright');const fs=require('fs');
const TMP=require('os').tmpdir()+'/mf-walk.html',SHOTS=require('path').join(__dirname,'..','..','.shots');fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const b=await chromium.launch();
let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>').replace('loadExample();route(true);',()=>'window.__ev=s=>eval(s);loadExample();route(true);');
fs.writeFileSync(TMP,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'+src+'</body></html>');
const ids=['summary','flow','todo','pick','spend','order','order-chart','cal','stress','stress-cases','stress-try','growth','growth-table','growth-chart','ask','look','why','detail','detail-notes','menu'];
let bad=0;
for(const [tag,w,scheme,shots] of [['m',390,'light',true],['d',1000,'light',false],['k',390,'dark',false]]){
 const ctx=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:shots?2:1,colorScheme:scheme});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/.test(m.text()))errs.push(m.text())});
 await p.addInitScript(()=>{const sample=async()=>({text:"",truncated:false});sample.json=async()=>({});sample.limits=async()=>({tools:true});window.claude={use:n=>Promise.resolve(n==="sample"?sample:null)}});
 await p.goto('file://'+TMP,{waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(700);
 console.log('== '+tag+' '+w+' '+scheme);
 for(const id of ids){await p.evaluate(h=>{location.hash=h},id);await p.waitForTimeout(350);
  const r=await p.evaluate(()=>{const vis=e=>e&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0;const sec=[...document.querySelectorAll('section.view')].find(vis);
   let t='';if(sec){const w=document.createTreeWalker(sec,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode;if(n.parentElement&&vis(n.parentElement)&&!n.parentElement.closest('svg'))t+=n.textContent.trim()+' '}}
   t=t.replace(/\s+/g,' ');return {cur:document.body.dataset.screen,over:document.documentElement.scrollWidth-document.documentElement.clientWidth,h:document.documentElement.scrollHeight,next:vis(document.getElementById('nextbar'))?document.getElementById('nav-next-t').textContent+'→'+document.getElementById('nav-next').getAttribute('href'):'-',back:vis(document.getElementById('nav-back'))?document.getElementById('nav-back').getAttribute('href'):'-',subs:vis(document.getElementById('sublinks-wrap'))?[...document.querySelectorAll('#sublinks a')].map(a=>a.firstChild.textContent).join(' / '):'',prog:vis(document.getElementById('prog'))?document.getElementById('prog-bar').style.width:'-',chars:t.replace(/\s/g,'').length,nums:(t.match(/\d[\d,.]*/g)||[]).length}});
  if(r.over>0||r.cur!==id)bad++;
  if(tag==='m'){console.log(id.padEnd(13),'| 글자',String(r.chars).padStart(4),'숫자',String(r.nums).padStart(3),'| 높이',r.h,'| 뒤로',r.back.padEnd(9),'| 버튼',r.next,r.subs?'| 링크: '+r.subs:'','| 진행',r.prog,r.over>0?'| 넘침 '+r.over:'',r.cur!==id?'| 화면 다름 '+r.cur:'')}
  else if(r.over>0||r.cur!==id)console.log(id,'넘침',r.over,'화면',r.cur);
  if(shots)await p.screenshot({path:SHOTS+'/'+id+'.png'})}
 if(tag==='m'){await p.evaluate(()=>{location.hash='summary'});await p.waitForTimeout(300);await p.click('details.morenum summary');await p.waitForTimeout(200);await p.screenshot({path:SHOTS+'/summary-open.png'});console.log('숫자 더 보기:',(await p.evaluate(()=>document.querySelector('details.morenum .facts').innerText)).replace(/\n+/g,' | '))}
 console.log('  오류',errs.length,errs.slice(0,3));bad+=errs.length;await ctx.close()}
console.log(bad?'문제 '+bad+'건':'모두 통과');await b.close();process.exit(bad?1:0)})();
