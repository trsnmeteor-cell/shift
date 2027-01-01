import test from 'node:test';
import assert from 'node:assert/strict';
import {getLiveSources,sheetId,tabNames,refreshPeriod} from './sheets-core.mjs';
import {parseSheet,combine} from './shift-core.mjs';

const id='A'.repeat(30);
const half=(day,start='10:00',name='見本 丙')=>[['','','',`${day}(土)`,'',`${day+1}(日)`],['','',''+name,start,'19:00']];
const demoBook=(start='10:00')=>({
  [tabNames[0]]:[['年','2027'],['月','1'],['','','共有事項','1','','2'],['','','','金','','土'],['','','見本 甲',start,'19:00']],
  [tabNames[1]]:[['年','2027'],['月','1'],['','1','2'],['','金','土'],['A勤','見本 甲'],['',`${start}-19:00`]],
  '1.16':[['','','','16(土)','','17(日)'],['','','見本 乙','22:00','30:00']],
  名簿: [['対象外']], '2.15':[['対象外']]
});
function reader(book,calls){return async (u,init)=>{
  const url=new URL(u);calls.push({url,init});
  const ranges=url.searchParams.getAll('ranges');
  if(!ranges.length)return Response.json({sheets:Object.keys(book).map(title=>({properties:{title,gridProperties:{rowCount:300,columnCount:34}}}))});
  return Response.json({valueRanges:ranges.map(range=>({values:book[range.match(/^'([^']+)'!/)[1]]}))});
};}
test('authorised GET reads named shift tabs including matching month-end, never the roster',async()=>{
  const calls=[], token='mock-not-a-secret';
  const {sources,warnings}=await getLiveSources(id,token,parseSheet,reader(demoBook(),calls));
  assert.equal(sources.length,3);assert.equal(sources[2].month,'2027-01');
  assert.deepEqual(warnings,[]);
  assert.equal(combine(sources).shifts.length,2);assert.equal(refreshPeriod,300000);
  assert.deepEqual(calls[1].url.searchParams.getAll('ranges'),["'シフト表'!A1:AH300","'ABC勤シフト表'!A1:AH300","'1.16'!A1:AH300"]);
  for(const {url,init} of calls){assert.equal(url.origin,'https://sheets.googleapis.com');assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,`Bearer ${token}`);assert.equal(init.cache,'no-store');assert.ok(!url.href.includes(token));}
});
test('fresh sync reflects sheet time edits without accumulating prior rows',async()=>{
  const read=async start=>combine((await getLiveSources(id,'mock',parseSheet,reader(demoBook(start),[]))).sources).shifts;
  const before=await read('10:00'), after=await read('11:30');
  assert.equal(after.length,before.length);assert.equal(before[0].start,600);assert.equal(after[0].start,690);
});
test('permission expiry is distinguishable and no partial response is returned',async()=>{
  for(const status of [401,403,429]) await assert.rejects(getLiveSources(id,'mock',parseSheet,async()=>new Response(null,{status})),{status});
  await assert.rejects(getLiveSources(id,'mock',parseSheet,async()=>Response.json({sheets:[]})),/タブが見つかりません/);
});
test('a fresh update discovers newly added months and prefers dated tabs for covered days',async()=>{
  const book=demoBook(), load=()=>getLiveSources(id,'mock',parseSheet,reader(book,[]));
  const before=await load();assert.deepEqual(before.datedTabs,['1.16']);
  Object.assign(book,{'1.1':half(1,'11:30','見本甲'),'2.1':half(1),'2.16':half(16),'3.1':half(1)});
  const after=await load();assert.deepEqual(after.datedTabs,['1.1','1.16','2.1','2.16','3.1']);
  const shifts=combine(after.sources).shifts;
  assert.deepEqual(shifts.map(s=>s.date),['2027-01-01','2027-01-16','2027-02-01','2027-02-16','2027-03-01']);
  assert.equal(shifts[0].start,690);
  delete book['2.1'];assert.ok(!(await load()).datedTabs.includes('2.1'));
});
test('explicit year wins, mismatched month is warned, empty draft is skipped',async()=>{
  const book={...demoBook(),'12.16':[['年','2026'],['月','12'],...half(16)],'2.1':[['年','2027'],['月','3'],...half(1)],'3.1':[]};
  const {sources,warnings,datedTabs}=await getLiveSources(id,'mock',parseSheet,reader(book,[]));
  assert.equal(warnings.length,1);assert.match(warnings[0],/「2\.1」.*一致/);
  assert.ok(!datedTabs.includes('3.1'));
  assert.equal(sources.find(s=>s.title==='12.16').anchor,'2026-12-16');
});
test('sheet links accept only the Google Sheets origin',()=>{
  assert.equal(sheetId(`https://docs.google.com/spreadsheets/d/${id}/edit?gid=123`),id);
  assert.equal(sheetId(`https://example.com/spreadsheets/d/${id}/edit`),null);
});
