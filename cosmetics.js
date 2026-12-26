/* SOUL HUNT cosmetics, shards and activity rewards */
(function(){
 'use strict';
 if(window.__SH_COSMETICS_V1__)return;
 window.__SH_COSMETICS_V1__=true;
 const CHARACTERS=[
  ['itako','イタコ'],['gambler','ギャンブラー'],['doctor','医師'],['mercenary','傭兵'],
  ['traveler','旅人'],['helper','灯守'],['magician','マジシャン'],['collector','集め人'],
  ['offense','オフェンス'],['farmer','農家'],['dopagagi','ドパガギ'],['knight','騎士'],
  ['flab','フラバルー'],['ivy','アイヴィ'],['marie','マリー'],['idora','イドーラ'],['nurse','ナース']
 ];
 const SLOTS=[['outfit','衣装'],['accessory','携帯品'],['pet','ペット'],['carryItem','持ち物']];
 let cloud=null,account=null,selectedCharacter='itako',selectedSlot='outfit',loading=false,matchToken='',rewardSequence=0;
 let chaseElapsed=0,rescueWasActive=false,occupiedBefore=0,lastState='';
 const $=id=>document.getElementById(id);
 function ownedCharacters(){return new Set([...(account?.owned_survivor_characters||[]),...(account?.owned_hunter_characters||[])]);}
 function isOwnedCharacter(id){return window.__SH_TEST_SERVER__===true||ownedCharacters().has(id);}
 function ownedItem(id){return Array.isArray(account?.owned_cosmetics)&&account.owned_cosmetics.includes(id);}
 function equippedFor(id){return account?.equipped_cosmetics?.[id]||{};}
 function catalog(){return Array.isArray(account?.catalog)?account.catalog:[];}
 function itemById(id){return catalog().find(x=>x.id===id)||null;}
 function characterName(id){return CHARACTERS.find(([key])=>key===id)?.[1]||'このキャラクター';}
 function compatibleWithSelectedCharacter(item){return item.slot==='outfit'?item.character_id===selectedCharacter:(item.character_id===null||item.character_id===selectedCharacter);}
 function updateDaily(){const c=$('sh-cosmetics-daily');if(!c||!account)return;const clues=Number(account.daily_clue_earned)||0,shards=Number(account.daily_shards_earned)||0;c.textContent='本日の獲得：🧩 手掛かり '+clues.toLocaleString()+' / '+(Number(account.daily_clue_limit)||1200).toLocaleString()+'　◆ 欠片 '+shards.toLocaleString()+' / '+(Number(account.daily_shards_limit)||300).toLocaleString();}
 function message(t){const e=$('sh-cosmetics-message');if(e)e.textContent=t;}
 async function refresh(){if(!cloud&&window.SoulHuntAICloud?.ensureAnonymousSession)await window.SoulHuntAICloud.ensureAnonymousSession();if(!cloud)cloud=window.__SH_PLAYER_CLOUD__||null;if(!cloud)throw new Error('player session unavailable');const {data,error}=await cloud.rpc('get_soul_hunt_cosmetics_state');if(error)throw error;if(!data||!Array.isArray(data.catalog))throw new Error('cosmetics state response invalid');account=data;window.__SHCosmeticState=account;window.__SHCosmeticCatalog=catalog();window.__SHEquippedCosmetics=account.equipped_cosmetics||{};updateDaily();render();return true;}
 function makeMenu(){
  const home=$('sh-home-menu'),grid=home?.querySelector('.sh-menu-grid');if(!grid||$('sh-menu-cosmetics'))return;
  const button=document.createElement('button');button.type='button';button.id='sh-menu-cosmetics';button.className='sh-menu-card';button.innerHTML='<strong>👗 衣装</strong><span>キャラクターの衣装・携帯品・ペットを変更</span><em>利用可能</em>';
  const shop=$('sh-menu-shop');if(shop?.nextSibling)grid.insertBefore(button,shop.nextSibling);else grid.appendChild(button);
  button.addEventListener('click',async()=>{const overlay=$('sh-cosmetics-overlay');if(!overlay)return;overlay.style.display='flex';home.style.display='none';try{await refresh();}catch(e){console.warn('[SOUL HUNT] cosmetics load failed:',e);message(String(e?.message||'').includes('Anonymous sign-ins are disabled')?'テストサーバーの匿名ログインが無効です。管理者による設定が必要です。':'所持品を読み込めませんでした。通信状態を確認してください。');}});
  const daily=document.createElement('div');daily.id='sh-cosmetics-daily';daily.textContent='本日の獲得量を確認中…';
  const host=$('sh-clue-area')||home.querySelector('.sh-home-foot');if(host?.parentNode)host.parentNode.insertBefore(daily,host.nextSibling);else home.querySelector('.sh-home-panel')?.appendChild(daily);
 }
 function makeOverlay(){
  if($('sh-cosmetics-overlay'))return;
  const overlay=document.createElement('section');overlay.id='sh-cosmetics-overlay';
  overlay.innerHTML='<div class="sh-cosmetics-panel"><header><div><h2>👗 衣装・携帯品</h2><p>衣装はキャラクターごとに専用です。テストサーバーでは全衣装・携帯品・ペットを所持済みです。</p></div><div id="sh-cosmetics-wallet"></div></header><div class="sh-cosmetics-controls"><label>キャラクター<select id="sh-cosmetics-character"></select></label><div id="sh-cosmetics-tabs"></div></div><div id="sh-cosmetics-items"></div><p id="sh-cosmetics-message" role="status"></p><button type="button" id="sh-cosmetics-back">← ホーム画面へ戻る</button></div>';
  document.body.appendChild(overlay);
  const css=document.createElement('link');css.rel='stylesheet';css.href='cosmetics.css?v=20261226-fullbody-rarity-2';document.head.appendChild(css);
  const select=$('sh-cosmetics-character');
  CHARACTERS.forEach(([id,name])=>{const o=document.createElement('option');o.value=id;o.textContent=name;select.appendChild(o);});
  select.value=selectedCharacter;select.addEventListener('change',()=>{selectedCharacter=select.value;render();});
  const tabs=$('sh-cosmetics-tabs');
  SLOTS.forEach(([id,name])=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.dataset.slot=id;b.setAttribute('aria-pressed',String(id===selectedSlot));b.addEventListener('click',()=>{selectedSlot=id;render();});tabs.appendChild(b);});
  $('sh-cosmetics-back').addEventListener('click',()=>{overlay.style.display='none';$('sh-home-menu').style.display='flex';});
  overlay.addEventListener('click',e=>{if(e.target===overlay){overlay.style.display='none';$('sh-home-menu').style.display='flex';}});
 }
 function render(){
  if(!$('sh-cosmetics-items'))return;
  const select=$('sh-cosmetics-character');
  if(account){Array.from(select.options).forEach(o=>{o.disabled=!isOwnedCharacter(o.value);});if(!isOwnedCharacter(selectedCharacter)){selectedCharacter=CHARACTERS.find(x=>isOwnedCharacter(x[0]))?.[0]||'itako';select.value=selectedCharacter;}}
  $('sh-cosmetics-wallet').textContent='🧩 '+(Number(account?.clue_fragments)||0).toLocaleString()+'　◆ 欠片 '+(Number(account?.shards)||0).toLocaleString();
  $('sh-cosmetics-tabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.slot===selectedSlot)));
  const list=catalog().filter(item=>item.slot===selectedSlot&&compatibleWithSelectedCharacter(item));
  const equipped=equippedFor(selectedCharacter),host=$('sh-cosmetics-items');host.innerHTML='';
  if(!list.length){host.textContent='このカテゴリのアイテムはまだありません。';return;}
  list.forEach(item=>{
   const own=ownedItem(item.id),active=equipped[selectedSlot]===item.id,card=document.createElement('article');card.className='sh-cosmetic-card';
   const icon=document.createElement('div');icon.className='icon';icon.textContent=item.icon||'✨';
   const title=document.createElement('b');title.textContent=item.name;
   const rarity=document.createElement('span');rarity.className='sh-cosmetic-rarity rarity-'+String(item.rarity||'R').toLowerCase();rarity.textContent=String(item.rarity||'R');
   if(item.slot==='outfit'){const preview=document.createElement('img');preview.className='sh-cosmetic-preview';preview.alt=item.name+'の全身衣装';preview.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(outfitSvg(item));card.appendChild(preview);}
   const desc=document.createElement('small');desc.textContent=item.slot==='outfit'?(item.is_default?characterName(item.character_id)+'専用の初期衣装':characterName(item.character_id)+'専用の衣装'):(item.character_id?characterName(item.character_id)+'専用':'キャラクター共通');
   const button=document.createElement('button');button.type='button';button.textContent=active?'✓ 装備中':own?'装備する':('◆ '+Number(item.price_shards).toLocaleString()+' 欠片で獲得');
   button.disabled=active||loading||(!own&&!isOwnedCharacter(selectedCharacter));button.addEventListener('click',()=>own?equip(item):buy(item));
   card.append(icon,rarity,title,desc,button);host.appendChild(card);
  });
 }
 async function buy(item){
  if(loading||!cloud)return;if(!compatibleWithSelectedCharacter(item)){message('この衣装は選択中のキャラクター専用です。');return;}if(!isOwnedCharacter(selectedCharacter)){message('先にキャラクターを解放してください。');return;}
  loading=true;render();try{const {data,error}=await cloud.rpc('buy_soul_hunt_cosmetic',{p_item_id:item.id});if(error)throw error;message(item.name+'を獲得しました。');await refresh();}
  catch(e){message(e.message==='not enough shards'?'欠片が足りません。':e.message==='cosmetic already owned'?'このアイテムは所持済みです。':'購入を保存できませんでした。');}
  finally{loading=false;render();}
 }
 async function equip(item){
  if(loading||!cloud)return;if(!compatibleWithSelectedCharacter(item)){message('この衣装は選択中のキャラクター専用です。');return;}if(!ownedItem(item.id)){message('所持していないアイテムは装備できません。');return;}
  loading=true;render();try{const {data,error}=await cloud.rpc('equip_soul_hunt_cosmetic',{p_character_id:selectedCharacter,p_slot:selectedSlot,p_item_id:item.id});if(error)throw error;account.equipped_cosmetics=data.equipped_cosmetics||account.equipped_cosmetics;window.__SHEquippedCosmetics=account.equipped_cosmetics;message(item.name+'を装備しました。');await refresh();}
  catch(e){message('装備状態を保存できませんでした。'+(e.message||''));}finally{loading=false;render();}
 }
 async function award(type){
  if(!cloud||!window.__SH_PLAYER_ACCOUNT_ID__)return false;
  const id=window.__SH_PLAYER_ACCOUNT_ID__;const token=matchToken||(id+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8));
  const key=token+':'+type+':'+(++rewardSequence),{data,error}=await cloud.rpc('award_soul_hunt_clues',{p_event_key:key,p_reward_type:type});
  if(error){if(!String(error.message||'').includes('daily'))console.warn('[SOUL HUNT] activity reward was not saved:',error.message);return false;}
  if(data){account=Object.assign({},account||{},{clue_fragments:Number(data.clue_fragments)||0,shards:Number(data.shards)||0,daily_clue_earned:Number(data.daily_clue_earned)||0,daily_clue_limit:Number(data.daily_clue_limit)||1200,daily_shards_earned:Number(data.daily_shards_earned)||0,daily_shards_limit:Number(data.daily_shards_limit)||300});window.__SHCosmeticState=account;updateDaily();render();}
  return true;
 }
 function occupiedCount(){try{return Array.isArray(chairs)?chairs.filter(ch=>ch&&ch.occupant).length:0;}catch(_){return 0;}}
 function distanceToHunter(){try{const h=HN?.soul?{x:HN.sx,y:HN.sy}:HN;return Math.hypot((S?.x||0)-(h?.x||0),(S?.y||0)-(h?.y||0));}catch(_){return Infinity;}}
 function distanceHunterToSurvivor(){try{const list=typeof SURVIVORS==='function'?SURVIVORS():[];return list.reduce((best,v)=>Math.min(best,Math.hypot((HN?.x||0)-(v?.x||0),(HN?.y||0)-(v?.y||0))),Infinity);}catch(_){return Infinity;}}
 function track(dt){
  if(typeof state==='undefined'||state!=='play'||!Number.isFinite(dt))return;
  if(lastState!=='play'){matchToken=(window.__SH_PLAYER_ACCOUNT_ID__||'')+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);rewardSequence=0;chaseElapsed=0;rescueWasActive=false;}
  lastState='play';const step=Math.max(0,Math.min(.25,dt));let chasing=false;
  if(typeof playerRole!=='undefined'&&playerRole==='survivor')chasing=typeof S!=='undefined'&&!S.down&&!S.escaped&&distanceToHunter()<=320;
  else if(typeof playerRole!=='undefined'&&playerRole==='hunter')chasing=distanceHunterToSurvivor()<=320;
  if(chasing){chaseElapsed+=step;if(chaseElapsed>=20){chaseElapsed-=20;award('chase');}}else chaseElapsed=0;
  if(typeof playerRole!=='undefined'&&playerRole==='survivor'&&typeof S!=='undefined'){
   const progress=Number(S.rescueProgress)||0,occupied=occupiedCount();
   if(progress>0)rescueWasActive=true;
   if(rescueWasActive&&progress<=0&&occupied<occupiedBefore){rescueWasActive=false;award('rescue');}
   if(progress<=0&&occupied>=occupiedBefore)rescueWasActive=false;
   occupiedBefore=occupied;
  }
 }
 function actorLoadout(actor,characterId,isPlayer){
  if(isPlayer&&account)return {equipped:equippedFor(characterId),owned:account.owned_cosmetics||[]};
  let ai=null;try{const api=window.SoulHuntAIAccounts;ai=actor?.aiAccountId&&api?.get?api.get(actor.aiAccountId):null;if(!ai)ai=api?.getActive?.().find(x=>x.entity===actor)?.account||null;}catch(_){}
  if(!ai)return null;const eq=ai.equipped?.cosmetics?.[characterId]||{},inv=ai.inventory||{};
  const owned=[...(inv.outfits||[]),...(inv.accessories||[]),...(inv.pets||[]),...(inv.carryItems||[])];return {equipped:eq,owned};
 }
 function safeColor(value,fallback){return /^#[0-9a-f]{6}$/i.test(String(value||''))?value:fallback;}
 const OUTFIT_SHAPES={
  itako:{kind:'robe',hair:'#29253a',head:'ornament',mark:'rune'},
  gambler:{kind:'coat',hair:'#49342d',head:'slick',mark:'diamond'},
  doctor:{kind:'coat',hair:'#59483e',head:'cap',mark:'cross'},
  mercenary:{kind:'uniform',hair:'#342d2a',head:'band',mark:'shield'},
  traveler:{kind:'cloak',hair:'#6b4935',head:'hood',mark:'star'},
  helper:{kind:'coat',hair:'#303d42',head:'lantern',mark:'wave'},
  magician:{kind:'tailcoat',hair:'#30253e',head:'top',mark:'star'},
  collector:{kind:'cloak',hair:'#594334',head:'roundhat',mark:'dots'},
  offense:{kind:'sport',hair:'#53352d',head:'band',mark:'stripe'},
  farmer:{kind:'work',hair:'#4a3b2b',head:'straw',mark:'leaf'},
  dopagagi:{kind:'tech',hair:'#263b49',head:'goggles',mark:'bolt'},
  knight:{kind:'armor',hair:'#3b3c49',head:'crest',mark:'shield'},
  flab:{kind:'jester',hair:'#302337',head:'jester',mark:'diamond'},
  ivy:{kind:'dress',hair:'#8a8580',head:'widehat',mark:'leaf'},
  marie:{kind:'dress',hair:'#79566f',head:'crown',mark:'star'},
  idora:{kind:'robe',hair:'#302943',head:'veil',mark:'rune'},
  nurse:{kind:'uniform',hair:'#4b5963',head:'nurse',mark:'cross'}
 };
 function outfitSvg(item){
  const id=item.character_id,shape=OUTFIT_SHAPES[id]||OUTFIT_SHAPES.itako,style=item.style||{};
  const main=safeColor(style.color,'#65758a'),accent=safeColor(style.accent,'#e6d5a7'),hair=shape.hair;
  const dress=['robe','dress','cloak','jester'].includes(shape.kind);
  const lower=dress
   ? '<path d="M35 57 Q48 52 61 57 L76 112 Q48 121 20 112 Z" fill="'+main+'" stroke="#25232b" stroke-width="2"/><path d="M35 62 L48 108 L61 62" fill="none" stroke="'+accent+'" stroke-width="3"/>'
   : '<path d="M34 57 L62 57 L67 91 L57 92 L53 76 L49 93 L29 93 L27 76 L22 92 L13 90 L20 58 Z" fill="'+main+'" stroke="#25232b" stroke-width="2"/>';
  const head={
   ornament:'<path d="M34 20 L29 8 L40 15 L48 4 L55 16 L63 9 L60 23" fill="'+accent+'" stroke="#302638" stroke-width="2"/>',
   slick:'<path d="M28 23 Q29 3 49 8 Q66 9 66 24 L58 20 L39 17 Z" fill="'+hair+'"/>',
   cap:'<path d="M29 19 Q34 4 51 9 Q63 12 64 22 L30 22 Z" fill="'+main+'" stroke="'+accent+'" stroke-width="2"/>',
   band:'<path d="M28 19 Q48 11 67 20 L65 26 Q46 19 29 27 Z" fill="'+accent+'"/>',
   hood:'<path d="M25 30 Q23 3 48 5 Q73 4 70 31 L62 25 L35 25 Z" fill="'+main+'" stroke="'+accent+'" stroke-width="2"/>',
   lantern:'<path d="M40 7 L56 7 L60 18 L48 24 L36 18 Z" fill="'+accent+'" stroke="#3b3026" stroke-width="2"/>',
   top:'<path d="M31 17 L35 4 L58 4 L64 17 Z M37 4 L37 0 L56 0 L56 4" fill="'+main+'" stroke="'+accent+'" stroke-width="2"/>',
   roundhat:'<ellipse cx="48" cy="12" rx="25" ry="7" fill="'+main+'" stroke="'+accent+'" stroke-width="2"/><path d="M37 12 L40 3 L56 3 L60 12" fill="'+main+'"/>',
   straw:'<ellipse cx="48" cy="13" rx="27" ry="7" fill="'+accent+'" stroke="#55442e" stroke-width="2"/><path d="M37 13 L40 4 L56 4 L60 13" fill="'+main+'"/>',
   goggles:'<path d="M29 18 Q48 8 67 18" fill="none" stroke="'+accent+'" stroke-width="5"/><circle cx="39" cy="20" r="6" fill="#8ee5ef" stroke="#243e50" stroke-width="2"/><circle cx="57" cy="20" r="6" fill="#8ee5ef" stroke="#243e50" stroke-width="2"/>',
   crest:'<path d="M34 16 L40 2 L48 11 L56 1 L63 18" fill="'+accent+'" stroke="#34384b" stroke-width="2"/>',
   jester:'<path d="M31 17 Q24 0 17 5 L29 27 M64 17 Q72 0 80 5 L67 27" fill="'+main+'" stroke="'+accent+'" stroke-width="3"/>',
   widehat:'<ellipse cx="48" cy="13" rx="34" ry="7" fill="'+main+'" stroke="'+accent+'" stroke-width="2"/>',
   crown:'<path d="M29 18 L25 5 L39 13 L48 1 L57 13 L71 5 L67 19 Z" fill="'+accent+'" stroke="#6e4d61" stroke-width="2"/>',
   veil:'<path d="M29 12 Q48 -1 67 12 L71 48 L25 48 Z" fill="'+main+'" opacity=".65" stroke="'+accent+'" stroke-width="2"/>',
   nurse:'<path d="M30 17 Q33 4 48 5 Q63 4 66 17 Z" fill="#f4f3ed" stroke="'+accent+'" stroke-width="2"/><path d="M48 7 V16 M43 11.5 H53" stroke="#b64b58" stroke-width="2"/>'
  }[shape.head];
  const decoration=shape.mark==='cross'?'<path d="M45 48 H51 V57 H60 V63 H51 V72 H45 V63 H36 V57 H45 Z" fill="'+accent+'"/>':
   shape.mark==='leaf'?'<path d="M48 48 Q68 45 58 65 Q43 65 48 48 M48 53 Q39 58 40 70" fill="'+accent+'" stroke="#40533b" stroke-width="1.5"/>':
   shape.mark==='shield'?'<path d="M48 46 L60 51 L58 66 L48 74 L38 66 L36 51 Z" fill="'+accent+'" stroke="#34384b" stroke-width="2"/>':
   shape.mark==='star'?'<path d="M48 46 L52 56 L63 57 L55 64 L57 75 L48 69 L39 75 L41 64 L33 57 L44 56 Z" fill="'+accent+'"/>':
   shape.mark==='diamond'?'<path d="M48 46 L59 59 L48 73 L37 59 Z" fill="'+accent+'"/>':
   shape.mark==='stripe'?'<path d="M30 62 L65 52 L67 59 L32 69 Z" fill="'+accent+'"/>':
   shape.mark==='bolt'?'<path d="M51 44 L38 62 L47 62 L43 78 L59 56 L50 56 Z" fill="'+accent+'"/>':
   shape.mark==='dots'?'<circle cx="40" cy="55" r="3" fill="'+accent+'"/><circle cx="56" cy="55" r="3" fill="'+accent+'"/><circle cx="48" cy="68" r="3" fill="'+accent+'"/>':
   shape.mark==='wave'?'<path d="M34 55 Q42 47 49 55 T64 55 M34 64 Q42 56 49 64 T64 64" fill="none" stroke="'+accent+'" stroke-width="3"/>':
   '<path d="M48 45 L59 60 L48 76 L37 60 Z" fill="none" stroke="'+accent+'" stroke-width="3"/>';
  const arms='<path d="M29 42 L17 70 L24 75 L38 53 M67 42 L79 70 L72 75 L58 53" fill="none" stroke="'+main+'" stroke-width="10" stroke-linecap="round"/>';
  const variantLayer=item.is_default?'':(dress
   ? '<path d="M29 48 L12 111 L24 116 L43 72 Z M67 48 L84 111 L72 116 L53 72 Z" fill="'+accent+'" opacity=".82" stroke="#302b39" stroke-width="1.5"/><path d="M25 105 Q48 115 71 105" fill="none" stroke="'+accent+'" stroke-width="3"/>'
   : '<path d="M28 43 L18 58 L30 66 L38 52 Z M68 43 L78 58 L66 66 L58 52 Z" fill="'+accent+'" stroke="#302b39" stroke-width="1.5"/><path d="M37 58 L48 72 L59 58" fill="none" stroke="'+accent+'" stroke-width="3"/>');
  const legs='<path d="M34 88 L31 112 L42 112 L47 91 M62 88 L65 112 L54 112 L49 91" fill="none" stroke="#34313a" stroke-width="8" stroke-linecap="round"/><path d="M28 112 H43 M53 112 H69" stroke="'+accent+'" stroke-width="5" stroke-linecap="round"/>';
  const collar='<path d="M36 35 L48 47 L60 35 L56 57 L40 57 Z" fill="'+accent+'" stroke="#39313b" stroke-width="1.5"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="128" viewBox="0 0 96 128"><ellipse cx="48" cy="119" rx="26" ry="5" fill="#000" opacity=".25"/>'+legs+arms+'<path d="M34 35 Q48 29 62 35 L'+(dress?'76 112 Q48 121 20 112':'67 91 L29 93 L22 58')+' Z" fill="'+main+'" stroke="#282733" stroke-width="2"/>'+lower+collar+'<path d="M29 39 Q48 29 67 39 L62 57 L34 57 Z" fill="'+main+'" stroke="'+accent+'" stroke-width="1.5"/>'+variantLayer+decoration+'<path d="M34 20 Q48 12 62 20 L64 34 Q48 43 32 34 Z" fill="'+hair+'"/><ellipse cx="48" cy="27" rx="13" ry="16" fill="#e8c9b8" stroke="#55434a" stroke-width="1.5"/><path d="M35 25 Q34 7 50 8 Q66 8 62 27 L57 19 L40 20 Z" fill="'+hair+'"/><circle cx="43" cy="28" r="1.7" fill="#30252c"/><circle cx="53" cy="28" r="1.7" fill="#30252c"/><path d="M44 35 Q48 38 52 35" fill="none" stroke="#9d6266" stroke-width="1.5"/>'+head+'<path d="M36 78 L60 78" stroke="'+accent+'" stroke-width="2"/><path d="M40 91 L48 98 L56 91" fill="none" stroke="'+accent+'" stroke-width="2"/></svg>';
 }
 const spriteCache=new Map();
 function outfitSprite(item){let entry=spriteCache.get(item.id);if(entry)return entry;const img=new Image();entry={img,ready:false};img.onload=()=>{entry.ready=true;};img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(outfitSvg(item));spriteCache.set(item.id,entry);return entry;}
 function drawCosmetics(){
  if(typeof state==='undefined'||state!=='play'||typeof x==='undefined'||!x?.canvas)return;
  const cs=window.soulHuntCameraState;if(!cs||!Number.isFinite(Number(cs.zoom)))return;
  const ctx=x,zoom=Number(cs.zoom)||1,dpr=Number(window.devicePixelRatio)||1,cw=ctx.canvas.width/dpr,ch=ctx.canvas.height/dpr;
  const paint=(actor,charId,isPlayer)=>{
   if(!actor||!charId)return;const loadout=actorLoadout(actor,charId,isPlayer);if(!loadout)return;
   const get=id=>loadout.owned.includes(id)?itemById(id):null;
   const outfit=get(loadout.equipped.outfit),accessory=get(loadout.equipped.accessory),pet=get(loadout.equipped.pet),carry=get(loadout.equipped.carryItem);
   if(!outfit&&!accessory&&!pet&&!carry)return;
   const px=(Number(actor.x)-Number(cs.cx||0))*zoom,py=(Number(actor.y)-Number(cs.cy||0))*zoom;
   if(!Number.isFinite(px)||!Number.isFinite(py)||px<-70||py<-70||px>cw+70||py>ch+70)return;
   ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.textAlign='center';ctx.textBaseline='middle';
   if(outfit){const sprite=outfitSprite(outfit);if(sprite.ready){ctx.globalAlpha=1;ctx.drawImage(sprite.img,px-20*zoom,py-29*zoom,40*zoom,58*zoom);}}
   if(accessory){ctx.globalAlpha=1;ctx.font='15px system-ui';ctx.fillText(accessory.style?.badge||accessory.icon,px,py-35);}
   if(pet){ctx.globalAlpha=1;ctx.font='17px system-ui';ctx.fillText(pet.style?.companion||pet.icon,px+20,py+18);}
   if(carry){ctx.globalAlpha=1;ctx.font='14px system-ui';ctx.fillText(carry.style?.badge||carry.icon,px-20,py+18);}
   ctx.restore();
  };
  try{
   if(typeof playerRole!=='undefined'&&playerRole==='hunter')paint(HN,hunterVisual,true);
   if(typeof playerRole!=='undefined'&&playerRole==='survivor')paint(S,survivorVisual,true);
   const list=typeof SURVIVORS==='function'?SURVIVORS():[];
   list.forEach(v=>{if(v===S)return;const id=CHARACTERS.some(q=>q[0]===v.role)?v.role:null;if(id)paint(v,id,false);});
   if(typeof playerRole!=='undefined'&&playerRole==='survivor'){const id=window.__shAIHunterCharacter||HN?.type||hunterVisual;if(CHARACTERS.some(q=>q[0]===id))paint(HN,id,false);}
  }catch(_){}
 }
 function installDraw(){const original=window.draw;if(typeof original!=='function'||original.__shCosmeticDraw)return;const wrapped=function(){const out=original.apply(this,arguments);try{drawCosmetics();}catch(e){}return out;};wrapped.__shCosmeticDraw=true;window.draw=wrapped;}
 function boot(){makeMenu();makeOverlay();installDraw();if(window.__SH_PLAYER_CLOUD__)cloud=window.__SH_PLAYER_CLOUD__;if(cloud&&!account)refresh().catch(()=>{});}
 window.addEventListener('sh-player-account-ready',()=>{cloud=window.__SH_PLAYER_CLOUD__||cloud;refresh().catch(()=>{});});
 window.addEventListener('online',()=>{if(cloud)refresh().catch(()=>{});});
 const oldUpdate=window.update;
 if(typeof oldUpdate==='function'&&!oldUpdate.__shCosmeticRewardWrapped){const wrapped=function(dt){const before=occupiedCount();const out=oldUpdate.apply(this,arguments);if(lastState!=='play')occupiedBefore=before;track(Number(dt)||0);if(typeof state!=='undefined'&&state!=='play')lastState=state;return out;};wrapped.__shCosmeticRewardWrapped=true;window.update=wrapped;}
 window.SoulHuntCosmetics={refresh:refresh,getState:()=>account,awardActivity:award};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
 const retry=setInterval(()=>{if(!$('sh-menu-cosmetics'))boot();if(window.__SH_PLAYER_CLOUD__&&!cloud){cloud=window.__SH_PLAYER_CLOUD__;refresh().catch(()=>{});}},800);
 setTimeout(()=>clearInterval(retry),20000);
})();