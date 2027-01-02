(function(root){
'use strict';
if(root.__SH_AI_CHARACTER_INSIGHTS_V1)return;
root.__SH_AI_CHARACTER_INSIGHTS_V1=true;
const names={itako:'イタコ',gambler:'ギャンブラー',doctor:'医師',mercenary:'傭兵',traveler:'旅行者',helper:'助手',magician:'マジシャン',collector:'収集家',offense:'オフェンス',farmer:'農家',dopagagi:'ドパガキ',knight:'騎士',prisoner:'囚人',flab:'フラバルー',ivy:'アイヴィ',idora:'イドーラ',marie:'マリー',nurse:'ナース',judge:'ジャッジメント'};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const api=()=>root.SoulHuntAIAccounts;
const accounts=()=>api()?.accounts||[];
const charMem=(a,role,id)=>{a.behaviorMemory=a.behaviorMemory||{};a.behaviorMemory.characters=a.behaviorMemory.characters||{};a.behaviorMemory.characters[role]=a.behaviorMemory.characters[role]||{};return a.behaviorMemory.characters[role][id]||(a.behaviorMemory.characters[role][id]={});};
const stat=(m,k)=>Math.max(0,Number(m?.[k])||0);
function evaluate(m){
 const matches=stat(m,'matches'),wins=stat(m,'wins'),losses=stat(m,'losses');
 const winRate=matches?(wins/matches):null,confidence=Math.min(1,matches/12);
 const rescue=stat(m,'rescueAttempts'),rescueRate=rescue?stat(m,'rescueSuccesses')/rescue:null;
 const decode=stat(m,'decodeCompleted'),interrupt=stat(m,'decodeInterruptions');
 const chase=stat(m,'chaseDowns'),stuck=stat(m,'stuckEvents');
 const issues=[];
 if(matches>=4&&winRate!==null&&winRate<.35)issues.push('勝率が低め：編成・立ち回り・性能相性を再確認');
 if(rescue>=4&&rescueRate!==null&&rescueRate<.4)issues.push('救助成功率が低め：救助判断や接近経路を改善');
 if(decode>=2&&interrupt>decode*1.4)issues.push('解読中断が多い：暗号機選択・危険察知を改善');
 if(stuck>=3)issues.push('移動停滞が発生：経路探索を改善');
 const score=matches?Math.round(50+((winRate??.5)-.5)*60*confidence):50;
 const strengths=[];
 if(rescueRate!==null&&rescue>=3&&rescueRate>=.7)strengths.push('救助成功率が高い');
 if(decode>=3&&interrupt<=Math.max(1,decode*.5))strengths.push('解読を安定して完了');
 if(chase>=3)strengths.push('チェイス中のダウン獲得実績');
 if(matches>=5&&winRate>=.58)strengths.push('勝率が高め');
 return {matches,wins,losses,winRate,confidence,score:Math.max(0,Math.min(100,score)),issues,strengths,rescueRate,decode,interrupt,chase,stuck};
}
function allCharacterRows(){
 const map=new Map();
 for(const a of accounts())for(const role of ['survivor','hunter']){
  const all=a.behaviorMemory?.characters?.[role]||{};
  for(const [id,m] of Object.entries(all)){
   const key=role+':'+id,old=map.get(key)||{role,id,matches:0,wins:0,losses:0,rescueAttempts:0,rescueSuccesses:0,decodeCompleted:0,decodeInterruptions:0,chaseDowns:0,stuckEvents:0,users:0};
   old.matches+=stat(m,'matches');old.wins+=stat(m,'wins');old.losses+=stat(m,'losses');old.rescueAttempts+=stat(m,'rescueAttempts');old.rescueSuccesses+=stat(m,'rescueSuccesses');old.decodeCompleted+=stat(m,'decodeCompleted');old.decodeInterruptions+=stat(m,'decodeInterruptions');old.chaseDowns+=stat(m,'chaseDowns');old.stuckEvents+=stat(m,'stuckEvents');old.users++;map.set(key,old);
  }
 }
 return [...map.values()].map(m=>({...m,...evaluate(m)})).sort((a,b)=>b.score-a.score);
}
const oldRecord=api()?.recordMatch;
if(api()&&typeof oldRecord==='function'&&!oldRecord.__shInsightWrapped){
 const wrapped=function(result){
  const roster=api().getActive?.()||[];
  for(const e of roster){
   const role=e.role,id=role==='hunter'?(e.account?.equipped?.hunterCharacter||root.__shAIHunterCharacter||'ivy'):(e.entity?.role||e.account?.equipped?.survivorCharacter||'itako');
   const m=charMem(e.account,role,id),winner=result?.winner==='survivors'?'survivor':result?.winner;
   m.matches=stat(m,'matches')+1;
   if(winner===role)m.wins=stat(m,'wins')+1;else if(winner!=='draw')m.losses=stat(m,'losses')+1;
   m.lastResult=winner;m.lastPlayedAt=Date.now();
   const tactical=root.SoulHuntAITacticalLearning?.reportFor?.(e.account,role)?.counters||{};
   for(const k of ['rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns','decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted','healsCompleted','stuckEvents','skillUses'])m[k]=Math.max(stat(m,k),stat(tactical,k));
   m.opponents=m.opponents||{};
   const opponent=role==='survivor'?(root.hunterVisual||'unknown'):'survivor_team';
   const o=m.opponents[opponent]||(m.opponents[opponent]={matches:0,wins:0});
   o.matches++;if(winner===role)o.wins++;
  }
  const out=oldRecord.apply(this,arguments);api().save?.();return out;
 };
 wrapped.__shInsightWrapped=true;api().recordMatch=wrapped;
}
let lastResultRef=null;
const previousUpdate=typeof root.update==='function'?root.update:null;
if(previousUpdate&&!previousUpdate.__shInsightsWrapped){
 const wrappedUpdate=function(){
  const out=previousUpdate.apply(this,arguments),result=root.__shMatchResult;
  if(result&&result!==lastResultRef){
   lastResultRef=result;
   const roster=api()?.getActive?.()||[];
   for(const e of roster){
    const role=e.role,id=role==='hunter'?(e.account?.equipped?.hunterCharacter||root.__shAIHunterCharacter||'ivy'):(e.entity?.role||e.account?.equipped?.survivorCharacter||'itako');
    const m=charMem(e.account,role,id),winner=result.winner==='survivors'?'survivor':result.winner;
    m.matches=stat(m,'matches')+1;
    if(winner===role)m.wins=stat(m,'wins')+1;else if(winner!=='draw')m.losses=stat(m,'losses')+1;
    m.lastResult=winner;m.lastPlayedAt=Date.now();
    const tactical=root.SoulHuntAITacticalLearning?.reportFor?.(e.account,role)?.counters||{};
    for(const k of ['rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns','decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted','healsCompleted','stuckEvents','skillUses'])m[k]=Math.max(stat(m,k),stat(tactical,k));
    m.opponents=m.opponents||{};const opponent=role==='survivor'?(root.hunterVisual||'unknown'):'survivor_team';
    const o=m.opponents[opponent]||(m.opponents[opponent]={matches:0,wins:0});o.matches++;if(winner===role)o.wins++;
   }
   api()?.save?.();
  }
  return out;
 };
 wrappedUpdate.__shInsightsWrapped=true;root.update=wrappedUpdate;
}
function render(){
 const panel=root.document.getElementById('sh-ai-insights-panel');if(!panel)return;
 const rows=allCharacterRows(),total=rows.reduce((n,x)=>n+x.matches,0);
 const ranking=rows.filter(x=>x.matches>0).slice(0,30);
 const issues=[];
 for(const a of accounts())for(const role of ['survivor','hunter'])for(const [id,m] of Object.entries(a.behaviorMemory?.characters?.[role]||{})){
  const e=evaluate(m);for(const issue of e.issues)issues.push({name:a.name,id,role,char:id,issue,matches:e.matches});
 }
 const escHtml=esc;
 panel.querySelector('#sh-ai-insights-body').innerHTML='<div class="shai-tabs"><button data-tab="rank">キャラ評価</button><button data-tab="accounts">AI別の考え</button><button data-tab="issues">問題・改善点</button><button data-tab="report">問題を報告</button><button data-tab="sim">擬似マルチ学習</button></div><div class="shai-meta">集計試合数：'+total+' ／ 評価は実績から算出。試合数が少ない評価は参考値です。</div><div id="sh-ai-insights-content"></div>';
 const content=panel.querySelector('#sh-ai-insights-content');
 function show(tab){
  panel.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  if(tab==='rank')content.innerHTML=ranking.length?ranking.map((x,i)=>'<article><b>#'+(i+1)+' '+escHtml(names[x.id]||x.id)+'</b> <small>'+ (x.role==='survivor'?'サバイバー':'ハンター')+'</small><div class="meter"><i style="width:'+x.score+'%"></i></div><p>評価 '+x.score+'/100 ・ '+x.matches+'試合 ・ 勝率 '+(x.winRate===null?'データ不足':Math.round(x.winRate*100)+'%')+'</p><small>救助 '+x.rescueSuccesses+'/'+x.rescueAttempts+' ・ 解読完了 '+x.decodeCompleted+' ・ 中断 '+x.decodeInterruptions+' ・ チェイスダウン '+x.chaseDowns+'</small><p>'+(x.strengths.join(' / ')||'強みの判定には、もう少し試合データが必要です。')+'</p><p class="warn">'+(x.issues.join(' / ')||'明確な改善警告なし')+'</p></article>').join(''):'まだキャラクター別の試合記録がありません。AIが試合を重ねると評価が表示されます。';
  if(tab==='accounts')content.innerHTML=accounts().map(a=>{const arr=['survivor','hunter'].flatMap(role=>Object.entries(a.behaviorMemory?.characters?.[role]||{}).map(([id,m])=>({role,id,m,e:evaluate(m)}))).sort((x,y)=>y.e.score-x.e.score);return '<article><b>'+escHtml(a.name)+'</b><p>性格：'+escHtml(a.personality||'未設定')+' ・ 総試合 '+stat(a.stats,'matches')+'</p>'+(arr.length?arr.map(x=>'<p>'+ (x.role==='survivor'?'サバ':'ハンター')+'｜'+escHtml(names[x.id]||x.id)+'：評価 '+x.e.score+' / '+x.e.matches+'試合、勝率 '+(x.e.winRate===null?'不足':Math.round(x.e.winRate*100)+'%')+'<br><small>AIの判断根拠：'+(x.e.strengths.join('・')||'実績を収集中')+'。課題：'+(x.e.issues.join('・')||'データ不足または大きな警告なし')+'</small></p>').join(''):'<small>キャラクター別の記録はまだありません。</small>')+'</article>'}).join('');
  if(tab==='issues')content.innerHTML=issues.length?issues.map(x=>'<article><b>'+escHtml(x.name)+'｜'+escHtml(names[x.char]||x.char)+'</b><p>'+escHtml(x.issue)+'</p><small>'+x.matches+'試合の記録から検出</small></article>').join(''):'現時点で、記録データから検出された改善警告はありません。データ不足のキャラクターもあります。';
  if(tab==='sim'){const sim=root.SoulHuntAISimulatedMultiplayer,s=sim?.summary?.();const recent=s?.recent;const charRows=s?.characters||[];const phaseHtml=recent?.phases?.map(p=>'<p><b>'+escHtml(p.phase)+'</b>：'+escHtml(p.detail)+'</p>').join('')||'まだ模擬試合の記録がありません。';content.innerHTML='<article><b>擬似マルチ学習の集計</b><p>参加AI '+(s?.accounts||0)+'体／模擬試合 '+(s?.matches||0)+'件相当</p><p>ハンター側勝利 '+(s?.wins||0)+'・サバイバー側勝利 '+(s?.losses||0)+'・引分 '+(s?.draws||0)+'</p><small>実戦績とは完全に分離した記録です。ページを開いている間に自動進行します。</small></article><article><b>キャラクター評価（擬似マルチ）</b>'+(charRows.length?charRows.map(x=>'<p>'+(x.role==='hunter'?'ハンター':'サバイバー')+'｜'+escHtml(names[x.id]||x.id)+'：'+x.matches+'試合・勝率 '+Math.round(x.winRate*100)+'%・勝 '+x.wins+'・敗 '+x.losses+'</p>').join(''):'<p>模擬試合データを収集中です。</p>')+'</article><article><b>直近の模擬試合</b><p>'+(recent?escHtml(recent.hunter.name)+'（'+escHtml(names[recent.hunter.character]||recent.hunter.character)+'／'+escHtml(recent.hunter.personality||'性格未設定')+'） 対 サバイバー4名':'記録なし')+'</p>'+phaseHtml+'</article><article><b>能力・性格の反映</b><p>性格特性（慎重さ・協調性・効率性・大胆さ・能力判断・救助判断・経路判断・攻撃性・忍耐力・予測力・心理戦・対応力）、キャラクター別の能力傾向、習熟度、過去の模擬成績を組み合わせて判定します。</p><p>キャラクター固有の能力傾向：'+(sim?'反映中':'シミュレーター未読込')+'</p></article>';}  if(tab==='report')content.innerHTML='<article><b>気づいた問題をAI学習データに追加</b><p>再現条件や、どのキャラクター・行動で起きたかを書くと改善調査に使えます。</p><select id="shai-report-type"><option>理不尽な挙動</option><option>キャラクター性能の問題</option><option>AIの判断ミス</option><option>強化が必要</option><option>弱体化が必要</option><option>その他</option></select><input id="shai-report-char" placeholder="キャラクター名（任意）"><textarea id="shai-report-text" placeholder="例：どの状況で、何が起きたか" rows="4"></textarea><button id="shai-report-send">AIの改善メモに保存</button><p id="shai-report-status"></p></article>';
  if(tab==='report')panel.querySelector('#shai-report-send').onclick=()=>{const body=panel.querySelector('#shai-report-text').value.trim();if(!body){panel.querySelector('#shai-report-status').textContent='内容を入力してください。';return;}const db=api();const a=db?.accounts?.[0];if(!a){return;}a.behaviorMemory=a.behaviorMemory||{};a.behaviorMemory.playerFeedback=Array.isArray(a.behaviorMemory.playerFeedback)?a.behaviorMemory.playerFeedback:[];a.behaviorMemory.playerFeedback.push({type:panel.querySelector('#shai-report-type').value,character:panel.querySelector('#shai-report-char').value.trim(),text:body,at:Date.now()});a.behaviorMemory.playerFeedback=a.behaviorMemory.playerFeedback.slice(-100);db.save?.();panel.querySelector('#shai-report-status').textContent='改善メモを保存しました。';};
 }
 panel.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>show(b.dataset.tab));show('rank');
}
const style=root.document.createElement('style');style.textContent='#sh-ai-insights-open{position:fixed;right:12px;top:72px;z-index:9990;background:#243b5c;color:#fff;border:1px solid #ffffff55;border-radius:12px;padding:11px 14px;font-weight:800}#sh-ai-insights-panel{display:none;position:fixed;inset:0;z-index:10001;background:#080d17f5;color:#f3f6fc;padding:12px;box-sizing:border-box;font:14px system-ui}#sh-ai-insights-panel .inner{max-width:900px;height:100%;margin:auto;display:flex;flex-direction:column;gap:9px}#sh-ai-insights-panel header{display:flex;align-items:center;gap:8px}#sh-ai-insights-panel header button{margin-left:auto}#sh-ai-insights-body{overflow:auto;min-height:0}#sh-ai-insights-panel button,#sh-ai-insights-panel select,#sh-ai-insights-panel input,#sh-ai-insights-panel textarea{background:#1a2a40;color:#fff;border:1px solid #ffffff40;border-radius:8px;padding:9px;box-sizing:border-box}#sh-ai-insights-panel input,#sh-ai-insights-panel textarea,#sh-ai-insights-panel select{width:100%;margin:5px 0}#sh-ai-insights-panel article{background:#142238;border:1px solid #ffffff22;border-radius:10px;padding:11px;margin:8px 0}#sh-ai-insights-panel p{margin:6px 0}#sh-ai-insights-panel small,.shai-meta{color:#b7c7db}#sh-ai-insights-panel .warn{color:#ffd18a}#sh-ai-insights-panel .shai-tabs{display:flex;gap:6px;flex-wrap:wrap;position:sticky;top:0;background:#080d17;padding:4px 0}#sh-ai-insights-panel .active{background:#42618d}#sh-ai-insights-panel .meter{height:7px;background:#34445a;border-radius:8px;overflow:hidden}#sh-ai-insights-panel .meter i{display:block;height:100%;background:#78b9ff}';
root.document.head.appendChild(style);
const open=root.document.createElement('button');open.id='sh-ai-insights-open';open.textContent='AIの学習・評価';root.document.body.appendChild(open);
const panel=root.document.createElement('section');panel.id='sh-ai-insights-panel';panel.innerHTML='<div class="inner"><header><b style="font-size:19px">AIの学習・キャラクター評価</b><button id="sh-ai-insights-close">閉じる</button></header><div id="sh-ai-insights-body"></div></div>';root.document.body.appendChild(panel);
open.onclick=()=>{panel.style.display='block';render();};panel.querySelector('#sh-ai-insights-close').onclick=()=>panel.style.display='none';
root.SoulHuntAIInsights={refresh:render,evaluate,allCharacterRows};
})(window);

/* Strong isolation from game-wide button positioning rules. */
(function(){const s=document.createElement('style');s.textContent=`body.soul-hunt-in-match #sh-ai-insights-open{display:none!important}#sh-ai-insights-panel .inner{width:min(100%,900px)!important;min-width:0!important;box-sizing:border-box!important}#sh-ai-insights-panel header{position:relative!important;display:block!important;min-height:54px!important;padding:4px 112px 12px 4px!important;box-sizing:border-box!important}#sh-ai-insights-panel header>b{display:block!important;position:static!important;max-width:100%!important;line-height:1.4!important}#sh-ai-insights-panel header button{position:absolute!important;top:4px!important;right:4px!important;left:auto!important;bottom:auto!important;transform:none!important;float:none!important;display:inline-flex!important;width:auto!important;min-width:88px!important;min-height:40px!important;margin:0!important;align-items:center!important;justify-content:center!important;z-index:2!important}#sh-ai-insights-panel #sh-ai-insights-body{display:block!important;width:100%!important;min-width:0!important;box-sizing:border-box!important}#sh-ai-insights-panel .shai-tabs{position:static!important;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:12px!important;align-items:stretch!important;justify-items:stretch!important;width:100%!important;padding:12px 4px!important;margin:0 0 10px!important;box-sizing:border-box!important;background:#080d17!important}#sh-ai-insights-panel .shai-tabs button,#sh-ai-insights-panel #sh-ai-insights-body button{position:relative!important;top:auto!important;right:auto!important;bottom:auto!important;left:auto!important;inset:auto!important;transform:none!important;float:none!important;display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;min-width:0!important;min-height:46px!important;height:auto!important;margin:0!important;padding:10px 12px!important;box-sizing:border-box!important;white-space:normal!important;text-align:center!important;line-height:1.35!important;z-index:1!important}#sh-ai-insights-panel #sh-ai-insights-content{display:block!important;position:static!important;width:100%!important;min-width:0!important;box-sizing:border-box!important;margin-top:8px!important}#sh-ai-insights-panel article{position:relative!important;box-sizing:border-box!important;overflow-wrap:anywhere!important}@media(max-width:600px){#sh-ai-insights-panel{padding:10px!important}#sh-ai-insights-panel header{padding-right:100px!important}#sh-ai-insights-panel header>b{font-size:16px!important}#sh-ai-insights-panel .shai-tabs{grid-template-columns:minmax(0,1fr)!important;gap:10px!important}}`;document.head.appendChild(s);})();
