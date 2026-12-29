(function(){
'use strict';
if(window.SoulHuntMultiplayer)return;
const now=()=>Date.now();
const survivorSlots=()=>[S,ALLY2,ALLY3,ALLY4];
const characterNames={
 itako:'イタコ',gambler:'ギャンブラー',doctor:'医師',mercenary:'傭兵',traveler:'旅人',helper:'助手',
 magician:'マジシャン',collector:'収集家',offense:'オフェンス',farmer:'農家',dopagagi:'ドパガギ',
 knight:'騎士',prisoner:'囚人',flab:'フラバルー',ivy:'アイヴィ',idora:'イドーラ',marie:'王妃',nurse:'ナース',judge:'ジャジメント'
};
const actorOriginalIds=new Map(survivorSlots().map(a=>[a,a.id]));
const runtime={
 active:false,roomId:null,userId:null,team:null,authorityId:null,isAuthority:false,
 channel:null,client:null,seq:0,inputSeq:0,remoteInputs:new Map(),inputChannel:null,inputChannels:[],lastInputAt:0,lastStateAt:0,lastPersistAt:0,
 latestSnapshot:null,participants:[],localMember:null,originalUpdate:null,originalDraw:null,
 originalSurvivorAI:null,frameCount:0,actions:[],connected:false,startedAt:0,ending:false
};
function notice(message){const el=document.getElementById('msg');if(el)el.textContent=message;}
function actors(){return survivorSlots();}
function actorForUser(id){return actors().find(a=>a&&a._shMatchUserId===id)||null;}
function humanParticipant(p){return p.kind!=='ai'&&!!p.user_id;}
function participantLabel(p){return p.name||p.display_name||p.personality||characterNames[p.character_id]||'プレイヤー';}
function jsonSafe(value){const seen=new WeakSet();return JSON.parse(JSON.stringify(value,(key,v)=>{
 if(v&&typeof v==='object'){if(seen.has(v))return undefined;seen.add(v);}
 if(typeof v==='function')return undefined;
 if(key==='decodeTarget'||key==='soulTarget'||key==='shPrisonerSoulTarget'||key==='rescueTarget'||key==='healerTarget')return undefined;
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
 const survivors=actors().map((a,i)=>({slot:Number(a?._shMatchSlot)||i+1,state:packActor(a)}));
 const cipherState=cps.map(q=>({p:q.p,done:q.done,sealedUntil:q._shSealedUntil,noiseUntil:q._shDecodeNoiseUntil,noiseX:q._shDecodeNoiseX,noiseY:q._shDecodeNoiseY}));
 const boardState=boards.map(b=>({down:b.down,broken:b.broken,falling:b.falling,fallElapsed:b.fallElapsed,breaking:b.breaking,breakElapsed:b.breakElapsed,brokenAt:b.brokenAt}));
 const spiritState=spirits.map(q=>({got:q.got}));
 const chairState=typeof chairs!=='undefined'?chairs.map(ch=>({x:ch.x,y:ch.y,occupantId:ch.occupant?.id||null,progress:ch.progress,chairProgress:ch.chairProgress,used:ch.used,locked:ch.locked})): [];
 const gateState=typeof gates!=='undefined'?gates.map(g=>({p:g.p,open:g.open})):[];
 const idoraState=window.__SH_IDORA_INTEGRATION__?.isActive?.()?window.__SH_IDORA_INTEGRATION__.serializeMatchState?.():null;
 const farmerVines=Array.isArray(window.__shFarmerVines)?window.__shFarmerVines.map(v=>({...v})):[];
 const prisonerState=window.__shPrisoner?.state;
 const prisoner=prisonerState?{mode:prisonerState.mode,red:cps.map((q,i)=>prisonerState.redMachines?.includes(q)?i:-1).filter(i=>i>=0),blue:cps.map((q,i)=>prisonerState.blueMachines?.includes(q)?i:-1).filter(i=>i>=0),owner:prisonerState.owner}:null;
 return {version:1,seq:++runtime.seq,at:now(),time,phase:'play',
   authorityId:runtime.authorityId,survivors,hunter:packActor(HN),ciphers:cipherState,boards:boardState,
   spirits:spiritState,chairs:chairState,gates:gateState,carriedId:typeof carried!=='undefined'?(carried?.id||null):null,
   gateWork:typeof gateWork!=='undefined'?!!gateWork:false,presence,idora:idoraState,farmerVines,prisoner,matchState:window.__shMatchResult||null};
}
function applySnapshot(snapshot){
 if(!snapshot||snapshot.version!==1)return;
 runtime.seq=Math.max(Number(runtime.seq)||0,Number(snapshot.seq)||0);
 runtime.latestSnapshot=snapshot;
 (snapshot.survivors||[]).forEach(entry=>{const actor=actors().find(a=>Number(a?._shMatchSlot)===Number(entry.slot))||actors()[Number(entry.slot)-1];applyActor(actor,entry.state);});
 if(snapshot.hunter)applyActor(HN,snapshot.hunter);
 (snapshot.ciphers||[]).forEach((v,i)=>{if(cps[i]){cps[i].p=v.p;cps[i].done=v.done;cps[i]._shSealedUntil=v.sealedUntil;cps[i]._shDecodeNoiseUntil=v.noiseUntil;cps[i]._shDecodeNoiseX=v.noiseX;cps[i]._shDecodeNoiseY=v.noiseY;}});
 (snapshot.boards||[]).forEach((v,i)=>{if(boards[i])Object.assign(boards[i],v);});
 (snapshot.spirits||[]).forEach((v,i)=>{if(spirits[i])spirits[i].got=!!v.got;});
 if(typeof chairs!=='undefined'){
  (snapshot.chairs||[]).forEach((v,i)=>{const ch=chairs[i];if(!ch)return;ch.progress=v.progress;ch.chairProgress=v.chairProgress;ch.used=v.used;ch.locked=v.locked;ch.locked=v.locked;ch.occupant=v.occupantId?actors().find(a=>String(a.id)===String(v.occupantId))||null:null;});
 }
 if(typeof gates!=='undefined')(snapshot.gates||[]).forEach((v,i)=>{if(gates[i]){gates[i].p=v.p;gates[i].open=!!v.open;}});
 if(typeof carried!=='undefined')carried=snapshot.carriedId?actors().find(a=>String(a.id)===String(snapshot.carriedId))||null:null;
 if(typeof gateWork!=='undefined')gateWork=!!snapshot.gateWork;
 if(Number.isFinite(Number(snapshot.presence)))presence=Number(snapshot.presence);
 if(snapshot.idora&&window.__SH_IDORA_INTEGRATION__?.restoreMatchState){window.__SH_IDORA_INTEGRATION__.restoreMatchState(snapshot.idora);}
 if(Array.isArray(snapshot.farmerVines))window.__shFarmerVines=snapshot.farmerVines.map(v=>({...v}));
 const ps=window.__shPrisoner?.state;if(ps&&snapshot.prisoner){ps.mode=snapshot.prisoner.mode||null;ps.redMachines=(snapshot.prisoner.red||[]).map(i=>cps[i]).filter(Boolean);ps.blueMachines=(snapshot.prisoner.blue||[]).map(i=>cps[i]).filter(Boolean);ps.machines=ps.mode==='yellow'?cps.slice():[];ps.owner=snapshot.prisoner.owner||null;}
 if(Number.isFinite(Number(snapshot.time)))time=Number(snapshot.time);
 if(snapshot.matchState){const localResult={...snapshot.matchState,playerWon:snapshot.matchState.winner==='draw'?false:snapshot.matchState.winner===(runtime.team==='hunter'?'hunter':'survivors')};window.__shMatchResult=localResult;const target=localResult.winner==='draw'?'draw':(localResult.playerWon?'win':'lose');if(typeof state!=='undefined')state=target;window.__shShowMatchResult?.(localResult);}else if(typeof state!=='undefined'&&state!=='play')state='play';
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
  const profile=p.profile||{},persona=p.persona||{};
  const personality=profile.personality||persona.name||'マイペース';
  const traits={...(profile.traits||persona.traits||{})};
  let teamwork=Number(traits.teamwork??.5),aggression=Number(traits.aggression??.5);
  if(['積極的','積極派'].includes(personality)){teamwork=Math.min(teamwork,.30);aggression=Math.max(aggression,.88);traits.skillUse=Math.max(Number(traits.skillUse)||.5,.68);}
  else if(['協力的','協力型','救助優先'].includes(personality)){teamwork=Math.max(teamwork,.9);traits.rescueSense=Math.max(Number(traits.rescueSense)||.5,.82);}
  else if(['慎重','慎重派','冷静沈着'].includes(personality)){teamwork=Math.max(teamwork,.68);traits.caution=Math.max(Number(traits.caution)||.5,.9);traits.prediction=Math.max(Number(traits.prediction)||.5,.78);traits.routeSense=Math.max(Number(traits.routeSense)||.5,.76);aggression=Math.min(aggression,.34);}
  else if(personality==='職人肌'){traits.efficiency=Math.max(Number(traits.efficiency)||.5,.9);traits.routeSense=Math.max(Number(traits.routeSense)||.5,.72);}
  else if(personality==='読み合い重視'){traits.prediction=Math.max(Number(traits.prediction)||.5,.9);traits.skillUse=Math.max(Number(traits.skillUse)||.5,.72);}
  else if(['勝負師','奇襲好き'].includes(personality)){aggression=Math.max(aggression,.86);traits.skillUse=Math.max(Number(traits.skillUse)||.5,.76);}
  else if(personality==='マイペース'){teamwork=Math.min(teamwork,.48);traits.adaptability=Math.max(Number(traits.adaptability)||.5,.85);traits.efficiency=Math.max(Number(traits.efficiency)||.5,.7);}
  if(persona.egoist||persona.style==='egoist'||(teamwork<.34&&aggression>.62)){teamwork=Math.min(teamwork,.25);aggression=Math.max(aggression,.9);}
  traits.teamwork=teamwork;traits.aggression=aggression;traits.boldness=aggression;
  traits.persistence=Number(traits.patience??.5);
  actor.ai.profile={personality,mainRole:profile.main_role||'flex',traits,
    strengths:profile.strengths||persona.strengths||[],weaknesses:profile.weaknesses||persona.weaknesses||[],
    rolePreference:profile.role_preference||{},egoist:!!persona.egoist,style:persona.style||'adaptive'};
  actor.ai.personality=personality;actor.ai.egoist=!!persona.egoist||persona.style==='egoist';
  actor.ai.personalityBuild=profile.personalityBuild||persona.personalityBuild||{};
  actor.ai.mode=persona.focus==='rescue'?'rescue':persona.focus==='chase'?'chase':'decode';
 }else{
  actor.ai=actor.ai||{};
  actor.ai.profile={personality:p.name||'プレイヤー',traits:{teamwork:.6,efficiency:.6,skillUse:.6,caution:.5,routeSense:.5,rescueSense:.5,aggression:.5,boldness:.5,persistence:.5}};
 }
 actor.ai=actor.ai||{};
 actor.ai.mode=actor.ai.mode||'decode';
 actor._shRuntimeAIIdentity=(actor.role||'itako')+':'+('s'+(Number(p.slot)||0));
 actor.alive=true;actor.escaped=false;
}
function setAIHunterIdentity(participant){
 if(!participant||participant.kind!=='ai')return;
 const source=typeof AI!=='undefined'?AI.hunter:null,profile=participant.profile||{},persona=participant.persona||{};
 if(!source)return;
 const personality=profile.personality||persona.name||'マイペース';
 const traits={...(profile.traits||persona.traits||{})};
 let teamwork=Number(traits.teamwork??.5),aggression=Number(traits.aggression??.5);
 if(['積極派','積極的'].includes(personality)){teamwork=Math.min(teamwork,.3);aggression=Math.max(aggression,.88);}
 else if(['協力型','救助優先','協力的'].includes(personality)){teamwork=Math.max(teamwork,.9);traits.rescueSense=Math.max(Number(traits.rescueSense)||.5,.82);}
 else if(['慎重派','冷静沈着','慎重'].includes(personality)){teamwork=Math.max(teamwork,.68);aggression=Math.min(aggression,.34);traits.caution=Math.max(Number(traits.caution)||.5,.9);traits.prediction=Math.max(Number(traits.prediction)||.5,.78);}
 else if(personality==='職人肌'){traits.efficiency=Math.max(Number(traits.efficiency)||.5,.9);traits.routeSense=Math.max(Number(traits.routeSense)||.5,.72);}
 else if(personality==='読み合い重視'){traits.prediction=Math.max(Number(traits.prediction)||.5,.9);traits.skillUse=Math.max(Number(traits.skillUse)||.5,.72);}
 else if(['勝負師','奇襲好き'].includes(personality))aggression=Math.max(aggression,.86);
 if(persona.egoist||persona.style==='egoist'||(teamwork<.34&&aggression>.62)){teamwork=Math.min(teamwork,.25);aggression=Math.max(aggression,.9);}
 traits.teamwork=teamwork;traits.aggression=aggression;traits.boldness=Math.max(Number(traits.boldness)||0,aggression);
 const aiProfile={id:profile.id||participant.ai_account_id,name:profile.name||participant.name,side:'hunter',mainRole:profile.main_role||'flex',personality,
  rolePreference:profile.role_preference||{},traits:{...traits,persistence:Number(traits.patience??.5)},
  strengths:profile.strengths||[],weaknesses:profile.weaknesses||[],behaviorMemory:profile.behaviorMemory||{}};
 source.aiAccountId=participant.ai_account_id;source.aiAccountName=participant.name;source.name=participant.name;
 source.profile=aiProfile;source.memory={...(source.memory||{}),accountId:participant.ai_account_id,personality,rolePreference:aiProfile.rolePreference,traits,behaviorMemory:aiProfile.behaviorMemory};
 source.ai=source.ai||{};source.ai.profile=aiProfile;source.ai.memory=source.memory;
 window.__shAIHunterCharacter=participant.character_id;window.__shAIHunterAccount=participant.ai_account_id;
 if(typeof window.__shApplyAIHunterCharacter==='function'){
  const applied=window.__shApplyAIHunterCharacter(participant.character_id);
  if(!applied)throw new Error('AIハンターの選択キャラクターを有効化できませんでした：'+participant.character_id);
 }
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
 setAIHunterIdentity(hunter);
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
  slots[0].role=mine.character_id||'itako';
  survivor2Visual=assignment[1]?.character_id||'gambler';
  if(slots[1])slots[1].role=survivor2Visual;
 }
 window.__shMultiplayerLocalRoom=runtime.roomId;
 window.__shMultiplayerParticipants=participants;
 window.__shMultiplayerLocalMember=localMember;
 const oldName=window.survivorName;
 if(typeof oldName==='function'&&!oldName.__shMultiplayerName){
  const wrapped=function(v){return v?.multiplayerName||oldName(v);};
  wrapped.__shMultiplayerName=true;window.survivorName=wrapped;
 }
 document.body.classList.add('sh-multiplayer-match');
 document.body.classList.toggle('sh-multiplayer-authority',runtime.isAuthority);
}
function mapRemoteInputs(frameDt=.05){
 runtime.remoteInputs.forEach((packet,userId)=>{
  const actor=actorForUser(userId);if(!actor)return;
  const dt=Math.max(0,Math.min(.08,Number(frameDt)||.05));
  const dx=Number(packet.x)||0,dy=Number(packet.y)||0;
  (packet.actions||[]).splice(0).forEach(action=>runRemoteAction(actor,action));
  if(!packet||now()-(packet.receivedAt||0)>350)return;
  if(actor.down||actor.carried||actor.hitStun>0||actor.vaulting||actor.palletVaulting)return;
  const character=actor.role||'itako',runtimeAPI=window.SoulHuntCharacterRuntime;
  try{
   updateSurvivorSpecial(actor,dt,false);
   runtimeAPI?.invokeFor('survivor',character,'aiTimers',actor,{dt});
   runtimeAPI?.dispatchFor('survivor',character,'aiPostUpdate',dt,{actor,player:false});
  }catch(error){window.__shMultiplayerCharacterTickError=String(error&&error.stack||error);}
  const length=Math.hypot(dx,dy);
  if(actor.soul){
   const soulContext={canMove:true,energyDrain:1.5,dt};
   runtimeAPI?.invokeFor('survivor',character,'aiSoulMove',actor,soulContext);
   if(length>.08&&soulContext.canMove){
    const drain=(character==='gambler'&&actor.gamblerFailure>0)?5:Math.max(0,Number(soulContext.energyDrain)||0);
    actor.en=Math.max(0,(Number(actor.en)||0)-drain*dt);
    const multiplier=window.__shPrisonerMoveMultiplier?.(actor,{x:actor.sx,y:actor.sy})||1;
    actor.sx=Math.max(20,Math.min(M.w-20,actor.sx+dx/Math.max(1,length)*185*dt*multiplier));
    actor.sy=Math.max(20,Math.min(M.h-20,actor.sy+dy/Math.max(1,length)*185*dt*multiplier));
   }else if(!length)actor.en=Math.min(100,(Number(actor.en)||0)+5*dt);
   if(d({x:actor.sx,y:actor.sy},actor)>actor.range||actor.en<=0){actor.soul=false;actor.soulTarget=null;}
  }else{
   let speed=Number(window.SOUL_HUNT_BALANCE?.survivor?.baseMove)||116;
   const movement={speed,dt,now:performance.now(),threatDistance:d(actor,HN.soul?{x:HN.sx,y:HN.sy}:HN),strictStop:!length,skip:false,skipMovement:false};
   runtimeAPI?.invokeFor('survivor',character,'aiMovement',actor,movement);
   speed=Number(movement.speed)||speed;
   if(Number(actor.shSupportSpeedUntil)>movement.now)speed*=1.10;
   if(actor.hitBoost>0)speed*=1.22;
   if(Number(actor.borrowedTimeUntil)>performance.now())speed*=1.5;
   if(Number(actor.kneeJerkBoostUntil)>performance.now())speed*=Number(actor.kneeJerkMultiplier)||1.5;
   else if(Number(actor.kneeJerkTailUntil)>performance.now())speed*=1.08;
   if(HN.possession>0||actor.possessedByIvy)speed*=.8;
   if(hunterVisual==='flab'&&flabColorAt(actor)==='red')speed*=.75;
   if(actor.role==='prisoner'&&window.__shPrisonerMoveMultiplier)speed*=window.__shPrisonerMoveMultiplier(actor,actor);
   if(actor.role==='mercenary'&&Number(actor.elbowDash)>0)movement.skipMovement=true;
   if(actor.role==='doctor'&&actor.doctorActive)movement.skipMovement=true;
   if(length>.08&&!movement.skip&&!movement.skipMovement){
    actor.faceX=dx/length;actor.faceY=dy/length;
    moveSmart(actor,dx,dy,speed,dt);
   }else if(!length&&!actor.down&&!actor.carried){
    actor.en=Math.min(100,(Number(actor.en)||0)+5*dt);
   }
   if(actor.decodeTarget&&!actor.soul&&!length&&!movement.skipMovement&&!actor.decodeTarget.done&&Number(actor.decodeTarget._shSealedUntil||0)<=performance.now()/1000){
    const target=actor.decodeTarget,base=Number(window.SOUL_HUNT_BALANCE?.survivor?.decodeBaseSeconds)||53;
    const decodeContext={multiplier:1,now:performance.now()};
    runtimeAPI?.invokeFor('survivor',character,'aiDecode',actor,target,decodeContext);
    let multiplier=Number(decodeContext.multiplier)||1;
    if(Number(actor.shSupportDecodeUntil)>decodeContext.now&&character!=='helper')multiplier*=1.10;
    if(window.__shPrisonerYellowActive?.())multiplier=1;
    const baseRate=Number(window.SOUL_HUNT_BALANCE?.survivor?.decodeRate?.[character])||1;
    const rate=100/base*(window.__shPrisonerYellowActive?.()?1.10:baseRate)*multiplier*
      (actor.aiPersonalityEffects?.decode||1)*(window.__shHunterDecodePenalty||1)*
      (Number(actor.hp)===1&&!actor.down?([1,.97,.96,.95][Number(window.__shHunterDeteriorateRank)||0]||1):1)*
      (window.__shMiddleDecode||1);
    const next=window.__shDecodeProgress?.(actor,target,rate*dt,dt,false)??Math.min(100,(Number(target.p)||0)+rate*dt);
    target.p=Math.max(0,Math.min(100,Number(next)||0));
    if(target.p>=100){target.p=100;target.done=true;actor.decodeTarget=null;window.__shGrantWellEarned?.(actor);}
   }
  }
  if(actor.role==='prisoner'&&actor.soul)window.__shPrisoner?.updateSoulDecode?.(dt,actor);
  if(actor.ai?._shRemoteCommandUntil>now()){
   if(actor.ai.mode==='rescue'){
    const target=window.soulHuntTeamState?.getRescueTarget?.(actor);
    if(target&&d(actor,target)<125&&(window.soulHuntTeamState?.canStartRescue?.(actor,target)??true))window.soulHuntTeamState?.tryRescue?.(actor);
   }else if(actor.ai.mode==='heal'){
    const target=window.soulHuntTeamState?.getHealTarget?.(actor);
    if(target?.target&&d(actor,target)<95)window.soulHuntTeamState?.tryHeal?.(actor,target.target);
   }
  }
  const result={moving:length>.08&&!actor.soul,dt};
  runtimeAPI?.invokeFor('survivor',character,'aiMovementPost',actor,result);
 });
}
function runRemoteAction(actor,action){
 if(!action||(typeof action!=='string'&&!(typeof action==='object'&&action.type==='prisonerConfig')))return;
 const character=actor.role||'itako',runtime=window.SoulHuntCharacterRuntime;
 try{
  if(action==='soul'){if(!actor.soul){if(!actor.soulInitialized){actor.sx=actor.x;actor.sy=actor.y;actor.soulInitialized=true;}actor.soul=true;}else actor.soul=false;return;}
  if(action==='soulReturn'){actor.soul=false;return;}
  if(action==='act'){
   if(actor.role==='collector'&&actor.soul&&window.__shCollectSoulForActor?.(actor))return;
   if(actor.soul){const found=spirits.find(v=>!v.got&&d({x:actor.sx,y:actor.sy},v)<55);if(found){found.got=true;actor.have=actor.have||[];actor.have.push(found.t);actor.eq=actor.eq||found.t;actor.en=Math.max(0,(Number(actor.en)||0)-7);}return;}
   const target=cps.filter(v=>!v.done).sort((a,b)=>d(actor,a)-d(actor,b))[0];
   if(target&&d(actor,target)<75)actor.decodeTarget=target;
   return;
  }
  if(action==='spirit'){
   const list=['探索','走者','癒し','欺き'];const available=list.filter(v=>(actor.have||[]).includes(v));
   if(available.length)actor.eq=available[(available.indexOf(actor.eq)+1)%available.length];return;
  }
  if(action&&typeof action==='object'&&action.type==='prisonerConfig'&&character==='prisoner'){
   const ps=window.__shPrisoner?.state;if(!ps)return;
   const valid=arr=>Array.isArray(arr)?arr.filter(i=>Number.isInteger(i)&&i>=0&&i<cps.length).slice(0,3).map(i=>cps[i]):[];
   ps.redMachines=valid(action.red);ps.blueMachines=valid(action.blue);ps.mode=action.yellow?'yellow':null;
   ps.machines=action.yellow?cps.slice():[];ps.owner=actor.id;ps.pendingMode=null;ps.pendingMachines=[];ps.dwell?.clear?.();return;
  }
  if(action==='prisonerSoulDecode'){
   if(character!=='prisoner'||!actor.soul)return;
   const target=cps.filter(v=>!v.done&&v!==actor.decodeTarget&&d({x:actor.sx,y:actor.sy},v)<75).sort((a,b)=>d({x:actor.sx,y:actor.sy},a)-d({x:actor.sx,y:actor.sy},b))[0];
   actor.shPrisonerSoulTarget=target||null;return;
  }
  if(action==='skill'){
   if(window.__shUseSkillForActor?.(actor,character))return;
   const context={threat:true,dt:.05,autoSkillCD:0,near:d(actor,HN),bodyDist:d(actor,HN),skillUse:Number(actor.ai?.profile?.traits?.skillUse)||.5,hasTarget:true,used:false,cooldown:0};
   if(runtime&&character)runtime.invokeFor('survivor',character,'aiSkill',actor,context);
   return;
  }
  if(action.startsWith('knight:')){window.__shKnight?.useActorSkill?.(actor,action.slice(7));return;}
  if(action==='interact'){
   const hurt=actors().filter(v=>v!==actor&&!v.down&&!v.carried&&!v.beingHealed&&v.hp===1)
    .sort((a,b)=>d(actor,a)-d(actor,b))[0];
   if(hurt&&d(actor,hurt)<110){actor.ai=actor.ai||{};actor.ai.mode='heal';actor.ai._shRemoteCommandUntil=now()+18000;window.soulHuntTeamState?.tryHeal?.(actor,hurt);return;}
   const board=boards.find(b=>b.down&&!b.broken&&d(actor,{x:b.x+b.w/2,y:b.y+b.h/2})<90);
   if(board&&window.dropSoulHuntPallet)window.dropSoulHuntPallet(board,actor);
   return;
  }
  if(action==='rescue'){actor.ai=actor.ai||{};actor.ai.mode='rescue';actor.ai._shRemoteCommandUntil=now()+18000;const target=window.soulHuntTeamState?.getRescueTarget?.(actor);if(target&&d(actor,target)<125&&window.soulHuntTeamState?.canStartRescue?.(actor,target)!==false)window.soulHuntTeamState?.tryRescue?.(actor);return;}
  if(action==='heal'){actor.ai=actor.ai||{};actor.ai.mode='heal';actor.ai._shRemoteCommandUntil=now()+18000;const target=window.soulHuntTeamState?.getHealTarget?.(actor);if(target?.target&&d(actor,target)<95)window.soulHuntTeamState?.tryHeal?.(actor,target.target);return;}
  if(action==='decode'){const target=cps.filter(v=>!v.done).sort((a,b)=>d(actor,a)-d(actor,b))[0];actor.decodeTarget=target&&d(actor,target)<90?target:null;return;}
  if(action==='selfheal'){actor.selfHealing=true;actor._shRemoteSelfHealUntil=now()+7000;return;}
  if(action==='vault'){window.beginSoulHuntPalletVault?.(actor);return;}
  if(action==='board'){
   const b=boards.find(v=>!v.down&&!v.broken&&d(actor,{x:v.x+v.w/2,y:v.y+v.h/2})<90);
   if(b)window.dropSoulHuntPallet?.(b,actor);
   return;
  }
 }catch(error){window.__shMultiplayerActionError=String(error&&error.stack||error);}
}
function installAuthorityAI(){
 if(runtime.originalSurvivorAI)return;
 runtime.originalSurvivorAI=window.updateSecondSurvivorAI;
 if(typeof runtime.originalSurvivorAI!=='function')return;
 const original=runtime.originalSurvivorAI;
 window.updateSecondSurvivorAI=function(dt,actor){
  if(runtime.active&&runtime.isAuthority&&actor&&actor._shMatchUserId){
   return;
  }
  if(runtime.active&&!runtime.isAuthority)return;
  return original.apply(this,arguments);
 };
}
function queueAction(action){
 if(!runtime.active||runtime.team!=='survivor'||runtime.isAuthority)return;
 if(runtime.actions.length<8)runtime.actions.push(action);
}
const controlActions={
 soul:'soul',soulReturn:'soulReturn',act:'act',skill:'skill',spirit:'spirit',interact:'interact',
 'sh-rescue-action':'rescue','sh-heal-action':'heal','sh-selfheal-action':'selfheal',
 'sh-vault-action':'vault','sh-survivor-pallet-vault':'vault','sh-board-action':'board'
};
function findActionTarget(target){
 const button=target?.closest?.('button');if(!button)return null;
 if(button.dataset.knightDirection)return 'knight:'+button.dataset.knightDirection;
 if(button.dataset.knight)return 'knight:'+button.dataset.knight;
 return controlActions[button.id]||null;
}
function onActionEvent(event){
 const action=findActionTarget(event.target);
 if(action)queueAction(action);
}
document.addEventListener('pointerdown',onActionEvent,true);
document.addEventListener('click',event=>{
 const button=event.target?.closest?.('#sh-prisoner-activate,#sh-prisoner-off');
 if(!button||!runtime.active||runtime.isAuthority||runtime.team!=='survivor')return;
 setTimeout(()=>{
  const ps=window.__shPrisoner?.state;if(!ps)return;
  const red=(ps.redMachines||[]).map(q=>cps.indexOf(q)).filter(i=>i>=0);
  const blue=(ps.blueMachines||[]).map(q=>cps.indexOf(q)).filter(i=>i>=0);
  queueAction({type:'prisonerConfig',yellow:ps.mode==='yellow',red,blue});
 },0);
});

document.addEventListener('keydown',event=>{
 const map={e:'act',r:'skill',' ':'soul',q:'spirit',x:'interact',z:'hAttack'};
 if(map[event.key])queueAction(map[event.key]);
},true);
function sendInput(){
 if(!runtime.active||runtime.isAuthority||!runtime.inputChannel||!runtime.connected||runtime.team!=='survivor')return;
 const t=now();if(t-runtime.lastInputAt<50)return;runtime.lastInputAt=t;
 const packet={user_id:runtime.userId,sequence:++runtime.inputSeq,x:Number(input.x)||0,y:Number(input.y)||0,
  dt:.05,actions:runtime.actions.splice(0,8)};
 runtime.inputChannel.send({type:'broadcast',event:'player_input',payload:packet});
}
function sendSnapshot(){
 if(!runtime.active||!runtime.isAuthority||!runtime.channel||!runtime.connected)return;
 const t=now();if(t-runtime.lastStateAt<100)return;runtime.lastStateAt=t;
 const snapshot=buildSnapshot();
 runtime.channel.send({type:'broadcast',event:'game_state',payload:snapshot});
 if(snapshot.matchState&&!runtime.ending){runtime.ending=true;runtime.client.rpc('sh_match_finish_game',{p_room:runtime.roomId,p_result:snapshot.matchState}).then(({error})=>{if(error)window.__shMultiplayerFinishError=error.message;});runtime.channel.send({type:'broadcast',event:'game_finished',payload:{roomId:runtime.roomId,result:snapshot.matchState}});}
 if(t-runtime.lastPersistAt>1000&&!snapshot.matchState){
  runtime.lastPersistAt=t;
  runtime.client.rpc('sh_match_store_game_state',{p_room:runtime.roomId,p_sequence:snapshot.seq,p_state:snapshot})
   .then(({error})=>{if(error)window.__shMultiplayerPersistError=error.message;});
 }
}
function installGameLoopBridge(){
 if(runtime.originalUpdate)return;
 runtime.originalUpdate=window.update;
 runtime.originalDraw=window.draw;
 if(typeof runtime.originalUpdate==='function'){
  window.update=function(dt){
   if(!runtime.active)return runtime.originalUpdate.apply(this,arguments);
   if(!runtime.isAuthority){sendInput();if(runtime.latestSnapshot)applySnapshot(runtime.latestSnapshot);return;}
   const result=runtime.originalUpdate.apply(this,arguments);
   mapRemoteInputs(dt);sendSnapshot();
   return result;
  };
 }
 if(typeof runtime.originalDraw==='function'){
  window.draw=function(){
   if(runtime.active&&!runtime.isAuthority&&runtime.latestSnapshot)applySnapshot(runtime.latestSnapshot);
   return runtime.originalDraw.apply(this,arguments);
  };
 }
}
async function waitForSubscription(channel,label){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timeout=setTimeout(()=>{if(!settled){settled=true;reject(new Error(label+' 接続がタイムアウトしました'));}},10000);
  channel.subscribe((status,error)=>{
   if(settled)return;
   if(status==='SUBSCRIBED'){settled=true;clearTimeout(timeout);resolve(channel);}
   else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
    settled=true;clearTimeout(timeout);reject(error||new Error(label+' に接続できませんでした：'+status));
   }
  });
 });
}
async function connectChannel(){
 if(runtime.channel){await runtime.client.removeChannel(runtime.channel);runtime.channel=null;}
 if(runtime.inputChannel){await runtime.client.removeChannel(runtime.inputChannel);runtime.inputChannel=null;}
 for(const ch of runtime.inputChannels)await runtime.client.removeChannel(ch);
 runtime.inputChannels=[];
 const topic='sh-game-'+runtime.roomId;
 const channel=runtime.client.channel(topic,{config:{private:true,broadcast:{ack:false,self:false},presence:{key:runtime.userId}}});
 channel.on('broadcast',{event:'game_state'},({payload})=>{
  if(runtime.isAuthority||!payload||payload.version!==1)return;
  if(Number(payload.seq)<=Number(runtime.latestSnapshot?.seq||0))return;
  runtime.latestSnapshot=payload;applySnapshot(payload);
 });
 channel.on('broadcast',{event:'game_finished'},({payload})=>{
  if(payload&&payload.roomId===runtime.roomId)notice('マルチ対戦が終了しました');
 });
 runtime.channel=channel;
 await waitForSubscription(channel,'マルチ対戦チャンネル');
 const receiveInput=(userId,payload)=>{
  if(!runtime.isAuthority||!payload||typeof payload!=='object')return;
  const allowed=runtime.participants.some(p=>humanParticipant(p)&&p.user_id===userId&&p.team==='survivor');
  if(!allowed||userId===runtime.userId)return;
  const previous=runtime.remoteInputs.get(userId);
  if(previous&&Number(payload.sequence)<=Number(previous.sequence))return;
  const safeActions=Array.isArray(payload.actions)?payload.actions.filter(v=>(typeof v==='string'&&(Object.values(controlActions).includes(v)||['rescue','heal','decode','selfheal','vault','board'].includes(v)||/^knight:(up|left|right|down|handle|dance|whetstone|residual|spirit)$/.test(v)))||(v&&typeof v==='object'&&v.type==='prisonerConfig'&&Array.isArray(v.red)&&Array.isArray(v.blue)&&v.red.length<=3&&v.blue.length<=3&&[...v.red,...v.blue].every(i=>Number.isInteger(i)&&i>=0&&i<cps.length))).slice(0,8):[];
  const queuedActions=[...(previous?.actions||[]),...safeActions].slice(-16);
  runtime.remoteInputs.set(userId,{...payload,user_id:userId,x:Math.max(-1,Math.min(1,Number(payload.x)||0)),y:Math.max(-1,Math.min(1,Number(payload.y)||0)),actions:queuedActions,receivedAt:now()});
 };
 if(runtime.isAuthority){
  const remoteSurvivors=runtime.participants.filter(p=>humanParticipant(p)&&p.team==='survivor'&&p.user_id!==runtime.userId);
  for(const participant of remoteSurvivors){
   const input=runtime.client.channel('sh-input-'+runtime.roomId+'-'+participant.user_id,{config:{private:true,broadcast:{ack:false,self:false}}});
   input.on('broadcast',{event:'player_input'},({payload})=>receiveInput(participant.user_id,payload));
   await waitForSubscription(input,'プレイヤー入力チャンネル');
   runtime.inputChannels.push(input);
  }
  runtime.inputChannel=null;
 }else if(runtime.team==='survivor'){
  const input=runtime.client.channel('sh-input-'+runtime.roomId+'-'+runtime.userId,{config:{private:true,broadcast:{ack:false,self:false}}});
  runtime.inputChannel=input;
  await waitForSubscription(input,'操作入力チャンネル');
 }
 runtime.connected=true;
}
async function heartbeat(){
 if(!runtime.active||!runtime.client)return;
 const {data,error}=await runtime.client.rpc('sh_match_game_ping',{p_room:runtime.roomId});
 if(error){window.__shMultiplayerHeartbeatError=error.message;return;}
 const previousAuthority=runtime.authorityId;
 runtime.seq=Math.max(Number(runtime.seq)||0,Number(data?.sequence)||0);
 if(data?.authority_user_id){
  runtime.authorityId=data.authority_user_id;
  runtime.isAuthority=runtime.authorityId===runtime.userId;
  document.body.classList.toggle('sh-multiplayer-authority',runtime.isAuthority);
 }
 if(data?.game_state&&Number(data.sequence)>Number(runtime.latestSnapshot?.seq||0)){
  runtime.latestSnapshot=data.game_state;applySnapshot(data.game_state);
 }
 if(previousAuthority!==runtime.authorityId){
  runtime.connected=false;
  await connectChannel();
  if(runtime.isAuthority){installAuthorityAI();await sendSnapshot();notice('通信ホストを引き継ぎました');}
  else notice('通信ホストが切り替わりました');
 }else if(!runtime.connected){
  await connectChannel();
  if(runtime.isAuthority){installAuthorityAI();await sendSnapshot();}
 }
}
async function startFromLobby({roomId,room,participants,localMember}){
 if(runtime.active&&runtime.roomId===roomId)return true;
 if(runtime.active&&runtime.roomId!==roomId)stop();
 survivorSlots().forEach(a=>{a._shMatchSlot=0;a._shMatchUserId=null;a._shMatchAIId=null;a.multiplayerName=null;a._shRuntimeAIIdentity=null;if(actorOriginalIds.has(a))a.id=actorOriginalIds.get(a);});
 runtime.client=await window.SoulHuntAICloud.getPlayerClient();
 const {data:{user},error}=await runtime.client.auth.getUser();
 if(error||!user)throw error||new Error('認証できませんでした');
 runtime.userId=user.id;runtime.roomId=roomId;runtime.team=localMember.team;
 runtime.localMember=localMember;runtime.participants=participants;runtime.authorityId=room.host_id;
 runtime.isAuthority=runtime.authorityId===runtime.userId;
 runtime.seq=0;runtime.inputSeq=0;runtime.remoteInputs.clear();runtime.actions=[];runtime.latestSnapshot=null;
 runtime.lastInputAt=0;runtime.lastStateAt=0;runtime.lastPersistAt=0;runtime.ending=false;runtime.connected=false;
 const hunter=participants.find(p=>p.team==='hunter');
 const {data:session,error:startError}=await runtime.client.rpc('sh_match_start_game',{p_room:roomId});
 if(startError)throw startError;
 runtime.authorityId=session.authority_user_id;runtime.isAuthority=runtime.authorityId===runtime.userId;
 runtime.seq=Math.max(Number(runtime.seq)||0,Number(session.sequence)||0);
 document.body.classList.toggle('sh-multiplayer-authority',runtime.isAuthority);
 startLocalGame(hunter?.character_id,participants,localMember);
 runtime.active=true;runtime.startedAt=now();installAuthorityAI();installGameLoopBridge();
 if(session.game_state&&Object.keys(session.game_state).length){runtime.latestSnapshot=session.game_state;applySnapshot(session.game_state);}
 try{
  await connectChannel();
  if(runtime.isAuthority){await sendSnapshot();notice('マルチ対戦開始：あなたがホストです');}
  else notice('マルチ対戦開始：同期中');
 }catch(error){
  runtime.connected=false;
  window.__shMultiplayerConnectError=String(error&&error.stack||error);
  notice('マルチ対戦の通信を再接続しています。試合状態は同期を待っています。');
 }
 if(runtime.heartbeatTimer)clearInterval(runtime.heartbeatTimer);
 runtime.heartbeatTimer=setInterval(()=>heartbeat().catch(e=>window.__shMultiplayerHeartbeatError=String(e)),2500);
 return true;
}
function stop(){
 runtime.active=false;runtime.connected=false;
 if(runtime.heartbeatTimer)clearInterval(runtime.heartbeatTimer);
 if(runtime.channel&&runtime.client)runtime.client.removeChannel(runtime.channel);
 if(runtime.inputChannel&&runtime.client)runtime.client.removeChannel(runtime.inputChannel);
 for(const ch of runtime.inputChannels)if(runtime.client)runtime.client.removeChannel(ch);
 runtime.channel=null;runtime.inputChannel=null;runtime.inputChannels=[];runtime.roomId=null;runtime.latestSnapshot=null;
 survivorSlots().forEach(a=>{a._shMatchSlot=0;a._shMatchUserId=null;a._shMatchAIId=null;a.multiplayerName=null;a._shRuntimeAIIdentity=null;if(actorOriginalIds.has(a))a.id=actorOriginalIds.get(a);});
 document.body.classList.remove('sh-multiplayer-match','sh-multiplayer-authority');
}
document.addEventListener('click',e=>{if(e.target?.id==='sh-result-return'&&runtime.active)stop();});
window.SoulHuntMultiplayer={startFromLobby,stop,getState:()=>({active:runtime.active,roomId:runtime.roomId,userId:runtime.userId,authorityId:runtime.authorityId,isAuthority:runtime.isAuthority,connected:runtime.connected,sequence:runtime.seq,participants:runtime.participants.map(p=>({team:p.team,slot:p.slot,character_id:p.character_id,kind:p.kind,name:participantLabel(p)}))})};
})();