/* SOUL HUNT outfit renderer: shared faceless garment shapes for wardrobe previews and matches. */
(function(){
 'use strict';
 if(window.SoulHuntOutfitRenderer)return;
 const PALETTE={R:{trim:'#d9c38a',width:1.5},SR:{trim:'#dce8f2',width:2},SSR:{trim:'#e7c77c',width:2.5},UR:{trim:'#f4d78b',width:3}};
 const COLORS={ink:'#17202c',shadow:'rgba(0,0,0,.22)'};
 function color(v,fallback){return /^#[0-9a-f]{6}$/i.test(String(v||''))?v:fallback;}
 function path(ctx,points,fill,stroke,lineWidth=1){ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke();}}
 function line(ctx,points,stroke,width=1){ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin='round';ctx.stroke();}
 function motif(ctx,kind,accent,scale){
  ctx.save();ctx.strokeStyle=accent;ctx.fillStyle=accent;ctx.lineWidth=1.15;
  if(kind==='cross'){line(ctx,[[-4,5],[4,5]],accent,1.5);line(ctx,[[0,1],[0,10]],accent,1.5);}
  else if(kind==='diamond'){path(ctx,[[0,1],[4,7],[0,13],[-4,7]],accent,null);}
  else if(kind==='star'){ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?2.1:5.2;const px=Math.cos(a)*r,py=8+Math.sin(a)*r;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();}
  else if(kind==='leaf'){ctx.beginPath();ctx.ellipse(0,8,3,6,-.5,0,Math.PI*2);ctx.fill();line(ctx,[[0,13],[1,3]],COLORS.ink,.7);}
  else if(kind==='rune'){line(ctx,[[-4,12],[-4,4],[0,1],[4,4],[4,12]],accent,1.2);line(ctx,[[-3,8],[3,8]],accent,1);}
  else if(kind==='shield'){path(ctx,[[0,1],[5,3],[4,10],[0,14],[-4,10],[-5,3]],null,accent,1.2);}
  else if(kind==='wave'){line(ctx,[[-5,5],[-2,2],[1,5],[4,2]],accent,1.2);line(ctx,[[-5,10],[-2,7],[1,10],[4,7]],accent,1.2);}
  else if(kind==='dots'){for(const [a,b] of [[-3,4],[3,4],[0,10]]){ctx.beginPath();ctx.arc(a,b,1.5,0,Math.PI*2);ctx.fill();}}
  else {line(ctx,[[-4,5],[4,5]],accent,1);}
  ctx.restore();
 }
 function characterDetails(ctx,char,rarity,accent,trim){
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  if(['itako','idora','marie'].includes(char)){
   path(ctx,[[-17,34],[-11,42],[0,47],[11,42],[17,34]],null,trim,1.4);
   line(ctx,[[-7,8],[0,17],[7,8]],trim,1.2);
   if(rarity!=='R'){ctx.fillStyle=accent;ctx.fillRect(-2,19,4,12);ctx.fillStyle=trim;ctx.beginPath();ctx.arc(0,17,3,0,Math.PI*2);ctx.fill();}
  }else if(['gambler','magician','collector'].includes(char)){
   line(ctx,[[-11,-5],[-3,8],[0,18]],trim,1.6);line(ctx,[[11,-5],[3,8],[0,18]],trim,1.6);
   ctx.fillStyle=trim;ctx.fillRect(-13,25,5,3);ctx.fillRect(8,25,5,3);
   if(rarity==='UR'){path(ctx,[[-18,4],[-24,28],[-18,35]],null,trim,1.5);path(ctx,[[18,4],[24,28],[18,35]],null,trim,1.5);}
  }else if(['doctor','nurse'].includes(char)){
   path(ctx,[[-8,-7],[0,1],[8,-7],[5,7],[0,12],[-5,7]],accent,trim,1);
   line(ctx,[[0,14],[0,42]],trim,1.1);
   for(const yy of [20,29,38]){ctx.fillStyle=trim;ctx.beginPath();ctx.arc(0,yy,1.4,0,Math.PI*2);ctx.fill();}
  }else if(['mercenary','knight','offense'].includes(char)){
   path(ctx,[[-14,-5],[-23,2],[-19,13],[-9,8]],accent,trim,1.2);path(ctx,[[14,-5],[23,2],[19,13],[9,8]],accent,trim,1.2);
   line(ctx,[[-17,18],[17,18]],trim,1.5);line(ctx,[[-15,34],[15,34]],trim,1.1);
   if(rarity!=='R'){ctx.fillStyle=trim;ctx.fillRect(-3,20,6,6);}
  }else if(['traveler','helper','farmer','ivy'].includes(char)){
   line(ctx,[[-17,2],[-13,27],[-9,44]],trim,1.2);line(ctx,[[17,2],[13,27],[9,44]],trim,1.2);
   path(ctx,[[-18,40],[-11,47],[0,50],[11,47],[18,40]],null,trim,1.2);
   if(rarity==='UR'){path(ctx,[[-22,5],[-28,31],[-21,43]],null,trim,1.6);path(ctx,[[22,5],[28,31],[21,43]],null,trim,1.6);}
  }else if(char==='dopagagi'){
   ctx.fillStyle=trim;ctx.fillRect(-11,5,4,3);ctx.fillRect(7,5,4,3);ctx.fillRect(-11,14,4,3);ctx.fillRect(7,14,4,3);
   line(ctx,[[-8,23],[8,23]],trim,1.4);line(ctx,[[-8,31],[8,31]],trim,1.4);
   if(rarity!=='R'){ctx.fillStyle=accent;ctx.fillRect(-3,9,6,18);}
  }else if(char==='flab'){
   path(ctx,[[-18,30],[-12,36],[-7,30],[0,37],[7,30],[12,36],[18,30]],null,trim,1.5);
   path(ctx,[[-15,2],[-9,9],[-15,16]],null,trim,1.2);path(ctx,[[15,2],[9,9],[15,16]],null,trim,1.2);
   ctx.fillStyle=trim;path(ctx,[[-3,24],[0,19],[3,24],[0,29]],trim,null);
  }
  ctx.restore();
 }
 function draw(ctx,item,x,y,scale=1){
  if(!ctx||!item)return;
  const style=item.style||{},rarity=String(item.rarity||'R').toUpperCase(),tier=PALETTE[rarity]||PALETTE.R;
  const base=color(style.color,'#596b8c'),accent=color(style.accent,tier.trim),trim=tier.trim;
  const char=String(item.character_id||'');
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.fillStyle=COLORS.shadow;ctx.beginPath();ctx.ellipse(0,43,20,4,0,0,Math.PI*2);ctx.fill();
  if(rarity==='R'){
   path(ctx,[[-12,-9],[-19,8],[-15,31],[-9,35],[0,31],[9,35],[15,31],[19,8],[12,-9]],base,trim,1);
   path(ctx,[[-12,-7],[-23,13],[-18,20],[-9,4]],base,trim,.8);path(ctx,[[12,-7],[23,13],[18,20],[9,4]],base,trim,.8);
   path(ctx,[[-4,-7],[0,2],[4,-7],[3,29],[0,34],[-3,29]],accent,null);
   line(ctx,[[-12,12],[12,12]],trim,1.2);line(ctx,[[-11,27],[11,27]],trim,.8);
  }else if(rarity==='SR'){
   path(ctx,[[-12,-10],[-20,8],[-18,45],[-9,49],[0,43],[9,49],[18,45],[20,8],[12,-10]],base,trim,1.3);
   path(ctx,[[-12,-7],[-25,13],[-21,24],[-9,6]],base,trim,1);path(ctx,[[12,-7],[25,13],[21,24],[9,6]],base,trim,1);
   path(ctx,[[-8,-10],[0,1],[8,-10],[4,9],[0,16],[-4,9]],accent,trim,.8);
   path(ctx,[[-4,8],[0,17],[4,8],[3,42],[0,46],[-3,42]],accent,null);
   line(ctx,[[-15,18],[-9,22],[-5,18]],trim,1.5);line(ctx,[[15,18],[9,22],[5,18]],trim,1.5);
   ctx.fillStyle=trim;ctx.fillRect(-10,29,20,2);
  }else if(rarity==='SSR'){
   path(ctx,[[-13,-11],[-23,5],[-20,48],[-13,57],[-4,47],[0,54],[4,47],[13,57],[20,48],[23,5],[13,-11]],base,trim,1.5);
   path(ctx,[[-13,-8],[-28,13],[-23,30],[-10,7]],base,trim,1.2);path(ctx,[[13,-8],[28,13],[23,30],[10,7]],base,trim,1.2);
   path(ctx,[[-11,-11],[0,3],[11,-11],[6,8],[0,17],[-6,8]],accent,trim,1);
   path(ctx,[[-6,8],[0,18],[6,8],[5,48],[0,55],[-5,48]],accent,null);
   path(ctx,[[-16,26],[-12,49],[-8,53],[-7,26]],accent,trim,.8);path(ctx,[[16,26],[12,49],[8,53],[7,26]],accent,trim,.8);
   line(ctx,[[-17,17],[-12,22],[-7,17]],trim,2);line(ctx,[[17,17],[12,22],[7,17]],trim,2);
   ctx.fillStyle=trim;ctx.beginPath();ctx.arc(0,23,3,0,Math.PI*2);ctx.fill();
  }else{
   path(ctx,[[-14,-12],[-25,1],[-30,30],[-26,52],[-17,63],[-8,51],[0,59],[8,51],[17,63],[26,52],[30,30],[25,1],[14,-12]],base,trim,1.8);
   path(ctx,[[-14,-8],[-32,10],[-27,35],[-16,23],[-9,4]],base,trim,1.5);path(ctx,[[14,-8],[32,10],[27,35],[16,23],[9,4]],base,trim,1.5);
   path(ctx,[[-13,-12],[0,5],[13,-12],[8,8],[0,22],[-8,8]],accent,trim,1.2);
   path(ctx,[[-7,8],[0,22],[7,8],[7,51],[0,60],[-7,51]],accent,null);
   path(ctx,[[-22,31],[-18,55],[-13,60],[-12,29]],accent,trim,1);path(ctx,[[22,31],[18,55],[13,60],[12,29]],accent,trim,1);
   line(ctx,[[-22,17],[-16,22],[-10,17]],trim,2.4);line(ctx,[[22,17],[16,22],[10,17]],trim,2.4);
   ctx.fillStyle=trim;ctx.beginPath();ctx.arc(0,26,4,0,Math.PI*2);ctx.fill();
   for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(-18+i*18,56+(i%2)*3,1.8,0,Math.PI*2);ctx.fill();}
  }
  characterDetails(ctx,char,rarity,accent,trim);
  const m=String(style.motif||'');if(m){const positions=rarity==='R'?[[0,17]]:rarity==='SR'?[[-8,22],[8,22]]:rarity==='SSR'?[[-10,28],[10,28],[0,38]]:[[-16,35],[0,31],[16,35],[0,47]];positions.forEach(([mx,my])=>{ctx.save();ctx.translate(mx,my);motif(ctx,m,trim,scale);ctx.restore();});}
  if(rarity==='UR'){ctx.strokeStyle=trim;ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(0,-5,17,Math.PI*.12,Math.PI*.88);ctx.stroke();ctx.fillStyle=trim;ctx.fillRect(-2,-17,4,5);}
  ctx.restore();
 }
 function drawMannequin(ctx,item,w=180,h=210){
  ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w/2,h*.59);
  ctx.fillStyle='#111a27';ctx.beginPath();ctx.ellipse(0,62,42,7,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#c9c2b9';ctx.fillRect(-8,35,6,27);ctx.fillRect(2,35,6,27);
  ctx.fillStyle='#b9b1a8';ctx.beginPath();ctx.arc(0,-28,14,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#303743';ctx.beginPath();ctx.moveTo(-14,-31);ctx.quadraticCurveTo(-10,-47,3,-44);ctx.quadraticCurveTo(16,-40,14,-21);ctx.lineTo(8,-18);ctx.lineTo(1,-35);ctx.lineTo(-8,-18);ctx.closePath();ctx.fill();
  ctx.fillStyle='#c9c2b9';ctx.fillRect(-5,-14,10,9);
  path(ctx,[[-11,-8],[-17,13],[-13,42],[13,42],[17,13],[11,-8]],'#b9b1a8',null);
  if(item&&!item.is_default)draw(ctx,item,0,0,1.35);
  ctx.restore();
 }
 window.SoulHuntOutfitRenderer={draw,drawMannequin};
})();