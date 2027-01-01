const clean = v => String(v ?? '').normalize('NFKC').trim();
const nameKey = v => clean(v).replace(/\s+/gu,'');
export const iso = (y,m,d) => `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const get = (rows,r,c) => clean(rows[r]?.[c]);
const day = v => Number(clean(v).match(/^(\d{1,2})(?:日|\([日月火水木金土](?:曜(?:日)?)?\))?$/)?.[1] || 0);
const weekdays = /^[日月火水木金土](?:曜日)?$/;
export function tsv(text) {
  const rows=[]; let row=[], cell='', quoted=false;
  text=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(c==='"' && quoted && text[i+1]==='"') {cell+='"';i++;}
    else if(c==='"' && (quoted || !cell)) quoted=!quoted;
    else if(!quoted && c==='\t') {row.push(cell);cell='';}
    else if(!quoted && c==='\n') {rows.push([...row,cell]);row=[];cell='';}
    else cell+=c;
  }
  if(quoted) throw Error('引用符が閉じていません。表をセルの範囲ごとコピーし直してください。');
  if(row.length || cell) rows.push([...row,cell]);
  return rows;
}
export function clock(value) {
  const m=clean(value).match(/^(翌(?:日)?)?\s*(\d{1,2}):(\d{2})(?::00)?$/);
  if(!m || +m[2]>47 || +m[3]>59 || (m[1] && +m[2]>23)) return null;
  return (+m[2]+(m[1]?24:0))*60 + +m[3];
}
function interval(a,b) {
  const start=clock(a); let end=clock(b);
  if(start===null || end===null) return null;
  if(end<start && end<1440) end+=1440;
  return end>start && end-start<=1440 ? {start,end} : null;
}
const off = /^(?:休(?:み|暇)?|公休|有休|希望休|欠勤|[×✕―ー-])$/;
const label = /^(?:共有事項|氏名|名前|出勤|退勤|合計|人数|合計人数|[ABC]勤|清掃員|アルバイト|責任者)$/;
export function parseSheet(rows, layout, supplied='') {
  const yi=rows.findIndex((r,i)=>get(rows,i,0)==='年');
  const mi=rows.findIndex((r,i)=>get(rows,i,0)==='月');
  const fallback=supplied.match(/^(\d{4})-(\d{2})$/);
  const y=+get(rows,yi,1) || +(fallback?.[1] || 0);
  const m=+get(rows,mi,1) || +(fallback?.[2] || 0);
  if(y<1900 || y>9999 || m<1 || m>12) throw Error('年・月の行を含めてコピーするか、対象月を入力してください。');
  const last=new Date(Date.UTC(y,m,0)).getUTCDate();
  const first=layout==='abc'?1:3, step=layout==='abc'?1:2;
  const days=new Set(), shifts=[]; let skipped=0, active=[];
  const skipRows=new Set();
  for(let r=0;r<rows.length;r++) {
    const dates=[];
    for(let c=first;c<rows[r].length;c+=step) {
      const d=day(rows[r][c]);
      if(d && d<=last) dates.push([c,iso(y,m,d)]);
    }
    if(dates.length>=2 && dates.every((v,i)=>!i || +v[1].slice(-2)===+dates[i-1][1].slice(-2)+1)) {
      active=dates; for(const [,date] of dates) days.add(date);
      if(dates.some(([c])=>weekdays.test(get(rows,r+1,c)))) skipRows.add(r+1);
      continue;
    }
    if(!active.length || skipRows.has(r)) continue;
    if(layout==='abc') {
      for(const [c,date] of active) {
        const value=get(rows,r,c);
        const parts=value.match(/^((?:翌(?:日)?)?\s*\d{1,2}:\d{2}(?::\d{2})?)\s*[-~〜～–—−]\s*((?:翌(?:日)?)?\s*\d{1,2}:\d{2}(?::\d{2})?)$/);
        if(!parts) {if(/^\d{1,2}:\d{2}/.test(value)) skipped++;continue;}
        const name=get(rows,r-1,c), times=interval(parts[1],parts[2]);
        if(!name || !times || label.test(name) || weekdays.test(name) || /\d/.test(name)) {skipped++;continue;}
        shifts.push({date,name,...times});
      }
    } else {
      const name=get(rows,r,2);
      if(!name || label.test(name)) continue;
      for(const [c,date] of active) {
        const a=get(rows,r,c), b=get(rows,r,c+1);
        if((!a || off.test(a)) && (!b || off.test(b))) continue;
        const times=interval(a,b);
        if(!times) {skipped++;continue;}
        shifts.push({date,name,...times});
      }
    }
  }
  if(!days.size) throw Error('日付の見出しを認識できません。シートの種類と、左端をA列からコピーしたか確認してください。');
  return {layout,month:iso(y,m,1).slice(0,7),anchor:[...days][0],days:[...days],shifts,skipped};
}
export function combine(sources) {
  const exact=new Map(), pair=new Set(), abcOnly=new Set(); let conflicts=0;
  for(const s of [...sources].sort((a,b)=>Number(a.layout==='abc')-Number(b.layout==='abc'))) {
    for(const shift of s.shifts) {
      const who=nameKey(shift.name), person=`${shift.date}|${who}`;
      const key=`${person}|${shift.start}|${shift.end}`;
      if(exact.has(key)) continue;
      if(s.layout==='abc' && pair.has(person)) {conflicts++; continue;}
      if(s.layout==='abc' && abcOnly.has(person)) {conflicts++;continue;}
      if(s.layout==='abc') abcOnly.add(person);else pair.add(person);
      exact.set(key,{...shift,who});
    }
  }
  return {shifts:[...exact.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.name.localeCompare(b.name,'ja')),conflicts};
}
function nightBetween(start,end) {
  let result=0;
  for(let d=-1;d<=2;d++) result+=Math.max(0,Math.min(end,d*1440+1740)-Math.max(start,d*1440+1320));
  return result;
}
export function hours({start,end}) {
  const span=end-start;
  const rest=span>480?60:span>360?45:0;
  const restStart=start+Math.floor((span-rest)/2);
  return {work:span-rest, rest, night:nightBetween(start,end)-nightBetween(restStart,restStart+rest)};
}
export function totals(shifts, rate=0) {
  const t={work:0,rest:0,night:0,pay:0};
  for(const s of shifts) {const h=hours(s);t.work+=h.work;t.rest+=h.rest;t.night+=h.night;}
  t.pay=Math.round(rate*(t.work*4+t.night)/240);
  return t;
}
