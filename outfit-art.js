/* Soul Hunt wardrobe art: character-specific faceless R outfit previews and match overlays. */
(function(){
 'use strict';
 if(window.SoulHuntOutfitArt)return;
 const BASE={
  itako:{c:'#3978d4',a:'#9fcaff',skin:'#e8cbb8',kind:'shrine'},
  gambler:{c:'#527e8a',a:'#f1d88a',skin:'#e8cbb8',kind:'tailcoat'},
  doctor:{c:'#789b91',a:'#f3e3ce',skin:'#e8cbb8',kind:'coat'},
  mercenary:{c:'#586777',a:'#d5b18b',skin:'#dcbca5',kind:'armor'},
  traveler:{c:'#a77a51',a:'#e5c58a',skin:'#e8cbb8',kind:'cloak'},
  helper:{c:'#526c72',a:'#e8bd72',skin:'#e8cbb8',kind:'lantern'},
  magician:{c:'#765b91',a:'#e1c8f4',skin:'#e8cbb8',kind:'tailcoat'},
  collector:{c:'#8a715c',a:'#e3c9a3',skin:'#e8cbb8',kind:'patch'},
  offense:{c:'#a65d52',a:'#f1d38a',skin:'#e8cbb8',kind:'sport'},
  farmer:{c:'#708052',a:'#dfd09a',skin:'#dcb99a',kind:'farm'},
  dopagagi:{c:'#397b8a',a:'#b0e8f1',skin:'#e8cbb8',kind:'tech'},
  knight:{c:'#697792',a:'#e9dcb6',skin:'#e8cbb8',kind:'armor'},
  flab:{c:'#a16b58',a:'#f4d1b2',skin:'#e8cbb8',kind:'jester'},
  ivy:{c:'#5e754e',a:'#c4d99c',skin:'#e8cbb8',kind:'vine'},
  marie:{c:'#9a729a',a:'#f4ddec',skin:'#e8cbb8',kind:'royal'},
  idora:{c:'#7063a2',a:'#ddd4ff',skin:'#e8cbb8',kind:'hood'},
  nurse:{c:'#7b9fae',a:'#e7f4f8',skin:'#e8cbb8',kind:'nurse'}
 };
 function path(ctx,pts,fill,stroke,lineWidth=1){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke();}}
 function line(ctx,x1,y1,x2,y2,color,w=1){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();}
 function circle(ctx,x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
 function shade(hex,amt){const n=parseInt(String(hex).replace('#',''),16);if(!Number.isFinite(n))return hex;const r=Math.max(0,Math.min(255,(n>>16)+amt)),g=Math.max(0,Math.min(255,((n>>8)&255)+amt)),b=Math.max(0,Math.min(255,(n&255)+amt));return '#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');}
 function drawModel(ctx,cx,foot,scale,id,item){
  const st=item?.style||{},alt=!(item?.is_default===true||String(item?.id||'').startsWith('default_'));
  const cfg=BASE[id]||BASE.itako;
  const base=alt?(st.color||cfg.c):cfg.c,accent=alt?(st.accent||cfg.a):cfg.a;
  const dark=shade(base,-25),light=shade(base,20),skin=cfg.skin;
  ctx.save();ctx.translate(cx,foot);ctx.scale(scale,scale);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.globalAlpha=.18;ctx.beginPath();ctx.ellipse(0,1,22,4,0,0,Math.PI*2);ctx.fillStyle='#000';ctx.fill();ctx.globalAlpha=1;
  path(ctx,[[-12,-30],[-3,-30],[-4,-5],[-13,-5]],dark);path(ctx,[[3,-30],[12,-30],[13,-5],[4,-5]],dark);
  path(ctx,[[-15,-6],[-3,-6],[-2,-1],[-17,-1]],'#282633');path(ctx,[[3,-6],[15,-6],[17,-1],[2,-1]],'#282633');
  path(ctx,[[-17,-63],[-25,-56],[-21,-34],[-14,-35],[-12,-52]],light,dark,1.1);
  path(ctx,[[17,-63],[25,-56],[21,-34],[14,-35],[12,-52]],light,dark,1.1);
  circle(ctx,-18,-33,3.4,skin);circle(ctx,18,-33,3.4,skin);
  if(['royal','shrine','jester','vine'].includes(cfg.kind))path(ctx,[[-10,-68],[10,-68],[14,-48],[25,-8],[0,-4],[-25,-8],[-14,-48]],base,dark,1.4);
  else path(ctx,[[-10,-68],[10,-68],[15,-49],[22,-7],[0,-4],[-22,-7],[-15,-49]],base,dark,1.4);
  switch(cfg.kind){
   case 'shrine':
    path(ctx,[[-8,-62],[0,-55],[8,-62],[12,-45],[0,-39],[-12,-45]],'#f0e9e2',dark,1);
    path(ctx,[[-11,-43],[11,-43],[22,-8],[0,-5],[-22,-8]],base,dark,1);
    path(ctx,[[-4,-45],[4,-45],[2,-9],[-2,-9]],accent);line(ctx,-18,-18,18,-18,accent,2);break;
   case 'tailcoat':
    path(ctx,[[-9,-66],[0,-57],[9,-66],[13,-42],[0,-34],[-13,-42]],'#e8e4dc',dark,1);
    path(ctx,[[-12,-44],[-3,-39],[-7,-9],[-19,-7]],dark);path(ctx,[[12,-44],[3,-39],[7,-9],[19,-7]],dark);
    path(ctx,[[-3,-57],[0,-52],[3,-57],[1,-46],[-1,-46]],accent);circle(ctx,0,-30,1.5,accent);circle(ctx,0,-23,1.5,accent);break;
   case 'coat':case 'nurse':
    path(ctx,[[-9,-66],[0,-57],[9,-66],[12,-43],[0,-37],[-12,-43]],'#f4eee5',dark,1);
    path(ctx,[[-8,-55],[-2,-48],[-4,-9],[-17,-7]],light);path(ctx,[[8,-55],[2,-48],[4,-9],[17,-7]],light);
    if(cfg.kind==='nurse'){path(ctx,[[-3,-52],[3,-52],[3,-46],[-3,-46]],accent);line(ctx,0,-51,0,-44,base,1.5);line(ctx,-3,-48,3,-48,base,1.5);}
    else {circle(ctx,0,-30,1.8,accent);circle(ctx,0,-23,1.8,accent);}break;
   case 'armor':
    path(ctx,[[-11,-67],[-19,-60],[-11,-48],[0,-52],[11,-48],[19,-60],[11,-67]],light,dark,1.3);
    path(ctx,[[-12,-49],[0,-42],[12,-49],[10,-26],[-10,-26]],base,dark,1.2);
    path(ctx,[[-7,-47],[0,-39],[7,-47],[0,-30]],accent,dark,1);line(ctx,-10,-22,10,-22,accent,2);break;
   case 'cloak':
    path(ctx,[[-10,-67],[-19,-61],[-24,-8],[0,-3],[24,-8],[19,-61],[10,-67]],dark,accent,1.2);
    path(ctx,[[-7,-64],[0,-57],[7,-64],[3,-48],[-3,-48]],accent);circle(ctx,0,-45,3,light);break;
   case 'lantern':
    path(ctx,[[-10,-66],[-18,-58],[-20,-8],[0,-4],[20,-8],[18,-58],[10,-66]],dark,accent,1.2);
    path(ctx,[[-5,-51],[5,-51],[4,-35],[-4,-35]],accent);circle(ctx,0,-43,4,'#ffe6a2');break;
   case 'patch':
    path(ctx,[[-10,-65],[0,-57],[10,-65],[14,-42],[0,-36],[-14,-42]],light,dark,1);
    path(ctx,[[-12,-39],[-2,-34],[-6,-8],[-20,-7]],dark);path(ctx,[[12,-39],[2,-34],[6,-8],[20,-7]],base);
    path(ctx,[[-8,-56],[-1,-52],[-5,-45],[-11,-49]],accent);path(ctx,[[7,-29],[13,-26],[10,-19],[4,-22]],accent);break;
   case 'sport':
    path(ctx,[[-10,-66],[0,-58],[10,-66],[13,-42],[0,-36],[-13,-42]],'#eee8dd',dark,1);
    path(ctx,[[-12,-38],[12,-38],[14,-7],[2,-7],[0,-26],[-2,-7],[-14,-7]],base,dark,1);
    line(ctx,-10,-31,10,-31,accent,2);line(ctx,-9,-24,9,-24,accent,1.4);break;
   case 'farm':
    path(ctx,[[-11,-66],[0,-57],[11,-66],[14,-43],[0,-37],[-14,-43]],light,dark,1);
    path(ctx,[[-12,-42],[-6,-37],[-7,-9],[-19,-7]],base);path(ctx,[[12,-42],[6,-37],[7,-9],[19,-7]],base);
    path(ctx,[[-7,-54],[-7,-28],[7,-28],[7,-54]],dark,accent,1);line(ctx,-6,-46,6,-46,accent,1.5);line(ctx,-6,-36,6,-36,accent,1.5);break;
   case 'tech':
    path(ctx,[[-10,-66],[0,-57],[10,-66],[13,-42],[0,-36],[-13,-42]],'#273b4b',accent,1);
    path(ctx,[[-12,-39],[12,-39],[14,-8],[-14,-8]],base,dark,1);
    line(ctx,-8,-50,8,-50,accent,2);circle(ctx,0,-31,4,'#a7eff4');line(ctx,-18,-45,-23,-34,accent,2);line(ctx,18,-45,23,-34,accent,2);break;
   case 'jester':
    path(ctx,[[-12,-65],[-20,-58],[-11,-49],[0,-54],[11,-49],[20,-58],[12,-65]],accent,dark,1);
    path(ctx,[[-8,-57],[0,-49],[8,-57],[4,-43],[-4,-43]],'#f4e9df',dark,1);
    path(ctx,[[-20,-8],[0,-4],[20,-8],[12,-41],[-12,-41]],base,dark,1);
    path(ctx,[[-13,-31],[13,-19],[0,-8]],accent);path(ctx,[[13,-31],[-13,-19],[0,-8]],light);break;
   case 'vine':
    path(ctx,[[-10,-66],[0,-57],[10,-66],[15,-42],[0,-35],[-15,-42]],dark,accent,1);
    path(ctx,[[-20,-8],[-13,-43],[-6,-38],[0,-8],[7,-38],[14,-43],[20,-8],[0,-4]],base,accent,1);
    for(let i=0;i<4;i++){const yy=-50+i*10;circle(ctx,-12+(i%2)*3,yy,2.3,accent);circle(ctx,12-(i%2)*3,yy+4,2.3,light);}break;
   case 'royal':
    path(ctx,[[-10,-67],[0,-58],[10,-67],[13,-43],[0,-36],[-13,-43]],'#f5e8ec',dark,1);
    path(ctx,[[-21,-8],[-15,-44],[0,-37],[15,-44],[21,-8],[0,-4]],base,dark,1);
    path(ctx,[[-7,-43],[0,-37],[7,-43],[0,-27]],accent);for(let i=-1;i<=1;i++)circle(ctx,i*8,-14,1.8,accent);break;
   case 'hood':
    path(ctx,[[-12,-68],[-21,-57],[-18,-32],[0,-23],[18,-32],[21,-57],[12,-68],[0,-73]],dark,accent,1.2);
    path(ctx,[[-8,-62],[0,-54],[8,-62],[12,-44],[0,-37],[-12,-44]],base,dark,1);
    path(ctx,[[-18,-8],[-13,-43],[-6,-38],[0,-8],[6,-38],[13,-43],[18,-8],[0,-4]],base,accent,1);circle(ctx,0,-43,3,accent);break;
  }
  // Faceless head: retain the game's no-face art direction.
  circle(ctx,0,-81,10,skin);circle(ctx,-9,-80,2.5,skin);circle(ctx,9,-80,2.5,skin);
  if(cfg.kind==='armor'){path(ctx,[[-12,-82],[-10,-95],[0,-101],[10,-95],[12,-82],[0,-77]],light,dark,1.2);path(ctx,[[-12,-84],[12,-84],[10,-79],[-10,-79]],accent,dark,1);}
  else if(cfg.kind==='farm'){path(ctx,[[-17,-82],[-13,-94],[0,-98],[13,-94],[17,-82],[0,-86]],'#796343',dark,1);line(ctx,-18,-82,18,-82,accent,2);}
  else if(cfg.kind==='jester'){path(ctx,[[-10,-87],[-17,-101],[-5,-96],[0,-103],[5,-96],[17,-101],[10,-87]],base,accent,1.2);circle(ctx,-16,-101,2,accent);circle(ctx,16,-101,2,accent);}
  else if(cfg.kind==='nurse'){path(ctx,[[-12,-86],[-10,-95],[0,-99],[10,-95],[12,-86]],'#e8edf0',dark,1);path(ctx,[[-8,-95],[0,-100],[8,-95]],accent);}
  else if(cfg.kind==='hood'){path(ctx,[[-13,-82],[-15,-98],[0,-105],[15,-98],[13,-82]],dark,accent,1.2);}
  else if(cfg.kind==='royal'){path(ctx,[[-11,-88],[-13,-99],[-7,-94],[0,-104],[7,-94],[13,-99],[11,-88]],accent,dark,1);}
  else if(cfg.kind==='tailcoat'){path(ctx,[[-12,-88],[-11,-98],[0,-101],[11,-98],[12,-88]],dark,accent,1);if(id==='magician')path(ctx,[[-17,-98],[0,-104],[17,-98],[0,-96]],accent,dark,1);}
  else if(cfg.kind==='shrine'){path(ctx,[[-12,-87],[-12,-97],[0,-101],[12,-97],[12,-87]],'#292532',dark,1);path(ctx,[[-18,-95],[18,-95],[14,-92],[-14,-92]],accent,dark,1);}
  else path(ctx,[[-11,-87],[-12,-96],[0,-100],[12,-96],[11,-87]],dark,accent,1);
  if(st.motif==='cross'||cfg.kind==='nurse'||cfg.kind==='coat'){line(ctx,0,-34,0,-25,accent,2);line(ctx,-4,-30,4,-30,accent,2);}
  else if(st.motif==='leaf'||cfg.kind==='vine'||cfg.kind==='farm'){path(ctx,[[-2,-38],[4,-43],[7,-36],[1,-33]],accent,dark,.7);}
  else if(st.motif==='star'||cfg.kind==='royal'){circle(ctx,0,-43,2.6,accent);line(ctx,-5,-43,5,-43,accent,1);}
  else if(st.motif==='diamond'||cfg.kind==='tailcoat'){path(ctx,[[0,-40],[4,-35],[0,-30],[-4,-35]],accent,dark,.7);}
  else circle(ctx,0,-34,2.2,accent);
  if(alt){
   line(ctx,-18,-49,-13,-45,accent,1.8);line(ctx,18,-49,13,-45,accent,1.8);
   line(ctx,-17,-10,0,-7,accent,1.5);line(ctx,17,-10,0,-7,accent,1.5);
   circle(ctx,-7,-60,1.6,accent);circle(ctx,7,-60,1.6,accent);
   if(id==='knight'||id==='mercenary')path(ctx,[[0,-57],[4,-51],[0,-45],[-4,-51]],accent,dark,.7);
   if(id==='marie'||id==='idora'){line(ctx,-13,-16,-17,-24,accent,1.5);line(ctx,13,-16,17,-24,accent,1.5);}
   if(id==='farmer'||id==='ivy'){circle(ctx,-14,-27,2.2,accent);circle(ctx,14,-27,2.2,accent);}
  }
  ctx.restore();
 }
 function drawPreview(canvas,id,item){
  if(!canvas)return;const ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);
  const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#24364b');g.addColorStop(1,'#101a29');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#ffffff16';ctx.lineWidth=1;for(let y=12;y<h;y+=18){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  const isDefault=item?.is_default===true||String(item?.id||'').startsWith('default_');
  // Idora is normally hidden in a match, but her wardrobe explicitly previews
  // the true body together with one follower. This does not affect match rendering.
  if(id==='idora'){
   drawModel(ctx,w*.43,h*.91,1.02,'idora',item);
   drawModel(ctx,w*.76,h*.93,.68,'flab',{...item,style:{...(item?.style||{}),color:isDefault?'#a16b58':(item?.style?.accent||'#ddd4ff'),accent:isDefault?'#f4d1b2':(item?.style?.color||'#7063a2')}});
   ctx.fillStyle='#e8dcff';ctx.textAlign='center';ctx.font='bold 9px sans-serif';ctx.fillText('イドーラ ＋ 信者',w/2,13);
   return;
  }
  // Initial costumes must always use the original in-game standing artwork.
  // Never route defaults through the generic silhouette renderer.
  if(isDefault){
   if(window.SoulHuntBaseCharacterPreview?.draw(ctx,id,w,h))return;
   ctx.fillStyle='#f1d8a5';ctx.textAlign='center';ctx.font='bold 12px sans-serif';
   ctx.fillText('既存の立ち絵を読み込めません',w/2,h/2);
   return;
  }
  // R wardrobe preview: retain the original character art and apply a fitted
  // garment panel, not horns or detached decorative shapes.
  if(window.SoulHuntBaseCharacterPreview?.draw(ctx,id,w,h)){
   const accent=item?.style?.accent||BASE[id]?.a||'#e8d49b';
   const fabric=item?.style?.color||BASE[id]?.c||'#596b80';
   ctx.save();ctx.translate(w/2,h*.66);ctx.scale(1.42,1.42);
   ctx.globalAlpha=.88;
   path(ctx,[[-10,-12],[-7,-16],[7,-16],[10,-12],[8,9],[0,14],[-8,9]],fabric,accent,1.5);
   line(ctx,-6,-12,0,-5,accent,1.4);line(ctx,6,-12,0,-5,accent,1.4);
   if(item?.style?.motif==='star'||item?.style?.motif==='diamond'){
    path(ctx,[[0,-3],[3,1],[0,5],[-3,1]],accent,null);
   }else if(item?.style?.motif==='cross'){
    line(ctx,0,-2,0,6,accent,1.5);line(ctx,-3,2,3,2,accent,1.5);
   }else{
    line(ctx,-4,3,4,3,accent,1.2);line(ctx,-3,7,3,7,accent,1.2);
   }
   ctx.restore();
   return;
  }
  drawModel(ctx,w/2,h*.91,1.08,id,item);
 }
 function drawMatch(ctx,x,y,scale,id,item){
  if(!ctx||!item)return;
  const isDefault=item.is_default===true||String(item.id||'').startsWith('default_');
  if(isDefault)return;
  // A fitted clothing overlay changes the garment area itself while staying
  // inside the character silhouette. No horns, halo, cape, or outer ellipse.
  const cfg=BASE[id]||BASE.itako,st=item.style||{};
  const fabric=st.color||cfg.c,accent=st.accent||cfg.a,dark=shade(fabric,-24);
  ctx.save();ctx.translate(x,y);ctx.scale(scale*1.08,scale*1.08);
  ctx.globalAlpha=.94;ctx.lineJoin='round';ctx.lineCap='round';
  path(ctx,[[-11,-9],[-7,-13],[7,-13],[11,-9],[9,15],[4,22],[0,17],[-4,22],[-9,15]],fabric,dark,1.2);
  path(ctx,[[-7,-10],[0,-4],[7,-10],[4,3],[0,8],[-4,3]],shade(fabric,18),dark,.8);
  line(ctx,-8,8,8,8,accent,1.8);
  line(ctx,-6,14,6,14,accent,1.3);
  const motif=String(st.motif||cfg.kind);
  if(motif==='cross'||motif==='nurse'){line(ctx,0,-2,0,7,accent,1.7);line(ctx,-3,2,3,2,accent,1.7);}
  else if(motif==='leaf'||motif==='vine'||motif==='farm'){path(ctx,[[-1,-2],[4,-6],[5,0],[0,4]],accent,dark,.7);}
  else if(motif==='diamond'||motif==='star'){path(ctx,[[0,-5],[4,0],[0,5],[-4,0]],accent,dark,.8);}
  else if(motif==='moon'){ctx.beginPath();ctx.arc(0,0,4,.35,Math.PI*1.65);ctx.strokeStyle=accent;ctx.lineWidth=1.7;ctx.stroke();}
  else {circle(ctx,0,0,2.4,accent);}
  ctx.restore();
 }
 }
 window.SoulHuntOutfitArt={drawPreview,drawMatch,characters:Object.keys(BASE)};
})();