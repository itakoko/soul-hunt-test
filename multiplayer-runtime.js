(function(){
'use strict';
if(window.SoulHuntMultiplayer)return;
const now=()=>Date.now();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const survivorSlots=()=>[S,ALLY2,ALLY3,ALLY4];
const characterNames={
 itako:'イタコ',gambler:'ギャンブラー',doctor:'医師',mercenary:'傭兵',traveler:'旅人',helper:'助手',
 magician:'マジシャン',collector:'収集家',offense:'オフェンス',farmer:'農家',dopagagi:'ドパガギ',
 knight:'騎士',prisoner:'囚人',flab:'フラバルー',ivy:'アイヴィ',idora:'イドーラ',marie:'王妃',nurse:'ナース',judge:'ジャジメント'
};
const state={
 active:false,roomId:null,userId:null,team:null,authorityId:null,isAuthority:false,
 channel:null,client:null,seq:0,remoteInputs:new Map(),lastInputAt:0,lastStateAt:0,lastPersistAt:0,
 latestSnapshot:null,participants:[],localMember:null,originalUpdate:null,originalDraw:null,
 originalSurvivorAI:null,frameCount:0,actions:[],connected:false,startedAt:0,ending:false
};
function notice(message){const el=document.getElementById('msg');if(el)el.textContent=message;}
function actors(){return survivorSlots();}
function actorForUser(id){return actors().find(a=>a&&a._shMatchUserId===id)||null;}
function humanParticipant(p){return p.kind!=='ai'&&!!p.user_id;}
function participantLabel(p){return p.name||p.display_name||p.personality||characterNames[p.character_id]||'プレイヤー';}
function jsonSafe(value){return JSON.parse(JSON.stringify(value,(key,v)=>{
 if(typeof v==='function')return undefined;
 if(key==='decodeTarget'||key==='soulTarget')return undefined;
 if(key==='_shPath'||key==='_shPathGrid'||key==='_shPathCache'||key==='_shNavGrid')return undefined;
 if(key==='palletVaulting'&&v){return {boardIndex:typeof boards!=='undefined'?boards.indexOf(v.board):-1,sx:v.sx,sy:v.sy,ex:v.ex,ey:v.ey,elapsed:v.elapsed,duration:v.duration,arc:v.arc};}
 if(key==='ai'&&v)return {mode:v.mode,decision:v.decision,skillCD:v.skillCD,autoSkillCD:v.autoSkillCD,profile:v.profile?{personality:v.profile.personality,traits:v.profile.traits,strengths:v.profile.strengths,weaknesses:v.profile.weaknesses}:undefined};
 return v;
 }));}
function packActor(actor){
 const data=jsonSafe(actor);
 data.decodeTargetIndex=typeof cps!=='undefined'&&actor.decodeTarget?cps.indexOf(actor.decodeTarget):-1;
 data.palletVaultBoard=data.palletVaulting?.boardIndex??-1;
 return data;
}
function applyActor(actor,data){
 if(!actor||!data)return;
 const copy={...data};const decodeIndex=copy.decodeTargetIndex;delete copy.decodeTargetIndex;
 const palletBoard=copy.palletVaultBoard;delete copy.palletVaultBoard;
 if(copy.palletVaulting&&palletBoard>=0&&typeof boards!=='undefined')copy.palletVaulting.board=boards[palletBoard];
 Object.assign(actor,copy);
 actor.decodeTarget=typeof cps!=='undefined'&&decodeIndex>=0?cps[decodeIndex]:null;
}
function buildSnapshot(){
 const survivors=actors().map((a,i)=>({slot:i+1,state:packActor(a)}));
 const cipherState=cps.map(q=>({p:q.p,done:q.done,sealedUntil:q._shSealedUntil,noiseUntil:q._shDecodeNoiseUntil,noiseX:q._shDecodeNoiseX,noiseY:q._shDecodeNoiseY}));
 const boardState=boards.map(b=>({down:b.down,broken:b.broken,falling:b.falling,fallElapsed:b.fallElapsed,breaking:b.breaking,breakElapsed:b.breakElapsed,brokenAt:b.brokenAt}));
 const spiritState=spirits.map(q=>({got:q.got}));
 const chairState=typeof chairs!=='undefined'?chairs.map(ch=>({x:ch.x,y:ch.y,occupantId:ch.occupant?.id||null,progress:ch.progress,chairProgress:ch.chairProgress,used:ch.used,locked:ch.locked})): [];
 return {version:1,seq:++state.seq,at:now(),time,state:'play',presence,
   authorityId:state.authorityId,survivors,hunter:packActor(HN),ciphers:cipherState,boards:boardState,
   spirits:spiritState,chairs:chairState,matchState:window.__shMatchResult||null};
}
function applySnapshot(snapshot){
 if(!snapshot||snapshot.version!==1)return;
 state.latestSnapshot=snapshot;
 (snapshot.survivors||[]).forEach(entry=>{const actor=actors()[Number(entry.slot)-1];applyActor(actor,entry.state);});
 if(snapshot.hunter)applyActor(HN,snapshot.hunter);
 (snapshot.ciphers||[]).forEach((v,i)=>{if(cps[i]){cps[i].p=v.p;cps[i].done=v.done;cps[i]._shSealedUntil=v.sealedUntil;cps[i]._shDecodeNoiseUntil=v.noiseUntil;cps[i]._shDecodeNoiseX=v.noiseX;cps[i]._shDecodeNoiseY=v.noiseY;}});
 (snapshot.boards||[]).forEach((v,i)=>{if(boards[i])Object.assign(boards[i],v);});
 (snapshot.spirits||[]).forEach((v,i)=>{if(spirits[i])spirits[i].got=!!v.got;});
 if(typeof chairs!=='undefined'){
  (snapshot.chairs||[]).forEach((v,i)=>{const ch=chairs[i];if(!ch)return;ch.progress=v.progress;ch.chairProgress=v.chairProgress;ch.used=v.used;ch.locked=v.locked;ch.occupant=v.occupantId?actors().find(a=>String(a.id)===String(v.occupantId))||null:null;});
 }
 if(Number.isFinite(Number(snapshot.time)))time=Number(snapshot.time);
}
function setParticipantActor(actor,p){
 actor._shMatchSlot=Number(p.slot)||0;
 actor._shMatchUserId=humanParticipant(p)?p.user_id:null;
 actor._shMatchAIId=p.kind==='ai'?p.ai_account_id:null;
 actor.multiplayerName=participantLabel(p);
 actor.role=p.character_id||'itako';
 actor.id='s'+p.slot;
 if(p.kind==='ai'){
  actor.ai=actor.ai||{};
  const profile=p.profile||{};
  actor.ai.profile={personality:profile.personality,traits:profile.traits||p.persona?.traits||{},
    strengths:profile.strengths||[],weaknesses:profile.weaknesses||[]};
  actor.ai.personality=profile.personality||p.persona?.name||'マイペース';
  actor.ai.egoist=!!p.persona?.egoist;
  actor.ai.mode=p.persona?.focus==='rescue'?'rescue':p.persona?.focus==='decode'?'decode':'decode';
 }else{
  actor.ai=actor.ai||{};
  actor.ai.profile={personality:p.display_name||'プレイヤー',traits:{teamwork:.6,efficiency:.6,skillUse:.6,caution:.5,routeSense:.5,rescueSense:.5,aggression:.5}};
 }
 actor.ai=actor.ai||{};
 actor.ai.mode=actor.ai.mode||'decode';
 actor.alive=true;actor.escaped=false;
}
function startLocalGame(hunterId,participants,localMember){
 if(typeof window.startMatch!=='function')throw new Error('試合開始機能を読み込めませんでした');
 const ownRole=localMember.team;
 playerRole=ownRole;
 const survivors=participants.filter(p=>p.team==='survivor').sort((a,b)=>a.slot-b.slot);
 const hunter=participants.find(p=>p.team==='hunter');
 if(!hunter||!hunter.character_id)throw new Error('ハンターのキャラ選択がありません');
 if(ownRole==='survivor')survivorVisual=localMember.character_id||survivors[0]?.character_id||'itako';
 else survivorVisual=survivors[0]?.character_id||'itako';
 if(state!=='play'||!document.body.classList.contains('soul-hunt-in-match')){
  window.startMatch(hunterId||hunter.character_id);
 }else if(hunterVisual!==(hunterId||hunter.character_id)){
  throw new Error('別の試合がすでに開始されています');
 }
 const slots=actors();
 let assignment;
 if(ownRole==='hunter')assignment=survivors;
 else{
  const mine=survivors.find(p=>p.user_id===localMember.user_id);
  if(!mine)throw new Error('自分のサバイバー枠が見つかりません');
  assignment=[mine,...survivors.filter(p=>p!==mine)];
  survivorVisual=mine.character_id||'itako';
 }
 assignment.forEach((p,i)=>setParticipantActor(slots[i],p));
 if(ownRole==='survivor'){
  const mine=assignment[0];
  slots[0].id='s1';slots[0].role=mine.character_id||'itako';
  survivor2Visual=assignment[1]?.character_id||'gambler';
  if(slots[1])slots[1].role=survivor2Visual;
 }
 window.__shMultiplayerLocalRoom=state.roomId;
 window.__shMultiplayerParticipants=participants;
 window.__shMultiplayerLocalMember=localMember;
 const oldName=window.survivorName;
 if(typeof oldName==='function'&&!oldName.__shMultiplayerName){
  const wrapped=function(v){return v?.multiplayerName||oldName(v);};
  wrapped.__shMultiplayerName=true;window.survivorName=wrapped;
 }
 document.body.classList.add('sh-multiplayer-match');
 document.body.classList.toggle('sh-multiplayer-authority',state.isAuthority);
}
function mapRemoteInputs(){
 state.remoteInputs.forEach((packet,userId)=>{
  const actor=actorForUser(userId);
  if(!actor)return;
  const dt=Math.max(0,Math.min(.08,(now()-(packet.receivedAt||now()))/1000));
  const dx=Number(packet.x)||0,dy=Number(packet.y)||0;
  (packet.actions||[]).splice(0).forEach(action=>runRemoteAction(actor,action));
  if(actor.down||actor.carried||actor.hitStun>0||actor.vaulting||actor.palletVaulting)return;
  const length=Math.hypot(dx,dy);
  if(actor.soul){
   if(length>.08){
    const max=185,energyRate=1.5;
    actor.en=Math.max(0,(Number(actor.en)||0)-energyRate*dt);
    actor.sx=Math.max(20,Math.min(M.w-20,actor.sx+dx/Math.max(1,length)*max*dt));
    actor.sy=Math.max(20,Math.min(M.h-20,actor.sy+dy/Math.max(1,length)*max*dt));
   }
   if(d({x:actor.sx,y:actor.sy},actor)>actor.range||actor.en<=0)actor.soul=false;
  }else if(length>.08){
   actor.faceX=dx/length;actor.faceY=dy/length;
   let speed=Number(window.SOUL_HUNT_BALANCE?.survivor?.baseMove)||116;
   if(actor.role==='doctor')speed*=.95;
   if(actor.role==='gambler')speed*=1+.04*(Number(actor.gamblerStacks)||0);
   if(actor.role==='mercenary'&&actor.adrenaline>0)speed*=1.18;
   if(actor.hitBoost>0)speed*=1.22;
   if(Number(actor.borrowedTimeUntil)>performance.now())speed*=1.5;
   moveSmart(actor,dx,dy,speed,Math.min(.08,Math.max(0,packet.dt||dt)));
  }
  if(actor.decodeTarget&&!actor.soul&&!length&& !actor.down&&!actor.decodeTarget.done){
   const target=actor.decodeTarget;
   const rate=(100/(window.SOUL_HUNT_BALANCE?.survivor?.decodeBaseSeconds||53))*
    (window.SOUL_HUNT_BALANCE?.survivor?.decodeRate?.[actor.role]||1);
   target.p=window.__shDecodeProgress?.(actor,target,rate*dt,dt,false)??Math.min(100,(Number(target.p)||0)+rate*dt);
   if(target.p>=100){target.p=100;target.done=true;actor.decodeTarget=null;}
  }
 });
}
function runRemoteAction(actor,action){
 if(!action||typeof action!=='string')return;
 const character=actor.role||'itako',runtime=window.SoulHuntCharacterRuntime;
 try{
  if(action==='soul'){if(!actor.soul){if(!actor.soulInitialized){actor.sx=actor.x;actor.sy=actor.y;actor.soulInitialized=true;}actor.soul=true;}else actor.soul=false;return;}
  if(action==='soulReturn'){actor.soul=false;return;}
  if(action==='act'){
   if(actor.soul){const found=spirits.find(v=>!v.got&&d({x:actor.sx,y:actor.sy},v)<55);if(found){found.got=true;actor.have=actor.have||[];actor.have.push(found.t);actor.eq=actor.eq||found.t;actor.en=Math.max(0,(Number(actor.en)||0)-7);}return;}
   const target=cps.filter(v=>!v.done).sort((a,b)=>d(actor,a)-d(actor,b))[0];
   if(target&&d(actor,target)<75)actor.decodeTarget=target;
   return;
  }
  if(action==='spirit'){
   const list=['探索','走者','癒し','欺き'];const available=list.filter(v=>(actor.have||[]).includes(v));
   if(available.length)actor.eq=available[(available.indexOf(actor.eq)+1)%available.length];return;
  }
  if(action==='skill'){
   const context={threat:true,dt:.016,autoSkillCD:0,near:d(actor,HN),bodyDist:d(actor,HN),skillUse:Number(actor.ai?.profile?.traits?.skillUse)||.5,hasTarget:true,used:false,cooldown:0};
   if(runtime&&character)runtime.invokeFor('survivor',character,'aiSkill',actor,context);
   if(!context.used&&character==='doctor')useDoctorSedative(actor,false);
   if(!context.used&&character==='mercenary')useMercenaryElbow(actor,false);
   return;
  }
  if(action==='interact'){
   const hurt=actors().filter(v=>v!==actor&&!v.down&&!v.carried&&!v.beingHealed&&v.hp===1)
    .sort((a,b)=>d(actor,a)-d(actor,b))[0];
   if(hurt&&d(actor,hurt)<110){hurt.beingHealed=true;hurt.healBy='ai';hurt.healerId=actor.id;actor.ai.mode='heal';return;}
   const board=boards.find(b=>b.down&&!b.broken&&d(actor,{x:b.x+b.w/2,y:b.y+b.h/2})<90);
   if(board&&window.dropSoulHuntPallet)window.dropSoulHuntPallet(board,actor);
   return;
  }
  if(action==='rescue'){actor.ai.mode='rescue';actor.ai._shRemoteCommandUntil=now()+18000;return;}
  if(action==='heal'){actor.ai.mode='heal';actor.ai._shRemoteCommandUntil=now()+18000;return;}
  if(action==='decode'){const target=cps.filter(v=>!v.done).sort((a,b)=>d(actor,a)-d(actor,b))[0];actor.decodeTarget=target&&d(actor,target)<90?target:null;return;}
  if(action==='selfheal'){actor.selfHealing=true;return;}
  if(action==='vault'){window.beginSoulHuntPalletVault?.(actor);return;}
  if(action==='board'){
   const b=boards.find(v=>!v.down&&!v.broken&&d(actor,{x:v.x+v.w/2,y:v.y+v.h/2})<90);
   if(b)window.dropSoulHuntPallet?.(b,actor);
   return;
  }
 }catch(error){window.__shMultiplayerActionError=String(error&&error.stack||error);}
}
function installAuthorityAI(){
 if(state.originalSurvivorAI)return;
 state.originalSurvivorAI=window.updateSecondSurvivorAI;
 if(typeof state.originalSurvivorAI!=='function')return;
 const original=state.originalSurvivorAI;
 window.updateSecondSurvivorAI=function(dt,actor){
  if(state.active&&state.isAuthority&&actor&&actor._shMatchUserId){
   const packet=state.remoteInputs.get(actor._shMatchUserId);
   if(!packet){actor.ai=actor.ai||{};actor.ai.decision=0;return;}
   if(['rescue','heal'].includes(actor.ai?.mode)&&Number(actor.ai?._shRemoteCommandUntil)>now()){
    original.call(this,dt,actor);
    return;
   }
   updateSurvivorSpecial(actor,dt,false);
   if(actor.hitStun>0)actor.hitStun=Math.max(0,actor.hitStun-dt);
   return;
  }
  if(state.active&&!state.isAuthority)return;
  return original.apply(this,arguments);
 };
}
function queueAction(action){
 if(!state.active||state.team!=='survivor'||state.isAuthority)return;
 if(state.actions.length<8)state.actions.push(action);
}
const controlActions={
 soul:'soul',soulReturn:'soulReturn',act:'act',skill:'skill',spirit:'spirit',interact:'interact',
 'sh-rescue-action':'rescue','sh-heal-action':'heal','sh-selfheal-action':'selfheal',
 'sh-vault-action':'vault','sh-survivor-pallet-vault':'vault','sh-board-action':'board'
};
function findActionTarget(target){
 const button=target?.closest?.('button');if(!button)return null;
 return controlActions[button.id]||null;
}
function onActionEvent(event){
 const action=findActionTarget(event.target);
 if(action)queueAction(action);
}
document.addEventListener('pointerdown',onActionEvent,true);
document.addEventListener('keydown',event=>{
 const map={e:'act',r:'skill',' ':'soul',q:'spirit',x:'interact',z:'hAttack'};
 if(map[event.key])queueAction(map[event.key]);
},true);
function sendInput(){
 if(!state.active||state.isAuthority||!state.channel||!state.connected||state.team!=='survivor')return;
 const t=now();if(t-state.lastInputAt<50)return;state.lastInputAt=t;
 const packet={user_id:state.userId,sequence:++state.seq,x:Number(input.x)||0,y:Number(input.y)||0,
  dt:.05,actions:state.actions.splice(0,8)};
 state.channel.send({type:'broadcast',event:'player_input',payload:packet});
}
function sendSnapshot(){
 if(!state.active||!state.isAuthority||!state.channel||!state.connected)return;
 const t=now();if(t-state.lastStateAt<100)return;state.lastStateAt=t;
 const snapshot=buildSnapshot();
 state.channel.send({type:'broadcast',event:'game_state',payload:snapshot});
 if(t-state.lastPersistAt>1000){
  state.lastPersistAt=t;
  state.client.rpc('sh_match_store_game_state',{p_room:state.roomId,p_sequence:snapshot.seq,p_state:snapshot})
   .then(({error})=>{if(error)window.__shMultiplayerPersistError=error.message;});
 }
}
function installGameLoopBridge(){
 if(state.originalUpdate)return;
 state.originalUpdate=window.update;
 state.originalDraw=window.draw;
 if(typeof state.originalUpdate==='function'){
  window.update=function(dt){
   if(!state.active)return state.originalUpdate.apply(this,arguments);
   if(!state.isAuthority){sendInput();if(state.latestSnapshot)applySnapshot(state.latestSnapshot);return;}
   const result=state.originalUpdate.apply(this,arguments);
   mapRemoteInputs();sendSnapshot();
   return result;
  };
 }
 if(typeof state.originalDraw==='function'){
  window.draw=function(){
   if(state.active&&!state.isAuthority&&state.latestSnapshot)applySnapshot(state.latestSnapshot);
   return state.originalDraw.apply(this,arguments);
  };
 }
}
async function connectChannel(){
 if(state.channel){await state.client.removeChannel(state.channel);state.channel=null;}
 const topic='sh-game-'+state.roomId;
 const channel=state.client.channel(topic,{config:{private:true,broadcast:{ack:false,self:false},presence:{key:state.userId}}});
 channel.on('broadcast',{event:'player_input'},({payload})=>{
  if(!state.isAuthority||!payload||typeof payload.user_id!=='string')return;
  const allowed=state.participants.some(p=>humanParticipant(p)&&p.user_id===payload.user_id&&p.team==='survivor');
  if(!allowed||payload.user_id===state.userId)return;
  const previous=state.remoteInputs.get(payload.user_id);
  if(previous&&Number(payload.sequence)<=Number(previous.sequence))return;
  const safeActions=Array.isArray(payload.actions)?payload.actions.filter(v=>Object.values(controlActions).includes(v)||['rescue','heal','decode','selfheal','vault','board'].includes(v)).slice(0,8):[];
  state.remoteInputs.set(payload.user_id,{...payload,x:Math.max(-1,Math.min(1,Number(payload.x)||0)),y:Math.max(-1,Math.min(1,Number(payload.y)||0)),actions:safeActions,receivedAt:now()});
 });
 channel.on('broadcast',{event:'game_state'},({payload})=>{
  if(state.isAuthority||!payload||payload.version!==1)return;
  if(Number(payload.seq)<=Number(state.latestSnapshot?.seq||0))return;
  state.latestSnapshot=payload;applySnapshot(payload);
 });
 channel.on('broadcast',{event:'game_finished'},({payload})=>{
  if(payload&&payload.roomId===state.roomId)notice('マルチ対戦が終了しました');
 });
 state.channel=channel;
 const result=await channel.subscribe();
 if(result==='CHANNEL_ERROR'||result==='TIMED_OUT')throw new Error('マルチ対戦の通信チャンネルに接続できませんでした');
 state.connected=true;
}
async function heartbeat(){
 if(!state.active||!state.client)return;
 const {data,error}=await state.client.rpc('sh_match_game_ping',{p_room:state.roomId});
 if(error){window.__shMultiplayerHeartbeatError=error.message;return;}
 if(data?.game_state&&Number(data.sequence)>Number(state.latestSnapshot?.seq||0)){
  state.latestSnapshot=data.game_state;applySnapshot(data.game_state);
 }
}
async function startFromLobby({roomId,room,participants,localMember}){
 if(state.active&&state.roomId===roomId)return true;
 state.client=await window.SoulHuntAICloud.getPlayerClient();
 const {data:{user},error}=await state.client.auth.getUser();
 if(error||!user)throw error||new Error('認証できませんでした');
 state.userId=user.id;state.roomId=roomId;state.team=localMember.team;
 state.localMember=localMember;state.participants=participants;state.authorityId=room.host_id;
 state.isAuthority=state.authorityId===state.userId;
 state.seq=0;state.remoteInputs.clear();state.actions=[];state.latestSnapshot=null;
 const hunter=participants.find(p=>p.team==='hunter');
 startLocalGame(hunter?.character_id,participants,localMember);
 const {data:session,error:startError}=await state.client.rpc('sh_match_start_game',{p_room:roomId});
 if(startError)throw startError;
 state.authorityId=session.authority_user_id;state.isAuthority=state.authorityId===state.userId;
 document.body.classList.toggle('sh-multiplayer-authority',state.isAuthority);
 state.active=true;state.startedAt=now();installAuthorityAI();installGameLoopBridge();
 await connectChannel();
 if(session.game_state&&Object.keys(session.game_state).length){state.latestSnapshot=session.game_state;applySnapshot(session.game_state);}
 if(state.isAuthority){
  await sendSnapshot();
  notice('マルチ対戦開始：あなたがホストです');
 }else{
  notice('マルチ対戦開始：同期中');
 }
 if(state.heartbeatTimer)clearInterval(state.heartbeatTimer);
 state.heartbeatTimer=setInterval(()=>heartbeat().catch(e=>window.__shMultiplayerHeartbeatError=String(e)),2500);
 return true;
}
function stop(){
 state.active=false;state.connected=false;
 if(state.heartbeatTimer)clearInterval(state.heartbeatTimer);
 if(state.channel&&state.client)state.client.removeChannel(state.channel);
 state.channel=null;state.roomId=null;state.latestSnapshot=null;
 document.body.classList.remove('sh-multiplayer-match','sh-multiplayer-authority');
}
window.SoulHuntMultiplayer={startFromLobby,stop,getState:()=>({active:state.active,roomId:state.roomId,userId:state.userId,authorityId:state.authorityId,isAuthority:state.isAuthority,connected:state.connected,sequence:state.seq,participants:state.participants.map(p=>({team:p.team,slot:p.slot,character_id:p.character_id,kind:p.kind,name:participantLabel(p)}))})};
})();