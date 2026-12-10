// 지어낸 시험용 정산 현황 파일(실제 쿠팡 양식을 보고 만든 것이 아니다)
// 저장소가 ESM 이라 require 로는 못 불러온다. 글자로 읽어 따로 돌린다.
const box={};require('vm').runInNewContext(require('fs').readFileSync(__dirname+'/../../public/vendor/xlsx.full.min.js','utf8'),box);const XLSX=box.XLSX;const out=process.argv[2]||__dirname+'/../files';
const w=(name,aoa)=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),'정산현황');require('fs').writeFileSync(out+'/'+name,Buffer.from(XLSX.write(wb,{type:'base64',bookType:'xlsx'}),'base64'))};
w('r-pay.xlsx',[['정산 현황 (지어낸 시험 파일)'],[],
 ['정산유형','매출인식 시작일','매출인식 종료일','지급예정일','판매액','판매수수료','최종지급액','지급상태'],
 ['월정산','2026-10-01','2026-10-31','2026-11-20',4100000,442800,3000000,'지급완료'],
 ['월정산','2026-11-01','2026-11-30','2026-12-21',6800000,734400,5000000,'지급예정'],
 ['월정산','2026-12-01','2026-12-09','2027-01-20',5700000,615600,4200000,'지급예정'],
 ['합계','','','',16600000,1792800,12200000,'']]);
w('r-pay-past.xlsx',[['지급일','지급액','지급상태'],['2026-10-20',2500000,'지급완료'],['2026-11-20',3000000,'지급완료']]);
w('r-pay-odd.xlsx',[['구분','메모','비고'],['가','나','다'],['라','마','바']]);
w('r-pay-huge.xlsx',[['지급예정일','지급예정금액'],['2026-12-21',500000000]]);
console.log('ok');
