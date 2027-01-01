import test from 'node:test';
import assert from 'node:assert/strict';
import {tsv,parseSheet,clock,combine,hours,totals} from './shift-core.mjs';

test('strict break thresholds (6h / 8h)',()=>{
  for(const [elapsed,rest] of [[360,0],[361,45],[480,45],[481,60]]) assert.deepEqual(hours({start:600,end:600+elapsed}),{work:elapsed-rest,rest,night:0});
});
test('minute overlap and break deducted from the correct time band',()=>{
  assert.deepEqual(hours({start:1200,end:1800}),{work:540,rest:60,night:360});
  assert.deepEqual(hours({start:540,end:1380}),{work:780,rest:60,night:60});
  assert.equal(hours({start:1319,end:1321}).night,1);
  assert.equal(hours({start:299,end:301}).night,1);
  assert.equal(hours({start:1320,end:1740}).night,375);
  assert.equal(totals([{start:1200,end:1800}],1200).pay,12600);
});
test('extended and wrapped overnight clocks',()=>{
  assert.equal(clock('30:00:00'),1800);assert.equal(clock('翌05:00'),1740);assert.equal(clock('２２：３０'),1350);assert.equal(clock('22:61'),null);
  const a=parseSheet([['','','','16(土)','','17(日)'],['','','見本 乙','23:00','5:00','8:00','12:00']], 'main','2027-01');
  assert.equal(a.shifts[0].end,1740);
});
test('actual sheet shapes, quoted line breaks, repeated sections, same-name deduplication',()=>{
  const main=tsv('年\t2027\n月\t1\n開始日\t1\n責任者\t\t共有事項\t1\t\t2\n\t\t\t金\t\t土\n\t\t見本 甲\t20:00\t30:00\n清掃員\t\t共有事項\t1\t\t2\n\t\t\t金\t\t土\n\t\t見本 乙\t8:00\t12:00');
  const abc=tsv('年\t2027\n月\t1\n開始日\t1\n2027年1月\t1\t2\n\t金\t土\n"A勤\n10:00〜18:00"\t見本甲\t見本 丙\n\t20:00-30:00\t23:00-翌05:00\n\t見本乙\n\t09:00-12:00');
  const a=parseSheet(main,'main'),b=parseSheet(abc,'abc');
  assert.equal(a.shifts.length,2);assert.equal(b.shifts.length,3);
  const all=combine([b,a]);assert.equal(all.shifts.length,3);assert.equal(all.shifts[0].name,'見本 乙');assert.equal(all.conflicts,1);
  assert.equal(b.shifts[1].end,1740);
});
