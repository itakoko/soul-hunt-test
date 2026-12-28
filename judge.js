/* Soul Hunt — 審判者（ジャッジ） */
(function(root){
'use strict';
if(root.__SH_JUDGE_V1__)return;root.__SH_JUDGE_V1__=true;
const C=Object.freeze({speed:156,normalDamage:1.5,normalRecovery:2.1,normalRange:78,normalAngle:62,
charge:4,beamRange:1500,beamDuration:5.5,beamHitInterval:1.2,beamHighDamage:1,beamLowDamage:.5,
beamHighWidth:44,beamLowWidth:26,chargeSpeed:115,beamSpeed:128,beamNaturalRecovery:3.5,
beamCancelCd:6,beamEmptyCd:14,scaleCd:18,stakeCd:22,overloadCd:28});
const now=()=>Date.now(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const b=()=>root.__SH_JUDGE_BRIDGE__||null;
const fresh=()=>({gauge:100,mode:'idle',charge:0,beamTime:0,beamCd:0,scaleCd:0,stakeCd:0,overloadCd:0,stake:null,lastHits:Object.create(null),resonance:Object.create(null),aim:{x:1,y:0},overloadUntil:0,chairSeen:Object.create(null)});
function st(){const h=b()?.hunter();if(!h)return null;if(!h.judge)h.judge=fresh();const x=h.judge;Object.keys(fresh()).forEach(k=>{if(x[k]===undefined)x[k]=fresh()[k];});return x;}
const active=()=>b()?.state()==='play'&&b()?.hunterId()==='judge';
const alive=v=>v&&v.alive!==false&&!v.escaped&&!v.down&&Number(v.hp)>0;
function face(){const h=b()?.hunter();let x=Number(h?.dirX)||1,y=Number(h?.dirY)||0,l=Math.hypot(x,y)||1;return{x:x/l,y:y/l};}
function setAim(x,y){const s=st(),h=b()?.hunter();if(!s||!h)return;let l=Math.hypot(x,y)||1;s.aim={x:x/l,y:y/l};h.dirX=x/l;h.dirY=y/l;}
function startBeam(){const s=st();if(!active()||!s||s.mode!=='idle'||s.beamCd>0||s.gauge<1)return false;s.mode='charge';s.charge=0;return true;}
function fire(){const s=st();if(!s||s.mode!=='charge'||s.charge<3.99)return false;s.mode='beam';s.beamTime=0;s.lastHits=Object.create(null);return true;}
function cancel(){const s=st();if(!s||s.mode==='idle')return;s.mode='idle';s.charge=0;s.beamCd=C.beamCancelCd;}
function scale(){const s=st(),h=b()?.hunter();if(!active()||!s||s.scaleCd>0)return;const v=b().survivors().filter(v=>alive(v)&&s.resonance[String(v.id)]&&Math.hypot(v.x-h.x,v.y-h.y)<=360).sort((a,z)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(z.x-h.x,z.y-h.y))[0];if(!v)return;s.resonance[String(v.id)]=Math.max(0,s.resonance[String(v.id)]-10000);s.scaleCd=C.scaleCd;s.gauge=Math.min(100,s.gauge+12);}
function stake(){const s=st(),h=b()?.hunter();if(!active()||!s||b().presence()<1||s.stakeCd>0)return;const f=face();s.stake={x:h.x+f.x*300,y:h.y+f.y*300,ttl:6.5};s.stakeCd=C.stakeCd;}
function overload(){const s=st();if(!active()||!s||b().presence()<2||s.overloadCd>0)return;s.overloadUntil=now()+5000;s.overloadCd=C.overloadCd;}
function update(dt){
 const s=st(),bridge=b();if(!s||!bridge)return;const step=clamp(Number(dt)||0,0,.25);
 if(!active()){s.mode='idle';return;}
 s.beamCd=Math.max(0,s.beamCd-step);s.scaleCd=Math.max(0,s.scaleCd-step);s.stakeCd=Math.max(0,s.stakeCd-step);s.overloadCd=Math.max(0,s.overloadCd-step);
 for(const k of Object.keys(s.resonance))if(Number(s.resonance[k])<=now())delete s.resonance[k];
 if(s.stake){s.stake.ttl-=step;if(s.stake.ttl<=0)s.stake=null;}
 for(const v of bridge.survivors()){
  const id=String(v.id),was=Number(s.chairSeen[id])||0,chair=Number(v.chairProgress)||0;
  if(chair>0&&was<=0){if(s.resonance[id])delete s.resonance[id];s.gauge=Math.min(100,s.gauge+15);}
  if(was>0&&chair<=0&&v.alive!==false&&!v.escaped)v._shJudgeAfterglowUntil=now()+1500;
  s.chairSeen[id]=chair;
 }
 const h=bridge.hunter();
 if(s.stake){
  for(const v of bridge.survivors())if(alive(v)&&!v.soul&&Math.hypot(v.x-s.stake.x,v.y-s.stake.y)<=95)v._shJudgeStakeSlowUntil=now()+180;
 }
 if(s.mode==='charge'){s.charge=Math.min(4,s.charge+step);if(s.charge>=4)fire();}
 if(s.mode==='beam'){
  s.beamTime+=step;let drain=100/C.beamDuration*step,soulTouched=false;
  const f=face(),over=now()<s.overloadUntil,threshold=over?35:50;
  const high=s.gauge>=threshold,damage=high?1:.5,stakeDx=s.stake?s.stake.x-h.x:0,stakeDy=s.stake?s.stake.y-h.y:0,stakeAlong=stakeDx*f.x+stakeDy*f.y,stakeSide=Math.abs(stakeDx*f.y-stakeDy*f.x),stakeCrossed=!!s.stake&&stakeAlong>=0&&stakeAlong<=C.beamRange&&stakeSide<=48,baseWidth=(high?44:26)*(stakeCrossed?1.35:1);
  for(const v of bridge.survivors()){
   if(!alive(v))continue;const p=v.soul?{x:v.sx,y:v.sy}:v;
   const dx=p.x-h.x,dy=p.y-h.y,along=dx*f.x+dy*f.y,side=Math.abs(dx*f.y-dy*f.x),width=baseWidth*(Number(v._shJudgeAfterglowUntil)>now()?1.5:1);
   if(along<0||along>C.beamRange||side>width/2)continue;
   const id=String(v.id);if(s.lastHits[id]&&s.beamTime-s.lastHits[id]<1.2)continue;
   s.lastHits[id]=s.beamTime;
   if(v.soul){bridge.returnSoul(v);v._shJudgeBodyRevealUntil=now()+2500;soulTouched=true;continue;}
   bridge.damage(v,damage);if(!s.resonance[id])s.resonance[id]=0;
   if(over&&!high)v._shJudgeSlowUntil=now()+1500;
  }
  s.gauge=Math.max(0,s.gauge-drain*(soulTouched?.35:1));
  if(s.beamTime>=C.beamDuration||s.gauge<=0){s.mode='idle';s.beamCd=C.beamEmptyCd;s.charge=0;}
 }
 if(s.mode==='idle'&&s.beamCd<=0)s.gauge=Math.min(100,s.gauge+C.beamNaturalRecovery*step);
}
function render(){
 let host=document.getElementById('sh-judge-controls');if(!host){host=document.createElement('div');host.id='sh-judge-controls';host.style.cssText='position:fixed;right:12px;bottom:76px;z-index:90;display:none;gap:6px;flex-wrap:wrap;max-width:48vw;justify-content:flex-end';document.body.appendChild(host);}
 const on=active(),s=st();host.style.display=on?'flex':'none';if(!on||!s)return;
 const btn=(id,label,fn,disabled=false)=>'<button id="'+id+'" style="min-width:74px;padding:9px 10px;border-radius:12px;border:1px solid #d8c58a;background:#171523;color:#fff;font-weight:700" '+(disabled?'disabled':'')+'>'+label+'</button>';
 host.innerHTML='<div style="width:100%;text-align:right;color:#fff;text-shadow:0 1px 3px #000;font-size:12px">ビームゲージ '+Math.ceil(s.gauge)+'% '+(s.mode==='charge'?'充填中':s.mode==='beam'?'照射中':'')+'</div>'+
 btn('sh-judge-beam',s.mode==='charge'?'チャージ取消':s.mode==='beam'?'照射中':'裁定ビーム',()=>s.mode==='charge'?cancel():startBeam(),s.mode==='beam'||(s.mode==='idle'&&(s.beamCd>0||s.gauge<1)))+
 btn('sh-judge-scale','光の秤',scale,s.scaleCd>0)+btn('sh-judge-stake','裁定の杭',stake,s.stakeCd>0||b().presence()<1)+btn('sh-judge-over','断罪過負荷',overload,s.overloadCd>0||b().presence()<2);
 [['sh-judge-beam',startBeam],['sh-judge-scale',scale],['sh-judge-stake',stake],['sh-judge-over',overload]].forEach(([id,fn])=>document.getElementById(id)?.addEventListener('click',fn));
}
function aiTick(){
 if(!active()||bridgeRole()==='hunter')return;
 const s=st(),h=b()?.hunter();if(!s||!h)return;
 const targets=b().survivors().filter(alive).map(v=>({v,p:v.soul?{x:v.sx,y:v.sy}:v,d:Math.hypot((v.soul?v.sx:v.x)-h.x,(v.soul?v.sy:v.y)-h.y)})).sort((a,z)=>a.d-z.d);
 const t=targets[0];if(!t)return;
 const dx=t.p.x-h.x,dy=t.p.y-h.y,l=Math.hypot(dx,dy)||1;
 h.dirX=dx/l;h.dirY=dy/l;
 if(s.mode==='idle'&&s.beamCd<=0&&s.gauge>=30&&t.d>180&&t.d<=1500&&s.resonance[String(t.v.id)]>now())startBeam();
 if(b().presence()>=2&&s.overloadCd<=0&&t.d<1100)overload();
 if(b().presence()>=1&&s.stakeCd<=0&&t.d<500)stake();
 if(s.mode==='idle'&&t.d<110&&h.attackState?.phase==='idle'&&h.attackRecovery<=0)b().attack();
}
function bridgeRole(){return b()?.playerRole?.()||'survivor';}
function hook(){
 let last=now();setInterval(()=>{const t=now(),dt=Math.min(.25,(t-last)/1000);last=t;update(dt);aiTick();render();},100);
}
root.__SH_JUDGE__=Object.freeze({config:C,state:st,startBeam,scale,stake,overload,setAim,update});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hook,{once:true});else hook();
})(window);
