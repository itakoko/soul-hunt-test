/* Soul Hunt — Nurse hunter runtime (test branch).
 * Isolated state, input controls, skill effects, AI decisions and visual overlay.
 */
(function(root){
 'use strict';
 if(root.__SH_NURSE_RUNTIME_V1__)return;
 root.__SH_NURSE_RUNTIME_V1__=true;
 const ID='nurse',runtime=root.SoulHuntCharacterRuntime;
 const bridge=()=>root.__SH_NURSE_BRIDGE__||null;
 const now=()=>performance.now();
 const fresh=()=>({blinkCharges:2,blinkCd:0,blinkChainUntil:0,blinkMaxApplied:false,blinkChainCount:0,blinkCharge:0,blinkCharging:false,aiBlinkCharge:0,aiBlinkCharging:false,aiBlinkDx:1,aiBlinkDy:0,aiBlinkNeed:0,
  ampules:3,ampuleCd:0,ampuleRecoveries:[],projectiles:[],adrenalineCd:0,adrenalineUntil:0,
  mistCd:0,mists:[],silenceCd:0,extraWarpReady:false,extraWarpUntil:0,hitMarks:new Map(),lastAim:{x:1,y:0}});
 const state=()=>{const b=bridge(),h=b&&b.hunter();if(!h)return null;if(!h.nurse||typeof h.nurse!=='object')h.nurse=fresh();const n=h.nurse;Object.keys(fresh()).forEach(k=>{if(n[k]===undefined)n[k]=fresh()[k];});return n;};
 const active=()=>{const b=bridge();return !!b&&b.state()==='play'&&b.hunterId()==='nurse';};
 const human=()=>active()&&bridge().playerRole()==='hunter';
 const clamp=(v,a,z)=>Math.max(a,Math.min(z,v));
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const facing=()=>{const b=bridge(),h=b&&b.hunter();if(!h)return{x:1,y:0};let dx=Number(h.dirX)||0,dy=Number(h.dirY)||0,l=Math.hypot(dx,dy);if(l<.05){dx=1;dy=0;l=1;}return{x:dx/l,y:dy/l};};
 const alive=v=>v&&v.alive!==false&&!v.escaped&&!v.down&&Number(v.hp)>0;
 function say(t){const b=bridge();if(b)b.say(t);}
 function setPresence(){const b=bridge();if(!b)return;const h=b.hunter();h.hitCount=(Number(h.hitCount)||0)+1;b.setPresence(h.hitCount>=5?2:(h.hitCount>=2?1:0));}
 function slow(v,seconds,therapy=true,mark=false){const n=state();if(!n||!v)return;const t=now();v._shNurseSlowUntil=Math.max(Number(v._shNurseSlowUntil)||0,t+seconds*1000);if(therapy)v._shNurseTreatmentSlowUntil=Math.max(Number(v._shNurseTreatmentSlowUntil)||0,t+15000);if(mark)v._shNurseMarked=true;}
 function damage(v,seconds,mark=false){const b=bridge();if(!b||!alive(v))return false;const ok=b.damage(v,.5);if(ok){slow(v,seconds,true,mark);setPresence();}return ok;}
 function inSegment(p,a,z,r){const dx=z.x-a.x,dy=z.y-a.y,l2=dx*dx+dy*dy;if(l2<1)return dist(p,a)<=r;const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l2,0,1);return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy))<=r;}
 function targets(){const b=bridge();return b?b.survivors():[];}
 function blinkRange(){const b=bridge(),n=state();return 300*((b&&b.presence()>=2)?1.3:1)*(n&&n.adrenalineUntil>now()?1:1);}
 function blinkTo(dx,dy,charge=1){
  const b=bridge(),n=state();if(!b||!n||!active())return false;
  const h=b.hunter();if(h.stun>0||n.blinkCharges<=0||n.blinkCd>0||h.soul||h.fourControl)return false;
  let l=Math.hypot(dx,dy);if(l<.01){const f=facing();dx=f.x;dy=f.y;l=1;}dx/=l;dy/=l;
  const start={x:h.x,y:h.y},max=blinkRange(),length=max*(.35+.65*clamp(charge,0,1));
  const end={x:clamp(start.x+dx*length,22,b.map().w-22),y:clamp(start.y+dy*length,22,b.map().h-22)};
  let soulCross=null;
  for(const v of targets()){
   if(!alive(v))continue;
   if(v.soul&&Number.isFinite(v.sx)&&inSegment({x:v.sx,y:v.sy},start,end,22))soulCross=v;
   if(!v.soul&&inSegment({x:v.x,y:v.y},start,end,22)){
    const markKey=String(v.id||targets().indexOf(v));
    if(n.hitMarks.get(markKey)!==n.blinkChainCount+1){damage(v,1.2);n.hitMarks.set(markKey,n.blinkChainCount+1);}
   }
  }
  h.x=end.x;h.y=end.y;h.dirX=dx;h.dirY=dy;
  n.blinkCharges--;n.blinkChainCount++;
  const chained=n.blinkChainCount>=2;
  n.blinkChainUntil=now()+2500;
  if(n.blinkCharges<=0){n.blinkCd=7;n.blinkCharges=0;}
  const fatigue=(b.presence()>=2&&n.blinkChainCount>=3)?2.0:(chained?1.5:1.0);h.stun=Math.max(Number(h.stun)||0,fatigue*(n.adrenalineUntil>now() ? 0.5 : 1));
  if(soulCross){
   n.extraWarpReady=true;n.extraWarpUntil=now()+4000;
   const v=soulCross,side={x:-dy,y:dx},body={x:v.x+side.x*64,y:v.y+side.y*64};
   h.x=clamp(body.x,22,b.map().w-22);h.y=clamp(body.y,22,b.map().h-22);
   n.extraWarpReady=false;
   say('霊体の摘出：魂の記録座標を逆辿りしました');
  }
  return true;
 }
 function releaseBlink(){
  const n=state();if(!n||!n.blinkCharging)return false;
  const b=bridge(),h=b&&b.hunter();if(!h)return false;
  n.blinkCharging=false;const duration=Math.max(.01,n.blinkCharge),factor=n.adrenalineUntil>now()?1.5:1;
  const charge=clamp(duration/1.2,0,1);n.blinkCharge=0;
  const f=facing();return blinkTo(f.x,f.y,charge);
 }
 function fireAmpule(dx,dy){
  const n=state(),b=bridge();if(!n||!b||!active()||n.ampules<=0||n.ampuleCd>0)return false;
  const f=facing();dx=Number(dx)||f.x;dy=Number(dy)||f.y;const l=Math.hypot(dx,dy)||1;
  n.projectiles.push({x:b.hunter().x,y:b.hunter().y,dx:dx/l,dy:dy/l,remaining:256,age:0,hit:new Set()});
  n.ampules--;n.ampuleCd=4;n.ampuleRecoveries.push(12);return true;
 }
 function updateProjectile(p,dt,n,b){
  const step=560*dt,from={x:p.x,y:p.y},travel=Math.min(step,p.remaining),to={x:p.x+p.dx*travel,y:p.y+p.dy*travel};
  for(let k=1;k<=Math.max(1,Math.ceil(travel/8));k++){
   const t=k/Math.max(1,Math.ceil(travel/8)),q={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};
   if(b.wallBlocked(q.x,q.y))return false;
   for(const v of targets()){
    if(!alive(v))continue;
    const point=v.soul?{x:v.sx,y:v.sy}:{x:v.x,y:v.y};
    if(dist(point,q)<=19){
     if(v.soul){b.returnSoul(v);v._shNurseBodyRevealUntil=now()+2500;slow(v,1.5,true,true);say('鎮静剤命中：魂を本体へ引き戻しました');}
     else{damage(v,1.5,true);v._shNurseBodyRevealUntil=now()+2500;}
     return false;
    }
   }
  }
  p.x=to.x;p.y=to.y;p.remaining-=travel;p.age+=dt;return p.remaining>0&&p.age<1.2;
 }
 function castMist(){
  const n=state(),b=bridge();if(!n||!b||!active()||b.presence()<1||n.mistCd>0)return false;
  const f=facing(),h=b.hunter(),cx=clamp(h.x+f.x*192,32,b.map().w-32),cy=clamp(h.y+f.y*192,32,b.map().h-32);
  n.mists.push({x:cx,y:cy,r:128,ttl:8});n.mistCd=20;return true;
 }
 function useAdrenaline(){
  const n=state(),b=bridge();if(!n||!b||!active()||b.presence()<1||n.adrenalineCd>0)return false;
  n.adrenalineCd=22;n.adrenalineUntil=now()+6000;return true;
 }
 function silence(){
  const n=state(),b=bridge();if(!n||!b||!active()||b.presence()<2||n.silenceCd>0)return false;
  const h=b.hunter(),eligible=targets().filter(v=>alive(v)&&dist(h,v)<=320&&((Number(v.hp)||0)<2||v._shNurseMarked===true));
  eligible.forEach(v=>{v._shNurseSilencedUntil=now()+1800;});
  n.silenceCd=24;return eligible.length>0;
 }
 function insideMist(v,n){return n.mists.some(m=>m.ttl>0&&dist(v,m)<=m.r);}
 function update(dt){
  const n=state(),b=bridge();if(!n||!b||!active())return;
  n.blinkCd=Math.max(0,n.blinkCd-dt);if(b.presence()>=2&&!n.blinkMaxApplied){n.blinkMaxApplied=true;if(n.blinkCharges<=0){n.blinkCharges=1;n.blinkCd=0;}else n.blinkCharges=Math.min(3,n.blinkCharges+1);}if(n.blinkCd<=0&&n.blinkCharges<=0)n.blinkCharges=b.presence()>=2?3:2;n.ampuleCd=Math.max(0,n.ampuleCd-dt);n.adrenalineCd=Math.max(0,n.adrenalineCd-dt);n.mistCd=Math.max(0,n.mistCd-dt);n.silenceCd=Math.max(0,n.silenceCd-dt);
  if(n.blinkChainUntil&&now()>n.blinkChainUntil){if(n.blinkCharges>0){n.blinkCharges=0;n.blinkCd=7;}n.blinkChainCount=0;n.hitMarks.clear();}
  if(n.blinkCharging)n.blinkCharge=Math.min(1.2,n.blinkCharge+dt*(n.adrenalineUntil>now()?1.5:1));
  if(n.aiBlinkCharging){
   n.aiBlinkCharge=Math.min(n.aiBlinkNeed,n.aiBlinkCharge+dt);
   if(n.aiBlinkCharge>=n.aiBlinkNeed){
    const fired=blinkTo(n.aiBlinkDx,n.aiBlinkDy,n.aiBlinkNeed/1.2);
    n.aiBlinkCharging=false;n.aiBlinkCharge=0;n.aiBlinkNeed=0;
    if(fired)n.aiBlinkLastAt=now();
   }
  }
  n.ampuleRecoveries=n.ampuleRecoveries.map(v=>v-dt);
  while(n.ampuleRecoveries.length&&n.ampuleRecoveries[0]<=0){n.ampuleRecoveries.shift();n.ampules=Math.min(3,n.ampules+1);}
  n.mists=n.mists.map(m=>({...m,ttl:m.ttl-dt})).filter(m=>m.ttl>0);
  n.projectiles=n.projectiles.filter(p=>updateProjectile(p,dt,n,b));
  if(n.adrenalineUntil>now()){
   // The movement wrapper applies the 15% boost only to the active Nurse hunter.
  }
  for(const v of targets()){
   if(!v)continue;
   if(insideMist(v,n)){v._shNurseMistSlowUntil=Math.max(Number(v._shNurseMistSlowUntil)||0,now()+180);}
   if(Number(v._shNurseSilencedUntil)>now()){v._shNurseSkillSealed=true;}else v._shNurseSkillSealed=false;
  }
 }
 function drawNurse(ctx,x,y,scale=1,angle=0){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.fillStyle='rgba(0,0,0,.30)';ctx.beginPath();ctx.ellipse(0,17,17,6,0,0,Math.PI*2);ctx.fill();
  // Dark shoes and stockings.
  ctx.fillStyle='#382f34';ctx.fillRect(-9,10,6,8);ctx.fillRect(3,10,6,8);
  ctx.fillStyle='#b8a5a2';ctx.fillRect(-8,4,5,8);ctx.fillRect(3,4,5,8);
  // Faded white nurse dress with a muted red hem and apron.
  ctx.fillStyle='#e8e1da';ctx.strokeStyle='#8e5d5a';ctx.lineWidth=1.4;
  ctx.beginPath();ctx.moveTo(-8,-10);ctx.lineTo(-14,7);ctx.lineTo(-10,14);ctx.lineTo(10,14);ctx.lineTo(14,7);ctx.lineTo(8,-10);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#a94d55';ctx.beginPath();ctx.moveTo(-11,8);ctx.lineTo(11,8);ctx.lineTo(10,13);ctx.lineTo(-10,13);ctx.closePath();ctx.fill();
  ctx.fillStyle='#f5eee8';ctx.beginPath();ctx.moveTo(-6,-8);ctx.lineTo(0,-2);ctx.lineTo(6,-8);ctx.lineTo(5,6);ctx.lineTo(-5,6);ctx.closePath();ctx.fill();ctx.stroke();
  // Sleeves and gloved hands.
  ctx.fillStyle='#ded6d0';ctx.beginPath();ctx.moveTo(-8,-8);ctx.lineTo(-16,-2);ctx.lineTo(-12,4);ctx.lineTo(-5,0);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(8,-8);ctx.lineTo(16,-2);ctx.lineTo(12,4);ctx.lineTo(5,0);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#eee9e4';ctx.beginPath();ctx.arc(-13,4,3,0,Math.PI*2);ctx.arc(13,4,3,0,Math.PI*2);ctx.fill();
  // Dark auburn hair and pale face.
  ctx.fillStyle='#49343a';ctx.beginPath();ctx.arc(0,-17,10,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#e8d6ce';ctx.beginPath();ctx.arc(0,-17,7,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#5c4144';ctx.beginPath();ctx.moveTo(-8,-18);ctx.quadraticCurveTo(-12,-7,-7,-5);ctx.lineTo(-5,-13);ctx.moveTo(8,-18);ctx.quadraticCurveTo(12,-7,7,-5);ctx.lineTo(5,-13);ctx.fill();
  ctx.fillStyle='#49343a';ctx.fillRect(-1,-18,2,1);
  // Nurse cap and red medical cross.
  ctx.fillStyle='#f5eee8';ctx.strokeStyle='#9b7773';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(-9,-23);ctx.lineTo(-7,-31);ctx.lineTo(7,-31);ctx.lineTo(9,-23);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#b94f5d';ctx.fillRect(-1.5,-29,3,7);ctx.fillRect(-5,-26,10,2.5);
  // Oversized brass syringe, with a visible barrel, plunger and needle.
  ctx.strokeStyle='#a77b3e';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(10,-5);ctx.lineTo(24,-18);ctx.stroke();
  ctx.strokeStyle='#ead19a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(13,-8);ctx.lineTo(21,-16);ctx.stroke();
  ctx.strokeStyle='#6b4b2c';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(8,-3);ctx.lineTo(12,-7);ctx.moveTo(22,-17);ctx.lineTo(27,-22);ctx.stroke();
  ctx.strokeStyle='#d7dce0';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(27,-22);ctx.lineTo(31,-26);ctx.stroke();
  // Blue glass sedative ampoule in the opposite hand.
  ctx.fillStyle='rgba(91,190,239,.85)';ctx.strokeStyle='#d5f2ff';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(-15,1);ctx.lineTo(-18,-4);ctx.lineTo(-18,-10);ctx.lineTo(-14,-10);ctx.lineTo(-14,-4);ctx.lineTo(-12,1);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#c8efff';ctx.fillRect(-17,-12,4,2);
  ctx.restore();
 }
 let overlay=null,overlayCtx=null;
 function ensureOverlay(){if(overlay)return;overlay=document.createElement('canvas');overlay.id='sh-nurse-world-overlay';Object.assign(overlay.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',zIndex:'7',pointerEvents:'none'});document.body.appendChild(overlay);overlayCtx=overlay.getContext('2d');}
 function render(){
  const b=bridge(),n=state();if(!b||!n||!active()){if(overlayCtx)overlayCtx.clearRect(0,0,overlay.width,overlay.height);return;}
  ensureOverlay();const rect=overlay.getBoundingClientRect(),dpr=Math.max(1,root.devicePixelRatio||1);
  if(overlay.width!==Math.round(rect.width*dpr)||overlay.height!==Math.round(rect.height*dpr)){overlay.width=Math.round(rect.width*dpr);overlay.height=Math.round(rect.height*dpr);}
  overlayCtx.setTransform(dpr,0,0,dpr,0,0);overlayCtx.clearRect(0,0,rect.width,rect.height);
  const cam=root.soulHuntCameraState;if(!cam)return;
  const project=p=>({x:(p.x-cam.cx)*cam.zoom,y:(p.y-cam.cy)*cam.zoom});
  // Nurse body overlay gives the hunter a distinct silhouette even while older generic art is still loaded.
  const h=b.hunter(),hp=project(h);drawNurse(overlayCtx,hp.x,hp.y,cam.zoom,0);
  if(human()&&n.ampules>0){const f=facing(),aim=project({x:h.x+f.x*256,y:h.y+f.y*256});overlayCtx.strokeStyle='rgba(110,198,245,.65)';overlayCtx.lineWidth=2;overlayCtx.beginPath();overlayCtx.moveTo(hp.x,hp.y);overlayCtx.lineTo(aim.x,aim.y);overlayCtx.stroke();}
  if(human()&&n.blinkCharging){
   const ratio=clamp(n.blinkCharge/1.2,0,1),f=facing(),length=blinkRange()*(.35+.65*ratio);
   const end=project({x:h.x+f.x*length,y:h.y+f.y*length});
   overlayCtx.strokeStyle='rgba(119,210,238,.95)';overlayCtx.lineWidth=3;overlayCtx.beginPath();overlayCtx.moveTo(hp.x,hp.y);overlayCtx.lineTo(end.x,end.y);overlayCtx.stroke();
   const barW=112,barH=11,bx=hp.x-barW/2,by=hp.y+31;
   overlayCtx.fillStyle='rgba(5,14,24,.88)';overlayCtx.fillRect(bx-2,by-18,barW+4,barH+34);
   overlayCtx.fillStyle='#d8f5ff';overlayCtx.font='bold 12px sans-serif';overlayCtx.textAlign='center';overlayCtx.fillText('ブリンク チャージ '+Math.round(ratio*100)+'%',hp.x,by-5);
   overlayCtx.fillStyle='rgba(255,255,255,.22)';overlayCtx.fillRect(bx,by,barW,barH);
   overlayCtx.fillStyle='#62d5ff';overlayCtx.fillRect(bx,by,barW*ratio,barH);
   overlayCtx.strokeStyle='#d8f5ff';overlayCtx.lineWidth=1;overlayCtx.strokeRect(bx,by,barW,barH);
   overlayCtx.textAlign='start';
  }
  if(b.playerRole()==='hunter'){
   for(const v of targets()){
    if(!alive(v))continue;
    if(v.soul&&dist(h,{x:v.sx,y:v.sy})<=256){const sp=project({x:v.sx,y:v.sy});overlayCtx.strokeStyle='#ff7777';overlayCtx.lineWidth=2;overlayCtx.beginPath();overlayCtx.arc(sp.x,sp.y,12*cam.zoom,0,Math.PI*2);overlayCtx.stroke();}
    if(Number(v.hp)<2||v._shNurseMarked===true){
     const p=project(v);overlayCtx.strokeStyle='rgba(235,75,75,.82)';overlayCtx.lineWidth=2;overlayCtx.setLineDash([5,4]);overlayCtx.beginPath();overlayCtx.ellipse(p.x,p.y,15*cam.zoom,21*cam.zoom,0,0,Math.PI*2);overlayCtx.stroke();overlayCtx.setLineDash([]);
    }
   }
  }
  n.mists.forEach(m=>{const p=project(m);overlayCtx.fillStyle='rgba(75,165,220,.14)';overlayCtx.strokeStyle='rgba(115,205,255,.65)';overlayCtx.lineWidth=2;overlayCtx.beginPath();overlayCtx.arc(p.x,p.y,m.r*cam.zoom,0,Math.PI*2);overlayCtx.fill();overlayCtx.stroke();});
  n.projectiles.forEach(q=>{const p=project(q);overlayCtx.fillStyle='#7dd7ff';overlayCtx.beginPath();overlayCtx.arc(p.x,p.y,5,0,Math.PI*2);overlayCtx.fill();});
 }
 function controls(){
  const b=bridge();if(!b)return;
  const panel=document.getElementById('hunterSkills');if(!panel)return;
  const humanNow=human();
  const defs=[
   ['nurseBlink','緊急ブリンク','always',()=>{}],
   ['nurseAmpule','鎮静剤 ['+(state()?.ampules??3)+']','always',fireAmpule],
   ['nurseAdrenaline','強心剤','presence1',useAdrenaline],
   ['nurseMist','麻酔の霧','presence1',castMist],
   ['nurseSilence','静脈の鎖','presence2',silence]
  ];
  defs.forEach(([id,label,unlock,fn])=>{
   let btn=document.getElementById(id);
   if(!btn){btn=document.createElement('button');btn.id=id;btn.type='button';btn.style.cssText='position:static;min-width:0;width:auto;min-height:42px;border-radius:10px;padding:6px 9px;background:linear-gradient(145deg,#304f67,#172d42);border:1px solid #8fc7e4;color:#fff;font-weight:800;font-size:11px;touch-action:none;';panel.appendChild(btn);}
   const n=state(),presence=b.presence(),unlocked=unlock==='always'||(unlock==='presence1'&&presence>=1)||(unlock==='presence2'&&presence>=2);
   const visible=humanNow&&unlocked;
   btn.style.setProperty('display',visible?'block':'none','important');btn.hidden=!visible;
   const nextLabel=id==='nurseBlink'?(n?.blinkCharging?'ブリンクを放つ ['+Math.round((n.blinkCharge||0)*100)+'%]':'緊急ブリンク（長押し）'):label;if(btn.textContent!==nextLabel)btn.textContent=nextLabel;
   btn.disabled=!visible||(id==='nurseBlink'&&((n?.blinkCharges||0)<=0||n?.blinkCd>0))||(id==='nurseAmpule'&&((n?.ampules||0)<=0||n?.ampuleCd>0))||(id==='nurseAdrenaline'&&n?.adrenalineCd>0)||(id==='nurseMist'&&n?.mistCd>0)||(id==='nurseSilence'&&n?.silenceCd>0);
   if(!btn.dataset.nurseBound){
    btn.dataset.nurseBound='1';
    if(id==='nurseBlink'){
     const startBlink=e=>{
      if(e){e.preventDefault();if(e.pointerId!==undefined){btn.dataset.blinkPointer=String(e.pointerId);try{btn.setPointerCapture(e.pointerId);}catch(_error){}}}
      const q=state();if(!q||q.blinkCharges<=0||q.blinkCd>0||!human())return;
      q.blinkCharging=true;q.blinkCharge=0;
      const gauge=document.getElementById('nurseBlinkGauge');if(gauge)gauge.style.display='block';
     };
     const endBlink=e=>{
      if(e)e.preventDefault();
      const q=state();if(!q||!q.blinkCharging)return;
      if(e&&e.pointerId!==undefined&&btn.dataset.blinkPointer&&String(e.pointerId)!==btn.dataset.blinkPointer)return;
      delete btn.dataset.blinkPointer;releaseBlink();
      const gauge=document.getElementById('nurseBlinkGauge');if(gauge)gauge.style.display='none';
     };
     btn.addEventListener('pointerdown',startBlink);
     btn.addEventListener('pointerup',endBlink);
     btn.addEventListener('pointercancel',endBlink);
     btn.addEventListener('lostpointercapture',()=>{const q=state();if(q?.blinkCharging)endBlink();});
     root.addEventListener('pointerup',endBlink,true);
     root.addEventListener('pointercancel',endBlink,true);
     btn.addEventListener('touchstart',startBlink,{passive:false});
     root.addEventListener('touchend',endBlink,{passive:false,capture:true});
     root.addEventListener('touchcancel',endBlink,{passive:false,capture:true});
     btn.addEventListener('contextmenu',e=>e.preventDefault());
     btn.addEventListener('click',e=>e.preventDefault());
    }else btn.addEventListener('click',()=>fn());
   }
  });
  let gauge=document.getElementById('nurseBlinkGauge');
  if(!gauge){gauge=document.createElement('div');gauge.id='nurseBlinkGauge';gauge.style.cssText='display:none;grid-column:1/-1;width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #8fc7e4;border-radius:9px;background:#071522;color:#fff;font-size:11px;font-weight:800;text-align:center;';gauge.innerHTML='<div id="nurseBlinkGaugeLabel">ブリンク チャージ 0%</div><div style="height:9px;margin-top:5px;background:#ffffff33;border-radius:99px;overflow:hidden"><div id="nurseBlinkGaugeFill" style="height:100%;width:0%;background:#62d5ff"></div></div>';panel.appendChild(gauge);}
  const q=state(),ratio=clamp((q?.blinkCharge||0)/1.2,0,1),gLabel=document.getElementById('nurseBlinkGaugeLabel'),gFill=document.getElementById('nurseBlinkGaugeFill');
  if(gLabel)gLabel.textContent='ブリンク チャージ '+Math.round(ratio*100)+'%';
  if(gFill)gFill.style.width=(ratio*100)+'%';
  gauge.style.display=humanNow&&q?.blinkCharging?'block':'none';
  panel.style.setProperty('display',humanNow?'grid':'none','important');
 }
 function aiDecision({context}){
  const b=bridge(),n=state();if(!b||!n||!active()||human())return;
  const {target,near,a}=context;if(!alive(target))return;
  const p=target.soul?{x:target.sx,y:target.sy}:target,h=b.hunter(),d=dist(h,p),dx=p.x-h.x,dy=p.y-h.y;
  if(b.presence()>=2&&n.silenceCd<=0&&d<=320&&targets().some(v=>alive(v)&&dist(h,v)<=320&&(Number(v.hp)<2||v._shNurseMarked===true))){silence();a.skillCD=2.5;context.handled=true;return;}
  if(b.presence()>=1&&n.adrenalineCd<=0&&d<360){useAdrenaline();}
  if(b.presence()>=1&&n.mistCd<=0&&d<260){castMist();}
  if(n.aiBlinkCharging){
   n.aiBlinkDx=dx;n.aiBlinkDy=dy;context.handled=true;return;
  }
  if(n.blinkCharges>0&&n.blinkCd<=0&&a.skillCD<=0&&d>150&&d<blinkRange()){
   const wanted=clamp((d/blinkRange()-.35)/.65,0,1);
   n.aiBlinkCharging=true;n.aiBlinkCharge=0;n.aiBlinkDx=dx;n.aiBlinkDy=dy;
   n.aiBlinkNeed=Math.max(.18,wanted*1.2);a.skillCD=2;
   context.handled=true;return;
  }
  if(n.ampules>0&&n.ampuleCd<=0&&d<=256){fireAmpule(dx,dy);a.skillCD=1.5;context.handled=true;return;}
  if(target.soul&&d<=256&&n.ampules>0&&n.ampuleCd<=0){fireAmpule(dx,dy);context.handled=true;return;}
 }
 function aiCombat({context}){
  const b=bridge(),n=state();if(!b||!n||!active()||human()||context.phase!=='afterAttack')return;
  const v=context.victim,p=v?.soul?{x:v.sx,y:v.sy}:v;
  if(v&&alive(v)&&dist(b.hunter(),p)<=256&&n.ampules>0&&n.ampuleCd<=0){fireAmpule(p.x-b.hunter().x,p.y-b.hunter().y);context.returnNow=true;}
 }
 function installWrappers(){
  if(root.moveSolid&&!root.moveSolid.__shNurseWrapped){
   const old=root.moveSolid;const wrapped=function(actor,dx,dy,speed,dt){
    let multiplier=1;const t=now();
    if(actor&&Number(actor._shNurseSlowUntil)>t)multiplier*=.85;
    if(actor&&Number(actor._shNurseMistSlowUntil)>t)multiplier*=.85;
    const b=bridge(),n=state();if(actor===b?.hunter()&&active()&&n?.adrenalineUntil>t)multiplier*=1.15;
    return old.call(this,actor,dx,dy,Number(speed)*multiplier,dt);
   };wrapped.__shNurseWrapped=true;root.moveSolid=wrapped;
  }
  if(root.updateVaulting&&!root.updateVaulting.__shNurseWrapped){
   const old=root.updateVaulting;const wrapped=function(dt){
    const b=bridge(),n=state();if(!b||!n||!active())return old.call(this,dt);
    for(const v of b.survivors()){
     const q=v.vaulting;if(!q)continue;
     const slowed=insideMist(v,n),step=dt*(slowed ? .75 : 1);
     q.elapsed=Math.min(q.duration,q.elapsed+step);const t=q.elapsed/q.duration,e=t*t*(3-2*t);
     v.x=q.sx+(q.ex-q.sx)*e;v.y=q.sy+(q.ey-q.sy)*e;q.arc=Math.sin(Math.PI*t)*23;
     if(t>=1){v.x=q.ex;v.y=q.ey;v.vaulting=null;v.vaultLand=.22;}
    }
   };wrapped.__shNurseWrapped=true;root.updateVaulting=wrapped;
  }
  if(root.updateHunterAttack&&!root.updateHunterAttack.__shNurseWrapped){const oldAttack=root.updateHunterAttack;const wrappedAttack=function(dt){const result=oldAttack.call(this,dt);const b=bridge(),n=state(),h=b&&b.hunter();if(active()&&n&&h&&n.adrenalineUntil>now()&&h.attackState?.phase==='recovery'&&!h.attackState._shNurseRecoveryAdjusted){h.attackState.recovery*=.92;h.attackState._shNurseRecoveryAdjusted=true;}if(h?.attackState?.phase==='idle')h.attackState._shNurseRecoveryAdjusted=false;return result;};wrappedAttack.__shNurseWrapped=true;root.updateHunterAttack=wrappedAttack;}
  if(root.moveSmart&&!root.moveSmart.__shNurseWrapped){
   const old=root.moveSmart;const wrapped=function(actor,dx,dy,speed,dt){
    let multiplier=1,t=now();if(actor&&Number(actor._shNurseSlowUntil)>t)multiplier*=.85;if(actor&&Number(actor._shNurseMistSlowUntil)>t)multiplier*=.85;
    return old.call(this,actor,dx,dy,Number(speed)*multiplier,dt);
   };wrapped.__shNurseWrapped=true;root.moveSmart=wrapped;
  }

  if(root.updateSoulHuntPalletVaulting&&!root.updateSoulHuntPalletVaulting.__shNurseWrapped){
   const old=root.updateSoulHuntPalletVaulting;const wrapped=function(dt){const b=bridge(),n=state();if(!b||!n||!active())return old.call(this,dt);for(const actor of b.survivors()){const q=actor&&actor.palletVaulting;if(!q)continue;const step=dt*(insideMist(actor,n) ? .75 : 1);q.elapsed=Math.min(q.duration,q.elapsed+step);const t=q.elapsed/q.duration,e=t*t*(3-2*t);actor.x=q.sx+(q.ex-q.sx)*e;actor.y=q.sy+(q.ey-q.sy)*e;q.arc=Math.sin(Math.PI*t)*24;if(t>=1){actor.x=q.ex;actor.y=q.ey;actor.palletVaulting=null;actor.vaultLand=.2;}}};wrapped.__shNurseWrapped=true;root.updateSoulHuntPalletVaulting=wrapped;
  }

 }
 function register(){
  if(!runtime)return;
  runtime.register('hunter',ID,'update',({dt})=>update(dt));
  runtime.register('hunter',ID,'render',()=>render());
  runtime.register('hunter',ID,'aiDecision',aiDecision);
  runtime.register('hunter',ID,'aiCombat',aiCombat);
  runtime.registerControl('hunter',ID,'nurseBlinkStart',()=>{const n=state();if(n){n.blinkCharging=true;n.blinkCharge=0;}});
  runtime.registerControl('hunter',ID,'nurseBlinkRelease',releaseBlink);
  runtime.registerControl('hunter',ID,'nurseAmpule',fireAmpule);
  runtime.registerControl('hunter',ID,'nurseAdrenaline',useAdrenaline);
  runtime.registerControl('hunter',ID,'nurseMist',castMist);
  runtime.registerControl('hunter',ID,'nurseSilence',silence);
  runtime.registerControl('hunter',ID,'hAttack',()=>human()&&typeof root.hunterAttack==='function'?root.hunterAttack():false);
 }
 function installRosterCard(){
  const select=document.querySelector('.hunterChoices');
  if(select&&!document.getElementById('pickNurse')){
   const btn=document.createElement('button');btn.className='hunterChoice';btn.id='pickNurse';btn.dataset.hunterId=ID;
   btn.innerHTML='<div class="mini" style="color:#a8d9f1">✚</div><strong>ナース</strong><span>緊急ブリンク・鎮静剤・麻酔・沈黙</span>';
   btn.addEventListener('click',()=>{if(typeof root.startMatch==='function')root.startMatch(ID);});
   select.appendChild(btn);
  }
 }
 function installShopFallback(){
  const panel=document.getElementById('sh-character-shop')?.querySelector('.sh-shop-panel');if(!panel||document.getElementById('sh-buy-nurse'))return;
  if(document.getElementById('sh-nurse-shop-fallback'))return;
  const section=document.createElement('section');section.id='sh-nurse-shop-fallback';section.innerHTML='<h3>ナース</h3><p>本番価格：🧩4,508個／テストサーバー：無料</p><p>ハンター選択画面から使用できます。</p>';panel.appendChild(section);
 }
 function boot(){
  register();installWrappers();installRosterCard();installShopFallback();controls();root.__SH_NURSE_REFRESH_CONTROLS=controls;root.__SH_NURSE_BLINK_DIAGNOSTICS=()=>{const q=state();return{active:active(),human:human(),charging:!!q?.blinkCharging,charge:q?.blinkCharge||0,charges:q?.blinkCharges||0,aiCharging:!!q?.aiBlinkCharging,aiCharge:q?.aiBlinkCharge||0};};
  // Do not poll or observe the entire document: this module must never create
  // a page-wide mutation loop. If the skill panel is mounted later, attach once.
  const panel=document.getElementById('hunterSkills');
  if(!panel){
   const mo=new MutationObserver(()=>{
    const ready=document.getElementById('hunterSkills');
    if(!ready)return;
    installRosterCard();installShopFallback();controls();
    mo.disconnect();
   });
   mo.observe(document.body,{childList:true,subtree:true});
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(window);
