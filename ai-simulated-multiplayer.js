/* SOUL HUNT — character-aware simulated multiplayer practice (test server only). */
(function(root){
 'use strict';
 if(root.__SH_AI_SIM_MULTIPLAYER_V1)return;
 root.__SH_AI_SIM_MULTIPLAYER_V1=true;
 const api=()=>root.SoulHuntAIAccounts, accounts=()=>api()?.accounts||[];
 const names={itako:'イタコ',gambler:'ギャンブラー',doctor:'医師',mercenary:'傭兵',traveler:'旅行者',helper:'助手',magician:'マジシャン',collector:'収集家',offense:'オフェンス',farmer:'農家',dopagagi:'ドパガキ',knight:'騎士',prisoner:'囚人',flab:'フラバルー',ivy:'アイヴィ',idora:'イドーラ',marie:'マリー',nurse:'ナース',judge:'ジャッジメント'};
 const survivorProfiles={
  itako:{skill:.82,chase:.72,mobility:.72,support:.48,decode:.45,rescue:.42,complexity:.9,style:'能力連携・状況対応'},
  gambler:{skill:.86,chase:.75,mobility:.82,support:.35,decode:.35,rescue:.3,complexity:.82,style:'運用判断・チェイス'},
  doctor:{skill:.48,chase:.42,mobility:.38,support:.95,decode:.35,rescue:.82,complexity:.42,style:'治療・立て直し'},
  mercenary:{skill:.64,chase:.82,mobility:.72,support:.4,decode:.25,rescue:.98,complexity:.62,style:'救助・耐久チェイス'},
  traveler:{skill:.68,chase:.76,mobility:.88,support:.5,decode:.42,rescue:.35,complexity:.7,style:'移動・ルート構築'},
  helper:{skill:.52,chase:.42,mobility:.45,support:.92,decode:.48,rescue:.84,complexity:.48,style:'協力・支援'},
  magician:{skill:.82,chase:.9,mobility:.72,support:.3,decode:.32,rescue:.25,complexity:.82,style:'幻惑・チェイス'},
  collector:{skill:.5,chase:.38,mobility:.4,support:.32,decode:.98,rescue:.28,complexity:.38,style:'安定解読'},
  offense:{skill:.84,chase:.95,mobility:.92,support:.55,decode:.18,rescue:.38,complexity:.78,style:'妨害・救援チェイス'},
  farmer:{skill:.78,chase:.88,mobility:.76,support:.68,decode:.32,rescue:.38,complexity:.78,style:'エリア制圧・チェイス'},
  dopagagi:{skill:.55,chase:.3,mobility:.35,support:.28,decode:1,rescue:.18,complexity:.3,style:'高速解読'},
  knight:{skill:.94,chase:.88,mobility:.78,support:.72,decode:.2,rescue:.82,complexity:.96,style:'剣技・救助・連携'},
  prisoner:{skill:.72,chase:.38,mobility:.42,support:.52,decode:.98,rescue:.28,complexity:.62,style:'伝送・効率解読'}
 };
 const hunterProfiles={
  flab:{skill:.62,chase:.82,mobility:.55,control:.42,pressure:.82,complexity:.48,style:'追跡・継続圧力'},
  ivy:{skill:.9,chase:.86,mobility:.9,control:.84,pressure:.9,complexity:.92,style:'広域圧力・複数操作'},
  idora:{skill:.96,chase:.78,mobility:.94,control:.9,pressure:.92,complexity:1,style:'分離操作・複数信者'},
  marie:{skill:.86,chase:.72,mobility:.62,control:.94,pressure:.82,complexity:.84,style:'兵配置・広範囲制圧'},
  nurse:{skill:.98,chase:.98,mobility:1,control:.58,pressure:.88,complexity:1,style:'高速移動・連続ブリンク'},
  judge:{skill:1,chase:.9,mobility:.48,control:.96,pressure:.92,complexity:1,style:'照準・長射程ビーム'}
 };
 const traitLabels={caution:'慎重さ',teamwork:'協調性',efficiency:'効率性',boldness:'大胆さ',skillUse:'能力判断',rescueSense:'救助判断',routeSense:'経路判断',aggression:'攻撃性',patience:'忍耐力',prediction:'予測力',mindGame:'心理戦',adaptability:'対応力'};
 const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,Number(n)||0)),rand=(a,b)=>a+Math.random()*(b-a),now=()=>Date.now();
 let running=false,timer=null,completed=0,lastMatch=null;
 const mem=a=>{a.behaviorMemory=a.behaviorMemory||{};return a.behaviorMemory.simulatedMultiplayer||(a.behaviorMemory.simulatedMultiplayer={matches:0,wins:0,losses:0,draws:0,characters:{survivor:{},hunter:{}},events:[],history:[],lastPlayedAt:0});};
 const charMem=(a,r,id)=>{const m=mem(a);return m.characters[r][id]||(m.characters[r][id]={matches:0,wins:0,losses:0,score:50,rescues:0,decodeProgress:0,chaseWins:0,skillUses:0,errors:0,escapes:0,eliminations:0});};
 function fit(a,r,id){const t=a.traits||{},p=(r==='hunter'?hunterProfiles:survivorProfiles)[id]||{};const pairs=r==='hunter'?{skillUse:p.skill,aggression:p.pressure,prediction:p.control,patience:p.complexity,mindGame:p.control,adaptability:p.mobility}:{skillUse:p.skill,teamwork:p.support,efficiency:p.decode,rescueSense:p.rescue,routeSense:p.mobility,prediction:p.chase,mindGame:p.chase,adaptability:p.mobility};let n=0,w=0;for(const [k,v] of Object.entries(pairs)){const weight=Math.max(.05,Number(v)||.1);n+=clamp(t[k]) * weight;w+=weight;}return w?n/w:.5;}
 function chooseChar(a,r){const p=r==='hunter'?hunterProfiles:survivorProfiles,owned=a.inventory?.characters?.[r]||[],eq=a.equipped?.[r==='hunter'?'hunterCharacter':'survivorCharacter'];let pool=Object.keys(p).filter(id=>!owned.length||owned.includes(id));if(!pool.length)pool=Object.keys(p);return pool.map(id=>{const cm=a.behaviorMemory?.simulatedMultiplayer?.characters?.[r]?.[id]||{},n=Number(cm.matches)||0,wr=n?(Number(cm.wins)||0)/n:.5,learn=Math.min(1,n/10);const mastery=Number(a.mastery?.[r]?.[id])||0;const equipped=id===eq?8:0;const spotlight=clamp(a.characterSpotlight?.[id])*2;return{id,score:fit(a,r,id)*16+wr*8*learn+Math.min(5,mastery*.15)+equipped+spotlight+rand(0,3)};}).sort((x,y)=>y.score-x.score)[0].id;}
 function rolePool(r){return accounts().filter(a=>{const pref=a.rolePreference?.[r];return a.mainRole===r||a.mainRole==='flex'||Number(pref||0)>.35;});}
 function roster(){const all=accounts();if(all.length<5)return null;const hpool=rolePool('hunter'),spool=rolePool('survivor');const shuffled=a=>a.slice().sort(()=>Math.random()-.5);const h=shuffled(hpool.length?hpool:all)[0];const s=shuffled(spool.filter(a=>a!==h).length?spool.filter(a=>a!==h):all.filter(a=>a!==h)).slice(0,4);if(s.length<4)return null;return{hunter:{account:h,character:chooseChar(h,'hunter')},survivors:s.map(a=>({account:a,character:chooseChar(a,'survivor')}))};}
 function score(entry,r){const a=entry.account,t=a.traits||{},p=(r==='hunter'?hunterProfiles:survivorProfiles)[entry.character]||{},cm=a.behaviorMemory?.simulatedMultiplayer?.characters?.[r]?.[entry.character]||{},m=Number(cm.matches)||0,learn=Math.min(1,m/8),win=m?(Number(cm.wins)||0)/m:.5;const personality=a.personality||'マイペース';const personalityBonus=personality==='救助優先'&&r==='survivor'?clamp(t.rescueSense)*5:personality==='読み合い重視'?clamp(t.prediction)*4:personality==='奇襲好き'&&r==='hunter'?clamp(t.aggression)*5:personality==='慎重派'?clamp(t.caution)*3:personality==='職人肌'?clamp(t.efficiency)*3:0;const ability=r==='hunter'?p.skill*clamp(t.skillUse)*9:p.skill*clamp(t.skillUse)*5;const tactical=r==='hunter'?(p.pressure*clamp(t.aggression)*5+p.control*clamp(t.prediction)*5):(p.decode*clamp(t.efficiency)*5+p.rescue*clamp(t.rescueSense)*4+p.chase*clamp(t.routeSense)*3);return 24+fit(a,r,entry.character)*18+ability+tactical+personalityBonus+Math.min(8,Number(a.mastery?.[r]?.[entry.character]||0)*.18)+(win-.5)*10*learn+rand(-5,5);}
 function playOne(){const r=roster();if(!r)return null;const h=r.hunter,sv=r.survivors,hp=hunterProfiles[h.character],hs=score(h,'hunter'),ss=sv.map(x=>score(x,'survivor'));const team=ss.reduce((x,y)=>x+y,0)/4+sv.reduce((n,x)=>n+clamp(x.account.traits?.teamwork)*1.8,0);const phases=[];const add=(phase,detail)=>phases.push({phase,detail});
  add('マッチング','ハンター1名・サバイバー4名を編成。役割適性とアカウント傾向を確認。');
  add('キャラ選択','性格・所持キャラ・能力相性・習熟度・過去の模擬成績から選択。');
  const decode=clamp((team-hs+55)/110)*5+rand(-.5,.5);const chase=clamp((hs-team+60)/120)*4+rand(-.4,.4);
  const rescuer=sv.slice().sort((a,b)=>clamp(b.account.traits?.rescueSense)-clamp(a.account.traits?.rescueSense))[0];const rescueChance=clamp(.22+clamp(rescuer.account.traits?.rescueSense)*.38+clamp(rescuer.account.traits?.teamwork)*.18+(rescuer.character==='mercenary'||rescuer.character==='knight'?.12:0)-clamp(h.account.traits?.prediction)*.22-hp.control*.12);
  const rescueAttempts=Math.random()<.78?1:0;const rescueSuccess=!!rescueAttempts&&Math.random()<rescueChance;
  const hunterSkill=Math.max(0,Math.round(hp.skill*clamp(h.account.traits?.skillUse)*rand(1,4)));
  const survivorSkill=sv.reduce((n,x)=>n+Math.max(0,Math.round(((survivorProfiles[x.character]||{}).skill||.4)*clamp(x.account.traits?.skillUse)*rand(1,3))),0);
  const errors=sv.reduce((n,x)=>n+(Math.random()<(.05+(1-clamp(x.account.traits?.patience))*.12)?1:0),0)+(Math.random()<(.05+(1-clamp(h.account.traits?.patience))*.1)?1:0);
  const decodeProgress=Math.round(clamp(decode/5)*100),chaseWins=Math.round(chase);
  add('序盤・解読','解読適性 '+sv.filter(x=>(survivorProfiles[x.character]?.decode||0)>.7).length+'名。チーム解読進行 '+decodeProgress+'%。');
  add('チェイス・索敵','ハンター '+(hp.style)+'。能力使用 '+hunterSkill+'回相当、チェイス優位 '+chaseWins+'段階。');
  add('救助判断',rescueAttempts?'救助担当 '+names[rescuer.character]+'。'+(rescueSuccess?'救助成功':'救助失敗・判断課題を記録'):'救助機会なし。');
  const survivorAdv=team+decode*3+(rescueSuccess?7:0)+survivorSkill*.7-errors*3, hunterAdv=hs+chase*5+hunterSkill*1.1+errors*1.5;
  const gap=survivorAdv-hunterAdv;const winner=gap>9?'survivors':gap< -9?'hunter':'draw';
  const escapes=winner==='survivors'?Math.max(1,Math.min(4,Math.round(2+gap/22+rand(-.5,.5)))):winner==='hunter'?Math.max(1,Math.min(4,Math.round(2+(-gap)/24+rand(-.5,.5)))):2;
  const eliminated=winner==='hunter'?escapes:winner==='survivors'?4-escapes:2;
  add('終盤・ゲート','暗号機進行・救助結果・ハンターの制圧力を集計。脱出 '+(winner==='survivors'?escapes:4-escapes)+'名相当／脱落 '+(winner==='hunter'?eliminated:4-escapes)+'名相当。');
  add('試合結果',winner==='draw'?'引き分け':winner==='hunter'?'ハンター側の模擬勝利':'サバイバー側の模擬勝利');
  const participants=[{...h,role:'hunter'},...sv.map(x=>({...x,role:'survivor'}))];
  for(const e of participants){const m=mem(e.account),cm=charMem(e.account,e.role,e.character),won=winner===e.role||(winner==='survivors'&&e.role==='survivor');m.matches++;if(winner==='draw')m.draws++;else if(won)m.wins++;else m.losses++;cm.matches++;if(won)cm.wins++;else if(winner!=='draw')cm.losses++;if(e.role==='survivor'){cm.rescues+=e.account===rescuer.account&&rescueSuccess?1:0;cm.decodeProgress+=decodeProgress/4;cm.chaseWins+=Math.max(0,Math.round((ss[sv.indexOf(e)]-hs+20)/18));cm.skillUses+=survivorSkill/4;cm.errors+=errors/4;cm.escapes+=winner==='survivors'?escapes/4:0;}else{cm.chaseWins+=chaseWins;cm.skillUses+=hunterSkill;cm.eliminations+=eliminated;}cm.score=Math.round(clamp((cm.wins+.5)/(cm.matches+1),0,1)*100);m.lastPlayedAt=now();m.events.push({at:now(),role:e.role,character:e.character,winner,won,personality:e.account.personality});if(m.events.length>40)m.events.splice(0,m.events.length-40);}
  const rec={id:'sim-'+now()+'-'+Math.random().toString(36).slice(2,7),at:now(),winner,hunter:{id:h.account.id,name:h.account.name,character:h.character,personality:h.account.personality,traits:h.account.traits},survivors:sv.map(x=>({id:x.account.id,name:x.account.name,character:x.character,personality:x.account.personality,traits:x.account.traits})),phases,stats:{decodeProgress,rescueAttempts,rescueSuccesses:rescueSuccess?1:0,chaseWins,skillUses:hunterSkill+survivorSkill,errors,escapes:4-eliminated,eliminated},scores:{hunter:Math.round(hs),survivors:Math.round(team)},note:'能力・性格・習熟度に基づく模擬評価。ゲーム本体のマップ・物理・攻撃判定は動作しない。'};lastMatch=rec;completed++;const mm=mem(h.account);mm.history.unshift(rec);mm.history=mm.history.slice(0,12);for(const x of sv){const sm=mem(x.account);sm.lastOpponent={at:rec.at,hunter:h.character,personality:h.account.personality,winner};}api()?.save?.();root.dispatchEvent(new CustomEvent('sh-ai-sim-match',{detail:rec}));return rec;}
 function summary(){const list=accounts().map(a=>({a,m:a.behaviorMemory?.simulatedMultiplayer})).filter(x=>x.m);const chars={},unique=new Map();for(const {m} of list){for(const rec of m.history||[])if(rec?.id)unique.set(rec.id,rec);for(const role of ['survivor','hunter'])for(const [id,v] of Object.entries(m.characters?.[role]||{})){const k=role+':'+id,q=chars[k]||(chars[k]={role,id,matches:0,wins:0,losses:0});q.matches+=v.matches||0;q.wins+=v.wins||0;q.losses+=v.losses||0;}}const games=[...unique.values()].sort((a,b)=>b.at-a.at);const wins=games.filter(x=>x.winner!=='draw'&&x.winner==='hunter').length,losses=games.filter(x=>x.winner==='survivors').length,draws=games.filter(x=>x.winner==='draw').length;return{accounts:list.length,matches:games.length,wins,losses,draws,characters:Object.values(chars).map(x=>({...x,winRate:x.matches?x.wins/x.matches:0})).sort((a,b)=>b.matches-a.matches),recent:lastMatch||games[0]||null};}
 function start(){if(running)return;running=true;tick();timer=setInterval(tick,25000);render();}
 function tick(){if(!running)return;try{playOne();render();}catch(e){console.error('[SH AI simulated multiplayer]',e);}}
 function stop(){running=false;if(timer)clearInterval(timer);timer=null;render();}
 function render(){}
 function install(){if(!root.document)return;root.addEventListener('beforeunload',stop);}
 root.SoulHuntAISimulatedMultiplayer={version:2,start,stop,playOne,summary,isRunning:()=>running,profiles:{survivor:survivorProfiles,hunter:hunterProfiles},traitLabels};
 if(root.document){if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',()=>{install();setTimeout(start,1800);},{once:true});else{install();setTimeout(start,1800);}root.addEventListener('soulhunt:ai-cloud-synced',render);}
})(window);
