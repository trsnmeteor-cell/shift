{
const settingsKey='shift-board-google-config-v1';
let config={}, access='', expiry=0, linkedID='', pending=null, generation=0, lastSuccess=0, lastAttempt=0, loading=false;
const stamp=new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'});
try{config=JSON.parse(localStorage.getItem(settingsKey)||'{}')||{};}catch{}
$('sheet-url').value=config.url||'';$('client-id').value=config.client||'';
const tell=(text,detail=text)=>{const suffix=lastSuccess?` ／ 最終取得 ${stamp.format(lastSuccess)}`:'';$('sync-state').textContent=text+suffix;$('sync-feedback').textContent=detail;};
const oauth=()=>globalThis.google?.accounts?.oauth2;
const trustedOrigin=()=>location.protocol==='https:'||(/^http:$/.test(location.protocol)&&['localhost','127.0.0.1'].includes(location.hostname));
function prepare(){
  if(loading||oauth()||!trustedOrigin())return;
  loading=true;const el=document.createElement('script');el.src='https://accounts.google.com/gsi/client';el.async=true;
  el.onload=()=>{loading=false;if(oauth()&&!access)$('sync-feedback').textContent='設定後に「Googleで接続」を押してください。';};
  el.onerror=()=>{loading=false;el.remove();$('sync-feedback').textContent='Googleの認証画面を準備できません。通信を確認してください。';};
  document.head.append(el);
}
$('settings').addEventListener('toggle',()=>{if($('settings').open){if(trustedOrigin())prepare();else $('sync-feedback').textContent='Google連携は公開先のHTTPSページ、または承認したlocalhostで利用できます。';}});
function end(erase){
  generation++;pending?.abort();pending=null;access='';expiry=0;linkedID='';lastSuccess=0;lastAttempt=0;liveSources=null;$('disconnect').disabled=true;
  if(erase){try{localStorage.removeItem(settingsKey);}catch{}$('sheet-url').value='';$('client-id').value='';}
  tell('Google スプレッドシート未接続','接続を解除しました。連携で取得した勤務データは画面から消去しました。');render();
}
forgetLive=()=>end(true);
$('disconnect').onclick=()=>end(false);
function expired(){access='';expiry=0;tell('Googleの再接続が必要です','接続の期限が切れました。「Googleで接続」で再開してください。');}
async function refresh(manual=false){
  if(!access || Date.now()>=expiry){if(access)expired();if(manual) $('jump').click();return;}
  if(pending||(!manual&&Date.now()-lastAttempt<30000))return;
  if(navigator.onLine===false){tell('オフライン・自動更新を一時停止','再接続後に更新します。取得済みの内容はこの画面に残ります。');return;}
  const g=generation, controller=new AbortController();pending=controller;lastAttempt=Date.now();
  const timeout=setTimeout(()=>controller.abort(),20000);
  tell('スプレッドシートを取得中…');
  try{
    const {sources:batch,warnings,datedTabs}=await getLiveSources(linkedID,access,parseSheet,fetch,controller.signal);
    if(g!==generation)return;
    const first=!liveSources;liveSources=batch;lastSuccess=Date.now();
    if(first){demo=false;save();const dates=batch.flatMap(s=>s.days);chooseDate(dates.includes(tokyo())?tokyo():batch[0].anchor);}else render();
    const detail=`取得完了${datedTabs.length?`。日付名のタブ ${datedTabs.length}件（${datedTabs.join('、')}）を取り込みました`:''}。表示中は5分おきに自動更新します。`;
    tell(warnings.length?`連携中・確認が必要な項目 ${warnings.length}件`:'Google スプレッドシートと連携中',`${detail}${warnings.length?` ${warnings.join(' ')}`:''}`);
  }catch(e){if(g===generation){if(e.status===401)expired();else tell('更新できませんでした',e.name==='AbortError'?'読み取りが時間内に完了しませんでした。「今すぐ更新」で再試行できます。':`${e.message} 「今すぐ更新」で再試行できます。`);}}
  finally{clearTimeout(timeout);if(g===generation)pending=null;}
}
$('connect').onclick=()=>{
  if(!trustedOrigin()){tell('公開先で接続してください','Google連携には承認済みのHTTPSページ、またはlocalhostが必要です。');return;}
  const url=$('sheet-url').value.trim(), client=$('client-id').value.trim(), id=sheetId(url);
  if(!id || !/^[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(client)){tell('連携設定を確認してください','スプレッドシートのURLとGoogle OAuthクライアントIDを入力してください。');return;}
  if(!oauth()){prepare();tell('Google接続を準備中','認証画面の準備後に、もう一度「Googleで接続」を押してください。');return;}
  end(false);const g=generation;$('disconnect').disabled=false;
  tell('Googleの許可を確認中…');
  try{oauth().initTokenClient({client_id:client,scope:sheetScope,include_granted_scopes:false,
    callback:response=>{
      if(g!==generation)return;
      if(response?.error||!response?.access_token||!oauth().hasGrantedAllScopes(response,sheetScope)){end(false);tell('Googleの許可を確認できません','読み取り権限に同意して再接続してください。');return;}
      access=response.access_token;expiry=Date.now()+Math.max(1,Number(response.expires_in)||1)*1000;linkedID=id;
      try{localStorage.setItem(settingsKey,JSON.stringify({url,client}));}catch{}
      void refresh(true);
    },error_callback:()=>{if(g===generation){end(false);tell('Google接続を完了できませんでした','ポップアップを許可し、もう一度接続してください。');}}
  }).requestAccessToken({prompt:'select_account'});}catch{end(false);tell('Google接続を開始できません','クライアントIDと承認済みの生成元を確認してください。');}
};
$('sync-now').onclick=()=>void refresh(true);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&access)void refresh();});
window.addEventListener('online',()=>{if(!document.hidden&&access)void refresh(true);});
window.addEventListener('offline',()=>{if(access)tell('オフライン・自動更新を一時停止');});
setInterval(()=>{if(!document.hidden&&access)void refresh();},refreshPeriod);
}
