export const sheetScope='https://www.googleapis.com/auth/spreadsheets.readonly';
export const tabNames=['シフト表','ABC勤シフト表'];
export const refreshPeriod=300000;
const datedTab=/^(0?[1-9]|1[0-2])\.(1|16)$/;
export function sheetId(value){
  const raw=String(value).trim();
  if(/^[\w-]{20,}$/.test(raw))return raw;
  try{const u=new URL(raw);if(u.origin==='https://docs.google.com')return u.pathname.match(/^\/spreadsheets\/d\/([\w-]{20,})(?:\/|$)/)?.[1]||null;}catch{}
  return null;
}
export async function getLiveSources(id, token, parse, fetcher=fetch, signal){
  if(!/^[\w-]{20,}$/.test(id))throw Error('スプレッドシートの識別子が不正です。');
  const base=`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}`;
  async function ask(path,params){
    const r=await fetcher(`${base}${path}?${params}`,{headers:{Authorization:`Bearer ${token}`},method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal});
    if(!r.ok){const notes={401:'Google接続の期限が切れました。再接続してください。',403:'閲覧権限または Google Sheets API の設定を確認してください。',404:'スプレッドシートが見つからないか、閲覧権限がありません。',429:'読み取りが混み合っています。少し時間を置いてください。'};const e=new Error(notes[r.status]||`シフトを読み取れませんでした（${r.status}）。`);e.status=r.status;throw e;}
    return r.json();
  }
  const meta=await ask('',new URLSearchParams({fields:'sheets(properties(title,gridProperties(rowCount,columnCount)))'}));
  const grid=new Map((meta.sheets||[]).map(s=>[s.properties?.title,s.properties?.gridProperties]));
  const dates=[...grid.keys()].filter(name=>grid.get(name)&&datedTab.test(name)).sort((a,b)=>a.localeCompare(b,'ja',{numeric:true}));
  const names=[...tabNames.filter(t=>grid.get(t)),...dates];
  if(!names.length)throw Error('「シフト表」「ABC勤シフト表」または「月.1」「月.16」形式のタブが見つかりません。');
  async function read(names){
    const p=new URLSearchParams({valueRenderOption:'FORMATTED_VALUE',majorDimension:'ROWS'});
    for(const name of names){const g=grid.get(name), n=Math.min(59,Math.max(1,g.columnCount||59))-1;const end=(n>=26?String.fromCharCode(64+Math.floor(n/26)):'')+String.fromCharCode(65+n%26);p.append('ranges',`'${name.replace(/'/g,"''")}'!A1:${end}${Math.min(g.rowCount||300,300)}`);}
    const r=await ask('/values:batchGet',p);
    if(!Array.isArray(r.valueRanges)||r.valueRanges.length!==names.length)throw Error('シートの読み取り結果が揃っていません。');
    return r.valueRanges.map(s=>s.values||[]);
  }
  const valuesByName=new Map();
  for(let i=0;i<names.length;i+=12){const chunk=names.slice(i,i+12),rows=await read(chunk);chunk.forEach((name,j)=>valuesByName.set(name,rows[j]));}
  const warnings=[], baseSources=[], datedSources=[];
  for(const [i,name] of tabNames.entries()){
    if(!valuesByName.has(name))continue;
    try{baseSources.push({...parse(valuesByName.get(name),i===0?'main':'abc',baseSources[0]?.month||''),title:name});}
    catch(e){warnings.push(`「${name}」: ${e.message}`);}
  }
  const years=new Set(baseSources.map(s=>s.month.slice(0,4))), baseYear=years.size===1?[...years][0]:'';
  const occupied=new Set();
  for(const name of dates){
    const [,rawMonth,from]=name.match(datedTab), m=rawMonth.padStart(2,'0'), lo=Number(from), hi=lo===1?15:31;
    const rows=valuesByName.get(name);
    if(!rows.some(r=>r.some(v=>String(v??'').trim())))continue;
    try{
      const s=parse(rows,'main',baseYear?`${baseYear}-${m}`:'');
      if(s.month.slice(5)!==m)throw Error('タブ名と表内の月が一致しません。');
      const inPeriod=d=>Number(d.slice(-2))>=lo&&Number(d.slice(-2))<=hi;
      const days=s.days.filter(inPeriod);
      if(!days.length)throw Error('タブ名に対応する日付の見出しがありません。');
      const block=`${s.month}.${from}`;
      if(occupied.has(block))throw Error('同じ年・月・前後半のタブがすでにあります。');
      occupied.add(block);
      // Flag unreadable cells even though the dated tab remains authoritative.
      if(s.skipped)warnings.push(`「${name}」: 読み取れない勤務欄が${s.skipped}件あります。`);
      datedSources.push({...s,title:name,days,anchor:days[0],shifts:s.shifts.filter(shift=>inPeriod(shift.date))});
    }catch(e){warnings.push(`「${name}」: ${e.message}`);}
  }
  const covered=new Set(datedSources.flatMap(s=>s.days));
  const sources=[...baseSources.map(s=>({...s,days:s.days.filter(d=>!covered.has(d)),shifts:s.shifts.filter(shift=>!covered.has(shift.date))})).filter(s=>s.days.length),...datedSources];
  if(!sources.length)throw Error(warnings.join(' ')||'勤務日を含むタブがありません。');
  return {sources,warnings,datedTabs:datedSources.map(s=>s.title)};
}
