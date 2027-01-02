/* SOUL HUNT — simulated AI multiplayer practice (test server only).
 * These are explicitly simulated scrimmages, not live game-engine matches.
 */
(function(root){
 'use strict';
 if(root.__SH_AI_SIM_MULTIPLAYER_V1)return;
 root.__SH_AI_SIM_MULTIPLAYER_V1=true;
 const api=()=>root.SoulHuntAIAccounts;
 const names={itako:'イタコ',gambler:'ギャンブラー',doctor:'医師',mercenary:'傭兵',traveler:'旅行者',helper:'助手',magician:'マジシャン',collector:'収集家',offense:'オフェンス',farmer:'農家',dopagagi:'ドパガキ',knight:'騎士',prisoner:'囚人',flab:'フラバルー',ivy:'アイヴィ',idora:'イドーラ',marie:'マリー',nurse:'ナース',judge:'ジャッジメント'};
 const survivors=Object.keys(names).slice(0,13),hunters=Object.keys(names).slice(13);
 const now=()=>Date.now(),rand=(a,b)=>a+Math.random()*(b-a),clamp=n=>Math.max(0,Math.min(1,Number(n)||0));
 let running=false,timer=null,completed=0,lastMatch=null;
 const memory=a=>{a.behaviorMemory=a.behaviorMemory||{};const m=a.behaviorMemory.simulatedMultiplayer||(a.behaviorMemory.simulatedMultiplayer={matches:0,wins:0,losses:0,draws:0,characters:{survivor:{},hunter:{}},events:[],lastPlayedAt:0});return m;};
 const charMemory=(a,role,id)=>{const m=memory(a);return m.characters[role][id]||(m.characters[role][id]={matches:0,wins:0,losses:0,rescues:0,decodes:0,chaseWins:0,skillUses:0,stuckEvents:0,score:50});};
 function chooseChar(a,role){
  const pool=role==='hunter'?hunters:survivors,eq=role==='hunter'?a.equipped?.hunterCharacter:a.equipped?.survivorCharacter;
  const mastery=a.mastery?.[role]||{},traits=a.traits||{};
  return pool.map(id=>{const fit=Number(mastery[id])||0, pref=(id===eq?12:0), skill=clamp(traits.skillUse)*8,roleFit=clamp(traits.efficiency)*5;return {id,score:pref+fit+skill+roleFit+rand(0,8)};}).sort((x,y)=>y.score-x.score)[0].id;
 }
 function selectRoster(){
  const accounts=api()?.accounts||[];if(accounts.length<5)return null;
  const shuffled=accounts.slice().sort(()=>Math.random()-.5);
  const hunterAccount=shuffled.find(a=>a.mainRole==='hunter'||a.mainRole==='flex')||shuffled[0];
  const team=shuffled.filter(a=>a!==hunterAccount).slice(0,4);
  return {hunter:{account:hunterAccount,character:chooseChar(hunterAccount,'hunter')},survivors:team.map(account=>({account,character:chooseChar(account,'survivor')}))};
 }
 function actionScore(entry,role){
  const t=entry.account.traits||{},m=entry.account.mastery?.[role]?.[entry.character]||0;
  return 30+clamp(t.teamwork)*9+clamp(t.efficiency)*8+clamp(t.prediction)*8+clamp(t.skillUse)*7+clamp(t.rescueSense)*6+Math.min(15,Number(m)||0)+rand(-8,8);
 }
 function playOne(){
  const roster=selectRoster();if(!roster)return null;
  const h=roster.hunter,sv=roster.survivors;
  const hunterScore=actionScore(h,'hunter'),survivorScores=sv.map(x=>actionScore(x,'survivor'));
  const teamScore=survivorScores.reduce((a,b)=>a+b,0)/4+rand(-6,6);
  const gap=teamScore-hunterScore;
  const winner=gap>9?'survivors':gap< -9?'hunter':'draw';
  const rescueCount=Math.max(0,Math.min(4,Math.round(rand(0,2.8)+sv.filter(x=>clamp(x.account.traits?.rescueSense)>.65).length*.35)));
  const decodeCount=Math.max(0,Math.min(5,Math.round(rand(1,4)+sv.filter(x=>clamp(x.account.traits?.efficiency)>.65).length*.2)));
  const chaseWins=Math.max(0,Math.min(4,Math.round(rand(0,2.5)+clamp(h.account.traits?.aggression)*1.2)));
  const stuck=Math.random()<.13?1:0;
  const events=[
   {type:'matchmaking',detail:'AIハンター1体・AIサバイバー4体を編成'},
   {type:'character_pick',detail:'性格・得意傾向・練習経験をもとにキャラクター選択'},
   {type:'tactical_resolution',detail:'救助 '+rescueCount+'回相当 / 解読進行 '+decodeCount+'段階相当 / チェイス結果 '+chaseWins},
   {type:'match_result',detail:winner==='draw'?'引き分け':winner==='hunter'?'ハンター側の模擬勝利':'サバイバー側の模擬勝利'}
  ];
  const all=[{...h,role:'hunter'},...sv.map(x=>({...x,role:'survivor'}))];
  for(const e of all){
   const m=memory(e.account),cm=charMemory(e.account,e.role,e.character),won=winner===e.role||(winner==='survivors'&&e.role==='survivor');
   m.matches++;if(winner==='draw')m.draws++;else if(won)m.wins++;else m.losses++;
   cm.matches++;if(won)cm.wins++;else if(winner!=='draw')cm.losses++;
   if(e.role==='survivor'){cm.rescues+=Math.round(rescueCount/4);cm.decodes+=Math.round(decodeCount/4);cm.stuckEvents+=stuck;}
   else{cm.chaseWins+=chaseWins;cm.skillUses+=Math.round(rand(1,4));}
   cm.score=Math.round(Math.max(0,Math.min(100,50+(cm.wins/Math.max(1,cm.matches)-.5)*50)));
   m.lastPlayedAt=now();m.events.push({at:now(),role:e.role,character:e.character,result:winner,won});
   if(m.events.length>30)m.events.splice(0,m.events.length-30);
  }
  api()?.save?.();
  const record={id:'sim-'+now(),at:now(),winner,hunter:{name:h.account.name,character:h.character},survivors:sv.map(x=>({name:x.account.name,character:x.character})),events};
  lastMatch=record;completed++;root.dispatchEvent(new CustomEvent('sh-ai-sim-match',{detail:record}));return record;
 }
 function start(){if(running)return;running=true;tick();timer=setInterval(tick,25000);render();}
 function tick(){if(!running)return;try{playOne();render();}catch(e){console.error('[SH AI simulated multiplayer]',e);}}
 function stop(){running=false;if(timer)clearInterval(timer);timer=null;render();}
 function summary(){
  const list=(api()?.accounts||[]).map(a=>({a,m:a.behaviorMemory?.simulatedMultiplayer})).filter(x=>x.m);
  const totals=list.reduce((o,x)=>{o.matches+=x.m.matches||0;o.wins+=x.m.wins||0;return o;},{matches:0,wins:0});
  const chars={};for(const {m} of list)for(const role of ['survivor','hunter'])for(const [id,v] of Object.entries(m.characters?.[role]||{})){const k=role+':'+id;const q=chars[k]||(chars[k]={role,id,matches:0,wins:0});q.matches+=v.matches||0;q.wins+=v.wins||0;}
  return {accounts:list.length,matches:totals.matches,wins:totals.wins,characters:Object.values(chars).sort((a,b)=>b.matches-a.matches),recent:lastMatch};
 }
 function render(){
  const p=root.document.getElementById('sh-ai-sim-panel');if(!p)return;
  const s=summary();
  p.querySelector('[data-status]').textContent=(running?'自動学習中':'停止中')+' ・ 今回のページで実行した模擬試合 '+completed+'回 ・ 保存済み参加AI '+s.accounts+'体';
  p.querySelector('[data-count]').textContent='累計模擬参加記録 '+s.matches+'件';
  p.querySelector('[data-last]').textContent=s.recent?'直近：'+(s.recent.winner==='draw'?'引き分け':s.recent.winner==='hunter'?'ハンター側':'サバイバー側')+' ／ '+names[s.recent.hunter.character]+' 対 '+s.recent.survivors.map(x=>names[x.character]).join('・'):'まだ模擬試合はありません';
  p.querySelector('[data-ranking]').innerHTML=s.characters.slice(0,16).map(x=>'<div class="sim-row">'+(x.role==='hunter'?'ハンター':'サバイバー')+'｜'+(names[x.id]||x.id)+'：'+x.matches+'参加・'+x.wins+'勝</div>').join('')||'試合データを収集中';
  p.querySelector('[data-toggle]').textContent=running?'自動学習を停止':'自動学習を開始';
 }
 function install(){
  if(!root.document||root.document.getElementById('sh-ai-sim-open'))return;
  const style=root.document.createElement('style');style.textContent='#sh-ai-sim-open{position:fixed;right:12px;top:120px;z-index:9988;background:#214c43;color:#fff;border:1px solid #ffffff66;border-radius:10px;padding:10px 13px;font-weight:800}#sh-ai-sim-panel{display:none;position:fixed;inset:0;z-index:10002;background:#09131df5;color:#fff;padding:14px;box-sizing:border-box;font:14px system-ui}#sh-ai-sim-panel .sim-inner{max-width:760px;height:100%;overflow:auto;margin:auto}#sh-ai-sim-panel button{position:static!important;display:inline-flex!important;min-width:130px;min-height:42px;align-items:center;justify-content:center;margin:8px 8px 8px 0;padding:9px 14px;border:1px solid #ffffff55;border-radius:9px;background:#244c48;color:white}#sh-ai-sim-panel .sim-card{padding:12px;margin:10px 0;background:#152638;border:1px solid #ffffff22;border-radius:10px}#sh-ai-sim-panel .sim-row{padding:5px;border-bottom:1px solid #ffffff18}';
  root.document.head.appendChild(style);
  const open=root.document.createElement('button');open.id='sh-ai-sim-open';open.textContent='AI擬似マルチ学習';root.document.body.appendChild(open);
  const panel=root.document.createElement('section');panel.id='sh-ai-sim-panel';panel.innerHTML='<div class="sim-inner"><header><b>AI擬似マルチモード</b><button data-close>閉じる</button></header><div class="sim-card"><div data-status></div><div data-count></div><div data-last></div><button data-toggle>自動学習を開始</button><button data-once>模擬試合を1回実行</button></div><div class="sim-card"><b>キャラクター別の模擬経験</b><div data-ranking></div></div><p>※これはゲーム画面・物理・実際の戦闘処理を動かすオンライン対戦ではありません。性格・キャラ傾向を使った模擬戦術評価であり、実戦績とは分けて保存します。</p></div>';
  root.document.body.appendChild(panel);open.onclick=()=>{panel.style.display='block';render();};panel.querySelector('[data-close]').onclick=()=>panel.style.display='none';panel.querySelector('[data-toggle]').onclick=()=>running?stop():start();panel.querySelector('[data-once]').onclick=()=>{playOne();render();};
  root.addEventListener('beforeunload',stop);render();
 }
 root.SoulHuntAISimulatedMultiplayer={version:1,start,stop,playOne,summary,isRunning:()=>running};
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})(window);
