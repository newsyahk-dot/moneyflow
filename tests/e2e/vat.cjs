// 부가세: 내는 날과 금액이 앞뒤가 맞는지
const TMP=require('os').tmpdir()+'/mf-vat-test.html';
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();
let src=fs.readFileSync(__dirname+'/../../src/app.html','utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>',()=>'<script src="'+__dirname+'/../../public/vendor/xlsx.full.min.js"></script>').replace('loadExample();route(true);',()=>'window.__ev=s=>eval(s);loadExample();route(true);');
fs.writeFileSync(TMP,'<!doctype html><html><head><meta charset="utf-8"></head><body class="all">'+src+'</body></html>');
let fails=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  FAIL ')+m);if(!c)fails++};
for(const today of ['2026-12-08','2027-01-10','2027-03-02','2027-05-20','2027-08-15']){
  const p=await b.newPage();await p.clock.install({time:new Date(today+'T10:00:00+09:00')});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
  await p.goto('file://'+TMP);await p.waitForTimeout(500);const E=c=>p.evaluate(c=>window.__ev(c),c);
  const r=JSON.parse(await E(`(()=>{const y=run(R.ps,R.settle,R.start,R.fixed,{H:365});
    const vd=R.ps.reduce((a,p)=>{const past=p.units/30,r=p.r||0,gp=past*(1-r)*p.price;return a+gp/11-(gp*p.fee/100+past*(p.logi+r*p.retc)+past*p.price*p.ad/100+(p.stor||0)/30)*.1-past*(1-r)*p.cost/11},0);
    return JSON.stringify({today:ymd(T0),six:R.now.taxes.map(([t,v])=>[md(t),Math.round(v/1e4)]),year:y.taxes.map(([t,v])=>[md(t),Math.round(v/1e4)]),sum:y.taxes.reduce((a,x)=>a+x[1],0),vd})})()`));
  console.log(r.today,'| 6개월:',JSON.stringify(r.six),'| 1년:',JSON.stringify(r.year),'| 하루 부가세',Math.round(r.vd),'원');
  ok(r.year.length>=3&&r.year.length<=4,'1년 동안 서너 번 낸다(미리 낸 돈이 더 많은 반기는 낼 돈이 없다): '+r.year.length);
  ok(r.year.every(([d])=>/^(1|4|7|10)월 25일$/.test(d)),'내는 날은 1·4·7·10월 25일');
  const ratio=r.sum/(r.vd*365);ok(ratio>0.4&&ratio<1.3,'1년 합계가 지금 속도로 어림한 값의 0.4~1.3배 안이다(요금이 오르고 재고를 몰아 사면 줄어든다): '+ratio.toFixed(2));
  if(today==='2027-01-10')ok(r.six[0][0]==='1월 25일'&&r.six[0][1]===r.six[1][1],'1월 초에 보면 1월 25일과 4월 25일에 같은 금액(지난 반기의 절반씩)');
  ok(errs.length===0,'오류 없음');await p.close()}
console.log(fails?'실패 '+fails:'모두 통과');await b.close();process.exit(fails?1:0)})();
