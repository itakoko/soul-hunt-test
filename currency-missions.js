(function(){
 'use strict';
 if(window.__SH_CURRENCY_MISSIONS__)return;
 window.__SH_CURRENCY_MISSIONS__=true;
 const $=id=>document.getElementById(id);
 let busy=false,lastLoad=0;
 const style=document.createElement('style');
 style.textContent=`
 #sh-currency-missions{margin:12px 0;padding:12px;border:1px solid #ffffff24;border-radius:12px;background:#0d1727}
 #sh-currency-missions h3{margin:0 0 8px;font-size:15px;color:#f1d99d}
 #sh-currency-missions h4{margin:10px 0 6px;font-size:12px;color:#b9d7f0}
 .sh-cm-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
 .sh-cm-card{min-width:0;padding:9px;border:1px solid #ffffff1c;border-radius:9px;background:#172337}
 .sh-cm-card b{display:block;font-size:11px}
 .sh-cm-card small{display:block;margin:4px 0;color:#bdc9d9;font-size:10px}
 .sh-cm-card button{position:static!important;width:100%;min-height:34px;padding:5px;border:1px solid #d6bd7d;border-radius:7px;background:#594724;color:#fff;font-size:10px}
 .sh-cm-card button:disabled{opacity:.55;background:#344055}
 #sh-cm-status{min-height:1.2em;margin:6px 0 0;color:#bce8d0;font-size:11px;text-align:center}
 @media(max-width:650px){.sh-cm-list{grid-template-columns:1fr}}
 `;
 document.head.appendChild(style);
 function panel(){
  const root=$('sh-cosmetics-overlay'),items=$('sh-cosmetics-items');
  if(!root||!items)return null;
  let box=$('sh-currency-missions');
  if(!box){box=document.createElement('section');box.id='sh-currency-missions';box.innerHTML='<h3>🎯 デイリー・ウィークリーミッション</h3><div id="sh-cm-content">ミッションを読み込み中…</div><p id="sh-cm-status" role="status"></p>';items.parentNode.insertBefore(box,items);}
  return box;
 }
 async function load(force=false){
  const overlay=$('sh-cosmetics-overlay');
  if(!overlay||getComputedStyle(overlay).display==='none'||busy||(!force&&Date.now()-lastLoad<7000))return;
  lastLoad=Date.now();
  const cloud=window.__SH_PLAYER_CLOUD__;
  if(!cloud)return;
  try{
   const {data,error}=await cloud.rpc('get_soul_hunt_mission_state');
   if(error)throw error;
   render(data||{});
  }catch(e){const c=$('sh-cm-content');if(c)c.textContent='ミッション情報を読み込めませんでした。';}
 }
 function render(data){
  panel();const host=$('sh-cm-content');if(!host)return;host.replaceChildren();
  const groups=[['デイリー',data.daily||[]],['ウィークリー',data.weekly||[]]];
  for(const [heading,list] of groups){
   const h=document.createElement('h4');h.textContent=heading;host.appendChild(h);
   const grid=document.createElement('div');grid.className='sh-cm-list';
   list.forEach(m=>{
    const card=document.createElement('article');card.className='sh-cm-card';
    const title=document.createElement('b');title.textContent=m.label;
    const detail=document.createElement('small');detail.textContent='進捗 '+m.progress+'/'+m.target+'　報酬：🧩 '+Number(m.clues).toLocaleString()+' / ◆ '+Number(m.shards).toLocaleString();
    const button=document.createElement('button');button.type='button';
    button.textContent=m.claimed?'✓ 受取済み':m.progress>=m.target?'報酬を受け取る':'達成すると受取可能';
    button.disabled=!!m.claimed||m.progress<m.target||busy;
    button.addEventListener('click',()=>claim(m.id));
    card.append(title,detail,button);grid.appendChild(card);
   });
   host.appendChild(grid);
  }
  const status=$('sh-cm-status');if(status)status.textContent='毎日0時（日本時間）にデイリー、毎週月曜0時にウィークリーが更新されます。';
 }
 async function claim(id){
  if(busy)return;busy=true;const status=$('sh-cm-status');if(status)status.textContent='報酬を受け取っています…';
  try{
   const cloud=window.__SH_PLAYER_CLOUD__;
   const {data,error}=await cloud.rpc('claim_soul_hunt_mission',{p_mission_id:id});
   if(error)throw error;
   if(window.SoulHuntCosmetics?.refresh)await window.SoulHuntCosmetics.refresh();
   if(status)status.textContent='獲得：🧩 '+Number(data?.clues_awarded||0).toLocaleString()+' / ◆ '+Number(data?.shards_awarded||0).toLocaleString();
   lastLoad=0;busy=false;await load(true);
  }catch(e){if(status)status.textContent=e.message==='mission not completed'?'まだ条件を達成していません。':e.message==='daily reward cap reached'?'本日の獲得上限に達しています。':'受け取りに失敗しました。';busy=false;}
 }
 setInterval(()=>load(false),2000);
 window.addEventListener('sh-player-account-ready',()=>load(true));
 window.SoulHuntCurrencyMissions={refresh:()=>load(true)};
})();