(function(){
'use strict';
if(window.SoulHuntMultiplayerRuntime)return;
const actors=()=>[S,ALLY2,ALLY3,ALLY4];
const actorFields=['x','y','sx','sy','soul','soulInitialized','hp','alive','escaped','down','carried','hitInvuln','hitStun','hitFlash','hitBoost','curse','bindTimer','decodeProgress','decodeTargetId','chairProgress','chairCount','struggleProgress','selfHealing','beingHealed','healProgress','rescueProgress','rescueDuration','rescueChairId','elbowCharges','elbowDash','elbowCooldown','doctorProgress','doctorCharges','doctorActive','gamblerStacks','gamblerCD','gamblerPending','gamblerFailure','gamblerReveal','adrenaline','faceX','faceY','role','id','gate','gateOpened','eq','have','en','cd','range','possessedByIvy','ivyPossessionCD','ivyPossessionEnd','soulTarget','soulX','soulY','prevX','prevY'];
const hunterFields=['x','y','sx','sy','soul','soulTimer','stun','mark','attack','attackHit','attackRecovery','attackTargetId','attackStartX','attackStartY','attackState','dirX','dirY','curseRadius','curseDecayDistance','skillTimer','boost','possession','stones','teleportTimer','hitCount','trackingSpirit','trackingTarget','ivySoulDependCD','ivyStoneCD','ivyCarryCD','fourSouls','fourActive','fourTimer','fourRotation','fourMoveCD','formationCD','colorMarks','selectedSoul','fourMoveArmed','judge','type','aiCharacterId'];
let client=null,roomId=null,authorityId=null,me=null,channel=null,ownInputChannel=null,inputChannels=[],heartbeat=null,sendTimer=null,snapshotTimer=null,sequence=0,startedRoom=null,starting=null,remoteInputs=new Map(),lastSnapshotAt=0,finishSent=false,hooked=null;
let config=null,pendingActions=[],inputSession=null,inputSequence=0;
const clone=(v,depth=0)=>{if(v===null||typeof v==='string'||typeof v==='number'||typeof v==='boolean')return v;if(depth>3)return null;if(Array.isArray(v))return v.slice(0,120).map(x=>clone(x,depth+1));if(typeof v==='object'){const o={};for(const [k,x] of Object.entries(v)){if(['ai','decodeTarget','target','owner','actor','occupant','healer','rescueTarget','_shPath','waypoint'].includes(k))continue;if(typeof x!=='function')o[k]=clone(x,depth+1);}return o;}return null;};
const actorForSlot=slot=>{if(config?.team==='hunter')return actors()[slot-1];if(slot===config?.slot)return S;const others=actors().slice(1);const slots=[1,2,3,4].filter(x=>x!==config?.slot);return others[slots.indexOf(slot)]||null;};
const slotForActor=a=>{if(config?.team==='survivor'){if(a===S)return config.slot;const slots=[1,2,3,4].filter(x=>x!==config.slot);return slots[actors().slice(1).indexOf(a)]||0;}return actors().indexOf(a)+1;};
function personaBuild(value){
 if(!value||typeof value!=='object')return null;
 if(value.points&&typeof value.points==='object')return clone(value);
 if(value.personalityBuild?.points)return clone(value.personalityBuild);
 if(value.build?.points)return clone(value.build);
 if(value.persona?.points)return clone(value.persona);
 return null;
}
function serialize(){
 const survivors={};for(let slot=1;slot<=4;slot++){const a=actorForSlot(slot);if(!a)continue;const o={};for(const k of Object.keys(a))if(!['ai','decodeTarget','target','owner','actor','occupant','healer','rescueTarget','_shPath','waypoint'].includes(k)&&a[k]!==undefined)o[k]=clone(a[k]);o.decodeTargetIndex=Array.isArray(cps)?cps.indexOf(a.decodeTarget||a.ai?.decodeTarget):-1;survivors[slot]=o;}
 const h={};for(const k of Object.keys(HN))if(HN[k]!==undefined)h[k]=clone(HN[k]);
 const ciphers=Array.isArray(cps)?cps.map(q=>({x:q.x,y:q.y,p:q.p,done:!!q.done,locked:!!q.locked})): [];
 const props=Array.isArray(boards)?boards.map(q=>({x:q.x,y:q.y,w:q.w,h:q.h,down:!!q.down,broken:!!q.broken,falling:!!q.falling,fallElapsed:q.fallElapsed,fallSpeed:q._shFallSpeed})): [];
 return {protocol:1,at:Date.now(),sequence:++sequence,phase:typeof state==='string'?state:'play',time:Number(time)||0,presence:Number(presence)||0,hunter:h,survivors,ciphers,boards:props,team:window.soulHuntTeamState?.getMultiplayerState?.()||null,result:window.__shMatchResult||null};
}
function applySnapshot(s){
 if(!s||s.protocol!==1||!s.survivors)return false;
 for(let slot=1;slot<=4;slot++){const a=actorForSlot(slot),v=s.survivors[slot];if(!a||!v)continue;for(const [k,value] of Object.entries(v))if(k!=='decodeTargetIndex')a[k]=clone(value);if(Number.isInteger(v.decodeTargetIndex)&&v.decodeTargetIndex>=0&&Array.isArray(cps)){a.decodeTarget=cps[v.decodeTargetIndex]||null;a.ai=a.ai||{};a.ai.decodeTarget=a.decodeTarget;}}
 if(s.hunter)for(const [k,value] of Object.entries(s.hunter))HN[k]=clone(value);
 if(Array.isArray(s.ciphers)&&Array.isArray(cps))s.ciphers.forEach((v,i)=>{const q=cps[i];if(q){q.p=Number(v.p)||0;q.done=!!v.done;q.locked=!!v.locked;}});
 if(Array.isArray(s.boards)&&Array.isArray(boards))s.boards.forEach((v,i)=>{const q=boards[i];if(q){q.down=!!v.down;q.broken=!!v.broken;q.falling=!!v.falling;q.fallElapsed=Number(v.fallElapsed)||0;if(v.fallSpeed!==undefined)q._shFallSpeed=v.fallSpeed;}});
 if(s.team)window.soulHuntTeamState?.applyMultiplayerState?.(s.team);
 if(Number.isFinite(s.time))time=s.time;if(Number.isFinite(s.presence))presence=s.presence;
 if(Number.isFinite(s.sequence))sequence=Math.max(sequence,s.sequence);
 if(s.phase&&['win','lose','draw'].includes(s.phase))state=s.phase;
 if(s.result){const old=window.__shMatchResult;const isNew=!old||old.winner!==s.result.winner||old.reason!==s.result.reason||old.escaped!==s.result.escaped||old.eliminated!==s.result.eliminated;if(isNew){window.__shMatchResult=s.result;window.dispatchEvent(new CustomEvent('sh-multiplayer-result',{detail:s.result}));}}
 lastSnapshotAt=Date.now();return true;
}
function replaceObject(target,source){for(const k of Object.keys(target))if(!Object.prototype.hasOwnProperty.call(source,k))delete target[k];Object.assign(target,source);}
function withRemoteSurvivor(actor,callback){
 if(!actor||typeof callback!=='function')return false;
 const team=window.soulHuntTeamState,oldRole=playerRole,oldVisual=survivorVisual;
 const savedS=Object.assign({},S),savedActor=actor===S?null:Object.assign({},actor);
 const worldBefore=team?.getMultiplayerState?.()||null;
 try{
  if(actor!==S){replaceObject(S,savedActor);replaceObject(actor,savedS);if(worldBefore)team.applyMultiplayerState(worldBefore);}
  playerRole='survivor';survivorVisual=String(actor.role||'itako');
  return callback();
 }finally{
  const worldAfter=team?.getMultiplayerState?.()||worldBefore;
  if(actor!==S){const changed=Object.assign({},S);replaceObject(actor,changed);replaceObject(S,savedS);if(worldAfter)team.applyMultiplayerState(worldAfter);}
  playerRole=oldRole;survivorVisual=oldVisual;
 }
}
function executeRemoteAction(actor,action){
 const id=String(actor?.role||'itako'),rt=window.SoulHuntCharacterRuntime,team=window.soulHuntTeamState;
 if(!actor)return;
 // Replay the real game control on the authority while S/player role are scoped to this remote survivor.
 const controlIds={soul:'soul',soulReturn:'soulReturn',act:'act',skill:'skill',spirit:'spirit',mirror:'mirror',gate:'gate',decode:'interact',rescue:'sh-rescue-action',heal:'sh-heal-action',selfheal:'sh-selfheal-action',board:'sh-board-action',vault:'sh-vault-action'};
 const controlId=controlIds[action];
 if(controlId){const dispatched=withRemoteSurvivor(actor,()=>{const button=typeof document!=='undefined'?document.getElementById(controlId):null;if(!button)return false;const wasDisabled=button.disabled;button.disabled=false;try{button.click();return true;}finally{button.disabled=wasDisabled;}});if(dispatched)return;}

 if(action.startsWith('knight:')){window.__shKnight?.useExtraFor?.(actor,action.slice(7));}
 else if(action.startsWith('knight-direction:')){window.__shKnight?.swipeFor?.(actor,action.slice(17));}
 else if(action==='skill'&&rt){
  const used=withRemoteSurvivor(actor,()=>rt.invokeFor('survivor',id,'newSkill',S));
  if(!used){const hp=HN.soul?{x:HN.sx,y:HN.sy}:HN,near=Math.hypot(actor.x-hp.x,actor.y-hp.y),bodyDist=Math.hypot(actor.x-HN.x,actor.y-HN.y);const ctx={dt:.016,threat:near<420,near,bodyDist,skillUse:.8,useRangeChecks:true,autoSkillCD:0,hasTarget:true,cooldownBySkill:{explore:5,runner:5,heal:5,decoy:5}};rt.invokeFor('survivor',id,'aiSkill',actor,ctx);}
 }else if(action==='soul'&&typeof soul==='function'){withRemoteSurvivor(actor,()=>soul());}
 else if((action==='act'||action==='rescue')&&team?.tryRescue){if(!team.tryRescue(actor)&&team.getHealTarget){const target=team.getHealTarget(actor);if(target){target.beingHealed=true;target.healBy='ai';target.healerId=actor.id;target.healAnchorX=actor.x;target.healAnchorY=actor.y;}}}
 else if(action==='heal'&&team?.getHealTarget){const target=team.getHealTarget(actor);if(target){target.beingHealed=true;target.healBy='ai';target.healerId=actor.id;target.healAnchorX=actor.x;target.healAnchorY=actor.y;}}
 else if(action==='selfheal'&&actor.down&&!actor.selfHealUsed){actor.selfHealUsed=true;actor.selfHealing=true;actor.healProgress=0;}
 else if(action==='decode'){actor.ai=actor.ai||{};actor.ai.mode='decode';actor.ai.decodeTarget=cps.filter(q=>!q.done).sort((a,b)=>Math.hypot(actor.x-a.x,actor.y-a.y)-Math.hypot(actor.x-b.x,actor.y-b.y))[0]||null;const remote=remoteInputs.get(slotForActor(actor));if(remote){remote.forceAI=true;remote.mode='decode';}}
 else if(action==='board'&&Array.isArray(boards)){const board=boards.filter(b=>!b.down&&!b.broken).sort((a,b)=>Math.hypot(actor.x-(a.x+a.w/2),actor.y-(a.y+a.h/2))-Math.hypot(actor.x-(b.x+b.w/2),actor.y-(b.y+b.h/2)))[0];if(board&&Math.hypot(actor.x-(board.x+board.w/2),actor.y-(board.y+board.h/2))<95)window.dropSoulHuntPallet?.(board,actor);}
 else if(action==='vault')window.beginWindowVault?.(actor);
 else if(action==='spirit'&&rt)rt.invokeFor('survivor',id,'aiSoulMove',actor,{dt:.016,manual:true});
 else if(action==='mirror'&&rt){const hp=HN.soul?{x:HN.sx,y:HN.sy}:HN,near=Math.hypot(actor.x-hp.x,actor.y-hp.y);rt.invokeFor('survivor',id,'aiSkill',actor,{dt:.016,threat:near<420,near,bodyDist:Math.hypot(actor.x-HN.x,actor.y-HN.y),skillUse:1,useRangeChecks:true,autoSkillCD:0,hasTarget:true});}
 else if(action==='gate'){actor.ai=actor.ai||{};actor.ai.mode='gate';const remote=remoteInputs.get(slotForActor(actor));if(remote){remote.forceAI=true;remote.mode='gate';}}
}
function installActionCapture(){
 if(window.__SH_MULTIPLAYER_ACTION_CAPTURE)return;window.__SH_MULTIPLAYER_ACTION_CAPTURE=true;
 const map={soul:'soul',soulReturn:'soulReturn',act:'act',skill:'skill',spirit:'spirit',mirror:'mirror',gate:'gate',interact:'decode','sh-rescue-action':'rescue','sh-heal-action':'heal','sh-selfheal-action':'selfheal','sh-board-action':'board','sh-vault-action':'vault'};
 document.addEventListener('click',e=>{if(!config||config.team!=='survivor'||config.isAuthority)return;const el=e.target?.closest?.('[id]');if(el?.id==='sh-knight-sword'&&window.__SH_MULTIPLAYER_BLOCK_KNIGHT_CLICK){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();window.__SH_MULTIPLAYER_BLOCK_KNIGHT_CLICK=false;return;}const knight=e.target?.closest?.('[data-knight]'),direction=e.target?.closest?.('[data-knight-direction]');let action=knight?'knight:'+knight.dataset.knight:direction?'knight-direction:'+direction.dataset.knightDirection:(el&&map[el.id]);if(!action)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();pendingActions.push(action);const menu=document.getElementById('sh-knight-direction-menu');if(menu&&direction)menu.style.display='none';},{capture:true});
 document.addEventListener('pointerup',e=>{if(!config||config.team!=='survivor'||config.isAuthority)return;const el=e.target?.closest?.('#sh-knight-sword');if(!el||!window.__shKnightGuideMoved)return;const dir=window.__shKnightGuideDirection||'up';e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();pendingActions.push('knight-direction:'+dir);window.__SH_MULTIPLAYER_BLOCK_KNIGHT_CLICK=true;setTimeout(()=>{window.__SH_MULTIPLAYER_BLOCK_KNIGHT_CLICK=false;},500);try{const cancel=new PointerEvent('pointercancel',{pointerId:e.pointerId,bubbles:true});el.dispatchEvent(cancel);}catch(_){}},{capture:true});
 window.addEventListener('keydown',e=>{if(!config||config.team!=='survivor'||config.isAuthority||e.repeat)return;const key=String(e.key||'').toLowerCase(),action=({' ':'soul',e:'act',r:'skill',q:'spirit',f:'mirror',g:'gate',x:'decode'})[key];if(!action)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();pendingActions.push(action);},{capture:true});
}
function installAIHook(){
 const fn=window.updateSecondSurvivorAI;if(typeof fn!=='function'||fn===hooked)return;
 const wrapped=function(dt,target){
  const a=target||ALLY2,id=slotForActor(a),remote=remoteInputs.get(id);
  if(config?.isAuthority&&remote&&Date.now()-remote.at<1800){
   remote.actions.length=0;
   const dx=Number(remote.x)||0,dy=Number(remote.y)||0,l=Math.hypot(dx,dy);
   if(remote.forceAI||((remote.mode==='decode'||remote.mode==='gate')&&l<.04)){remote.forceAI=false;return fn.apply(this,arguments);}
   if(l>.04)remote.mode='manual';
   const hp=HN.soul?{x:HN.sx,y:HN.sy}:HN,threatDistance=Math.hypot(a.x-hp.x,a.y-hp.y);
   const ctx={dt,speed:116,threatDistance,threat:threatDistance<360,strictStop:false,skip:false,skipMovement:false};
   const rt=window.SoulHuntCharacterRuntime,character=String(a.role||'itako');
   if(rt){rt.invokeFor('survivor',character,'aiTimers',a,ctx);rt.invokeFor('survivor',character,'aiMovement',a,ctx);}
   if(l>.04&&!ctx.skip&&!ctx.skipMovement){const speed=Number(ctx.speed)||116;moveSmart(a,dx,dy,speed,dt);a.faceX=dx/l;a.faceY=dy/l;}
   if(rt)rt.invokeFor('survivor',character,'aiMovementPost',a,ctx);
   return;
  }
  return fn.apply(this,arguments);
 };
 wrapped.__shMultiplayerRemoteHook=true;window.updateSecondSurvivorAI=wrapped;hooked=wrapped;
}
function installInputChannel(member){
 if(member.team!=='survivor'||!member.user_id||member.user_id===me)return;
 const topic='sh-input-'+roomId+'-'+member.user_id;
 const ch=client.channel(topic,{config:{private:true}});
 ch.on('broadcast',{event:'input'},msg=>{const p=msg?.payload;if(!p||p.user_id!==member.user_id)return;let current=remoteInputs.get(member.slot);if(!current||current.session!==p.session)current={session:p.session,seq:0,actions:[]};const seq=Number(p.seq)||0;if(seq<=current.seq)return;current.seq=seq;current.x=Number(p.x)||0;current.y=Number(p.y)||0;current.at=Date.now();if(Array.isArray(p.actions)){const actor=actorForSlot(member.slot);for(const action of p.actions.slice(0,8)){try{executeRemoteAction(actor,String(action));}catch(e){window.__SH_MULTIPLAYER_LAST_ACTION_ERROR=String(e?.message||e);}}}remoteInputs.set(member.slot,current);});
 ch.subscribe();inputChannels.push(ch);
}
async function sendInput(){
 if(!config||config.team!=='survivor'||!ownInputChannel)return;
 const p={user_id:me,session:inputSession,seq:++inputSequence,x:Number(input.x)||0,y:Number(input.y)||0,at:Date.now(),actions:pendingActions.splice(0,4)};
 try{await ownInputChannel.send({type:'broadcast',event:'input',payload:p});}catch(_){}
}
async function ping(){
 if(!client||!roomId)return;
 try{
  const {data,error}=await client.rpc('sh_match_game_ping',{p_room:roomId});if(error)throw error;
  if(!data)return;
  const next=data.authority_user_id;
  if(next&&next!==authorityId){
   authorityId=next;config.isAuthority=next===me;window.__SH_MULTIPLAYER_REPLICA=!config.isAuthority;
   if(data.game_state&&data.game_state.protocol===1)applySnapshot(data.game_state);
   if(config.isAuthority){for(const m of config.members)installInputChannel(m);if(!snapshotTimer)snapshotTimer=setInterval(publishSnapshot,100);installAIHook();}
   else{if(snapshotTimer){clearInterval(snapshotTimer);snapshotTimer=null;}for(const ch of inputChannels)client.removeChannel(ch);inputChannels=[];}
   window.__SH_MULTIPLAYER_STATUS={roomId,authorityId,isAuthority:config.isAuthority,protocol:1};
  }
  if(data.game_state&&Number(data.sequence)>sequence)applySnapshot(data.game_state);
 }catch(e){window.__SH_MULTIPLAYER_LAST_ERROR=String(e?.message||e);}
}
async function publishSnapshot(){
 if(!config?.isAuthority||!channel)return;
 const snap=serialize();
 try{await channel.send({type:'broadcast',event:'state',payload:snap});}catch(e){window.__SH_MULTIPLAYER_LAST_ERROR=String(e?.message||e);}
 if(snap.sequence%5===0){try{await client.rpc('sh_match_store_game_state',{p_room:roomId,p_sequence:snap.sequence,p_state:snap});}catch(e){window.__SH_MULTIPLAYER_LAST_ERROR=String(e?.message||e);}}
 if(snap.result&&!finishSent){finishSent=true;try{await client.rpc('sh_match_finish_game',{p_room:roomId,p_result:snap.result});}catch(e){finishSent=false;window.__SH_MULTIPLAYER_LAST_ERROR=String(e?.message||e);}}
}
async function start(c){
 if(!c||!c.roomId||!c.members||!c.me)return false;
 if(startedRoom===c.roomId&&config)return true;
 if(starting)return starting;
 starting=(async()=>{
  await stop();config=c;roomId=c.roomId;me=c.me;inputSession=String(Date.now())+'-'+Math.random().toString(36).slice(2);inputSequence=0;client=c.client||await window.SoulHuntAICloud.getPlayerClient();
  const result=await client.rpc('sh_match_start_game',{p_room:roomId});if(result.error)throw result.error;
  authorityId=result.data.authority_user_id;config.isAuthority=authorityId===me;
  playerRole=c.team;hunterVisual=c.hunter.character_id;
  startMatch(hunterVisual);
  survivorVisual=c.team==='survivor'?c.mine.character_id:(c.members.find(x=>x.team==='survivor'&&x.slot===1)?.character_id||'itako');
  const ordered=c.members.filter(x=>x.team==='survivor').sort((a,b)=>a.slot-b.slot);
  for(let slot=1;slot<=4;slot++){
   const m=ordered.find(x=>x.slot===slot),a=actorForSlot(slot);if(!a||!m)continue;
   a.role=m.character_id;a.id='s'+slot;a.aiPersonalityBuild=personaBuild(m.persona);
   const p=m.persona||{},profile=m.profile||{};
   a.aiPersonality=p.name||profile.personality||'マイペース';a.aiProfile={...profile,personality:a.aiPersonality,style:p.style||profile.style||'adaptive',egoist:!!p.egoist,traits:p.traits||profile.traits||{}};
   a.aiAccountName=profile.name||p.name||'';
   a.ai=a.ai||{};a.ai.profile=a.aiProfile;a.ai.personality=a.aiPersonality;
  }
  HN.aiPersonalityBuild=personaBuild(c.hunter.persona);
  HN.aiPersonality=c.hunter.persona?.name||c.hunter.profile?.personality||'マイペース';
  HN.aiProfile={...(c.hunter.profile||{}),personality:HN.aiPersonality,style:c.hunter.persona?.style||'adaptive',egoist:!!c.hunter.persona?.egoist,traits:c.hunter.persona?.traits||c.hunter.profile?.traits||{}};
  HN.aiAccountName=c.hunter.profile?.name||c.hunter.persona?.name||'';
  if(c.team==='survivor'){S.role=c.mine.character_id;S.id='s'+c.mine.slot;S.aiPersonalityBuild=personaBuild(c.mine.persona);}
  if(config.isAuthority){window.__SH_MULTIPLAYER_REPLICA=false;for(const m of c.members)installInputChannel(m);}else{window.__SH_MULTIPLAYER_REPLICA=true;if(c.team==='survivor'){ownInputChannel=client.channel('sh-input-'+roomId+'-'+me,{config:{private:true}});ownInputChannel.subscribe();}}
  channel=client.channel('sh-game-'+roomId,{config:{private:true}});
  channel.on('broadcast',{event:'state'},msg=>{const snapshot=msg?.payload;if(!config?.isAuthority&&snapshot&&Number(snapshot.sequence)>sequence)applySnapshot(snapshot);});
  await new Promise(resolve=>{let done=false;const t=setTimeout(()=>{if(!done){done=true;resolve();}},2500);channel.subscribe(status=>{if(status==='SUBSCRIBED'&&!done){done=true;clearTimeout(t);resolve();}});});
  const {data:initialState,error:initialStateError}=await client.rpc('sh_match_game_ping',{p_room:roomId});
  if(initialStateError)window.__SH_MULTIPLAYER_LAST_ERROR=String(initialStateError.message||initialStateError);
  if(initialState?.game_state?.protocol===1)applySnapshot(initialState.game_state);
  installActionCapture();sendTimer=setInterval(sendInput,50);heartbeat=setInterval(ping,4000);
  if(config.isAuthority){snapshotTimer=setInterval(publishSnapshot,100);installAIHook();}
  startedRoom=roomId;window.__SH_MULTIPLAYER_STATUS={roomId,authorityId,isAuthority:config.isAuthority,protocol:1};
  return true;
 })().finally(()=>{starting=null;});
 return starting;
}
async function stop(){
 [sendTimer,heartbeat,snapshotTimer].forEach(t=>{if(t)clearInterval(t);});sendTimer=heartbeat=snapshotTimer=null;
 if(channel&&client)try{await client.removeChannel(channel);}catch(_){}channel=null;
 if(ownInputChannel&&client)try{await client.removeChannel(ownInputChannel);}catch(_){}ownInputChannel=null;
 for(const ch of inputChannels)if(client)try{await client.removeChannel(ch);}catch(_){}inputChannels=[];
 roomId=null;authorityId=null;config=null;remoteInputs.clear();startedRoom=null;finishSent=false;window.__SH_MULTIPLAYER_REPLICA=false;window.__SH_MULTIPLAYER_STATUS=null;
}
window.SoulHuntMultiplayerRuntime={start,stop,serialize,applySnapshot,get status(){return window.__SH_MULTIPLAYER_STATUS||null;}};
})();