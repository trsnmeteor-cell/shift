const $=id=>document.getElementById(id);
const key='shift-board-data-v1';
const samples=[{layout:'main',anchor:'2027-01-08',month:'2027-01',days:['2027-01-08','2027-01-09','2027-01-10'],skipped:0,shifts:[
  {date:'2027-01-08',name:'見本 あおい',start:600,end:1080}, {date:'2027-01-08',name:'見本 みどり',start:960,end:1470},
  {date:'2027-01-08',name:'見本 ひかり',start:1320,end:1800}, {date:'2027-01-09',name:'見本 あおい',start:1140,end:1800},
  {date:'2027-01-10',name:'見本 あおい',start:1080,end:1470}
]}];
let sources=[], demo=true, rate='';
try {const s=JSON.parse(localStorage.getItem(key)||'null');if(s&&Array.isArray(s.sources)){sources=s.sources;demo=!!s.demo;rate=s.rate||'';}}catch{}
let liveSources=null, forgetLive=()=>{};
const current=()=>demo?samples:(liveSources||sources);
function save(){try{localStorage.setItem(key,JSON.stringify({sources,demo,rate}));return true;}catch{return false;}}
function announce(text){$('feedback').textContent=text;}
const tokyo=()=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tokyo'}).format(new Date());
const inputDate=()=> $('date').value || tokyo();
const num=new Intl.NumberFormat('ja-JP');
const jpDay=new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'short',timeZone:'UTC'});
const dayTitle=v=>jpDay.format(new Date(`${v}T00:00:00Z`));
const dur=m=>`${Math.floor(m/60)}時間${m%60?`${m%60}分`:''}`;
const time=m=>(m>=1440?'翌':'')+String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function elt(tag,cls,text){const v=document.createElement(tag);v.className=cls;v.textContent=text;return v;}
function line(a,b,c,classes=['time','person','end']){const li=elt('li','row','');[a,b,c].forEach((v,i)=>li.append(elt('span',classes[i],v)));return li;}
const empty=s=>elt('li','empty',s);
function chooseDate(value){$('date').value=value;$('month').value=value.slice(0,7);render();}
function render(){
  const items=current(), {shifts,conflicts}=combine(items), days=new Set(items.flatMap(s=>s.days));
  $('sample').textContent=demo?'実データに戻す':'サンプルに切替';
  const date=inputDate(), month=$('month').value||date.slice(0,7), dayShifts=shifts.filter(s=>s.date===date);
  $('status').textContent=demo?'サンプルを表示中です。実際のシフトは「シート連携」から読み取れます。':items.length?`${liveSources?'連携データ':'手動取り込み'}・${shifts.length}件の勤務を表示中${conflicts?` ／ 時刻の異なる重複候補 ${conflicts}件を集計外` :''}${items.reduce((n,s)=>n+s.skipped,0)?` ／ 読み取れない勤務欄 ${items.reduce((n,s)=>n+s.skipped,0)}件を除外`:''}`:'勤務データは未取得です。「シート連携」から接続してください。';
  $('day-title').textContent=dayTitle(date);$('day-count').textContent=days.has(date)?`${dayShifts.length}件の勤務`:'未取り込み';
  $('day-list').replaceChildren(...(dayShifts.length?dayShifts.map(s=>line(time(s.start),s.name,`退勤 ${time(s.end)}`)):[empty(days.has(date)?'この日に登録された勤務はありません。':'この日のデータはまだ取り込まれていません。')]));
  const matching=shifts.filter(s=>s.date.startsWith(`${month}-`));
  const employees=new Map(matching.map(s=>[s.who,s.name])), select=$('employee'), old=select.value;
  select.replaceChildren(new Option('従業員を選択',''),...[...employees].sort((a,b)=>a[1].localeCompare(b[1],'ja')).map(([k,n])=>new Option(n,k)));
  select.value=employees.has(old)?old:'';
  const monthDays=[...days].filter(d=>d.startsWith(`${month}-`)).sort();
  const last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  $('coverage').textContent=monthDays.length?`取り込み済み：${monthDays.length} / ${last}日${monthDays.length<last?'。未取り込み日は集計に含みません。':'。'}`:'選択した月のデータはまだ取り込まれていません。';
  const own=matching.filter(s=>s.who===select.value), validRate=rate!==''&&Number.isInteger(Number(rate))&&Number(rate)>=0&&Number(rate)<=1000000, t=totals(own,validRate?Number(rate):0);
  $('work').textContent=own.length?dur(t.work):'—';$('night').textContent=own.length?dur(t.night):'—';
  $('rest').textContent=own.length?`休憩合計 ${dur(t.rest)}`:'';$('pay').textContent=own.length&&validRate?`${num.format(t.pay)}円`:'—';
  $('month-count').textContent=own.length?`${own.length}件`:'—';
  $('month-list').replaceChildren(...(own.length?own.map(s=>line(`${+s.date.slice(5,7)}/${+s.date.slice(8)}`,`${time(s.start)}–${time(s.end)}`,dur(hours(s).work))):[empty('従業員を選ぶと、勤務ごとの実働時間が表示されます。')]));
}
const tabs=[$('day-tab'),$('month-tab')];
function tab(i){tabs.forEach((el,n)=>{el.setAttribute('aria-selected',String(n===i));el.tabIndex=n===i?0:-1;$(n?'month-view':'day-view').hidden=n!==i;});}
tabs.forEach((el,i)=>{el.addEventListener('click',()=>tab(i));el.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?1:1-i;tab(next);tabs[next].focus();}});});
$('jump').onclick=()=>{$('settings').open=true;$('settings').scrollIntoView({block:'nearest'});$('sheet-url').focus();};
$('date').onchange=()=>chooseDate(inputDate());$('month').onchange=render;$('employee').onchange=render;
$('rate').value=rate;$('rate').oninput=()=>{rate=$('rate').value;save();render();};
function offset(n){const d=new Date(`${inputDate()}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+n);chooseDate(d.toISOString().slice(0,10));}
$('prev').onclick=()=>offset(-1);$('next').onclick=()=>offset(1);$('today').onclick=()=>chooseDate(tokyo());
$('import-month').value=tokyo().slice(0,7);
$('load').onclick=()=>{try{
  if(liveSources)throw Error('手動で取り込むには先にGoogle接続を解除してください。');
  const text=$('paste').value;if(text.length>2000000) throw Error('表が大きすぎます。月ごとに分けて貼り付けてください。');
  const source=parseSheet(tsv(text),$('layout').value,$('import-month').value);
  const same=s=>s.layout===source.layout&&s.anchor===source.anchor;
  const replaced=sources.some(same);
  sources=[...sources.filter(s=>!same(s)),source];demo=false;const saved=save();
  $('paste').value='';chooseDate(source.anchor);
  announce(`${source.days.length}日分・勤務${source.shifts.length}件を${replaced?'更新':'追加'}しました。${source.skipped?` 読み取れない欄が${source.skipped}件あります。`:''}${saved?'':' ブラウザーに保存できなかったため、画面を閉じると失われます。'}`);
}catch(e){announce(e.message);}};
$('sample').onclick=()=>{demo=!demo;save();chooseDate(demo?samples[0].anchor:(liveSources||sources)[0]?.anchor||tokyo());announce(demo?'サンプルに切り替えました。':'実データ表示に戻しました。');};
$('clear').onclick=()=>{if(!confirm('接続を解除し、この端末に保存したシフトと入力時給を消去しますか？'))return;forgetLive();sources=[];demo=false;rate='';$('rate').value='';$('paste').value='';try{localStorage.removeItem(key);}catch{}const saved=save();chooseDate(tokyo());announce(saved?'この端末の取り込み済みデータと入力時給を消去しました。':'ブラウザーの保存状態を確認できません。サイトデータを消去してください。');};
$('sample').textContent=demo?'実データに戻す':'サンプルに切替';
const initial=demo?samples[0].anchor:(current().some(s=>s.days.includes(tokyo()))?tokyo():current().at(-1)?.anchor||tokyo());
chooseDate(initial);
if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('./sw.js').catch(()=>{document.querySelector('.foot').textContent='オフライン用データを準備できませんでした。オンラインで再読み込みしてください。';});
