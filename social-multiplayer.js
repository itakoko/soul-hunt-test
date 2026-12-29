(function(){
'use strict';
if(window.__SH_SOCIAL_V1)return;window.__SH_SOCIAL_V1=true;
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const survivors=[['itako','イタコ'],['gambler','ギャンブラー'],['doctor','医師'],['mercenary','傭兵'],['traveler','旅人'],['helper','助手'],['magician','マジシャン'],['collector','収集家'],['offense','オフェンス'],['farmer','農家'],['dopagagi','ドパガキ'],['knight','騎士']];
const hunters=[['flab','フラバルー'],['ivy','アイヴィ'],['idora','イドーラ'],['marie','王妃'],['nurse','ナース'],['judge','ジャジメント']];
let client=null,me=null,room=null,channel=null,refreshTimer=null;
const call=async(fn,args={})=>{const {data,error}=await client.rpc(fn,args);if(error)throw error;return data;};
const notify=(msg)=>{const n=$('sh-social-notice');if(n){n.textContent=msg;n.classList.add('show');setTimeout(()=>n.classList.remove('show'),3200);}};
const panel=document.createElement('section');panel.id='sh-social';panel.innerHTML='<div class="shs-shell"><header><div><small>SOUL HUNT / ONLINE</small><h2 id="shs-title">オンライン</h2></div><button id="shs-close" type="button">閉じる</button></header><nav><button data-tab="friends">フレンド</button><button data-tab="party">パーティ</button><button data-tab="match">マルチモード</button></nav><main id="shs-content"><p>接続しています…</p></main></div><div id="sh-social-notice" role="status"></div>';
document.body.appendChild(panel);
const style=document.createElement('style');style.textContent=`
#sh-social{display:none;position:fixed;inset:0;z-index:25000;background:radial-gradient(ellipse at top,#213653,#080d18 70%);color:#edf4ff;font-family:inherit;overflow:auto;padding:clamp(8px,2vw,24px);box-sizing:border-box}
.shs-shell{width:min(1050px,100%);min-height:min(700px,94vh);margin:auto;background:#101b2beF;border:1px solid #91b9e044;border-radius:18px;box-shadow:0 18px 70px #0009;padding:clamp(12px,2vw,24px);box-sizing:border-box}
.shs-shell header{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #ffffff20;padding-bottom:14px}
.shs-shell header small{letter-spacing:.2em;color:#83b6df;font-weight:900}.shs-shell h2{margin:4px 0;font-size:clamp(20px,3vw,30px)}
.shs-shell button{border:1px solid #ffffff28;border-radius:9px;background:#294765;color:white;padding:9px 13px;font-weight:800;cursor:pointer}
.shs-shell nav{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.shs-shell nav button.active{background:#c49b5b;color:#161b22}
#shs-content{min-height:380px}.shs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px}
.shs-card{padding:14px;border:1px solid #ffffff20;border-radius:12px;background:#17263a}.shs-card h3{margin:0 0 10px;font-size:16px}.shs-card p{color:#b8c8db;font-size:13px}
.shs-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 0;border-bottom:1px solid #ffffff12;flex-wrap:wrap}
.shs-row small{display:block;color:#9db1c9}.shs-scroll-list{max-height:min(48vh,430px);overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;padding-right:5px;touch-action:pan-y}.shs-scroll-list::-webkit-scrollbar{width:7px}.shs-scroll-list::-webkit-scrollbar-thumb{background:#6886a5;border-radius:8px}.shs-scroll-list::-webkit-scrollbar-track{background:#0c1725;border-radius:8px}.shs-input,.shs-select{width:100%;box-sizing:border-box;background:#0b1421;color:white;border:1px solid #ffffff35;border-radius:8px;padding:10px;margin:5px 0 9px}
.shs-actions{display:flex;gap:7px;flex-wrap:wrap}.shs-primary{background:#98713f!important}.shs-muted{background:#253548!important}
.shs-slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:14px 0}
.shs-slot{border:1px solid #ffffff2b;background:linear-gradient(145deg,#263b53,#111c2b);border-radius:12px;padding:13px;min-height:100px}
.shs-slot strong{display:block;font-size:13px;color:#c7d8eb}.shs-slot b{display:block;margin:10px 0 4px}.shs-slot.ready{border-color:#69c99b}.shs-persona{display:block;min-height:30px;color:#f2d39a;font-size:11px;line-height:1.4;margin-bottom:8px}.shs-portrait{display:grid;place-items:center;min-height:76px;border-radius:8px;background:linear-gradient(145deg,#39516c,#172538);font-weight:900;font-size:15px;margin-bottom:8px}.shs-team-slots{grid-template-columns:repeat(5,minmax(115px,1fr))}.shs-input{font-family:inherit}@media(max-width:700px){.shs-team-slots{grid-template-columns:repeat(2,minmax(0,1fr))}}
#sh-social-notice{position:fixed;bottom:20px;left:50%;transform:translate(-50%,20px);opacity:0;pointer-events:none;background:#172d43;border:1px solid #80b6db;border-radius:10px;padding:10px 16px;transition:.2s;max-width:90vw;text-align:center}
#sh-social-notice.show{opacity:1;transform:translate(-50%,0)}
@media(max-width:600px){.shs-shell{min-height:95vh}.shs-shell header{align-items:flex-start}#shs-content{min-height:300px}}
`;document.head.appendChild(style);
let activeTab='friends';
function open(tab){panel.style.display='block';document.body.style.overflow='hidden';switchTab(tab||'friends');}
function close(){panel.style.display='none';document.body.style.overflow='';if(channel){client.removeChannel(channel);channel=null;}if(refreshTimer){clearInterval(refreshTimer);refreshTimer=null;}}
async function ready(){if(!window.SoulHuntAICloud)throw new Error('クラウド接続モジュールが読み込まれていません');client=await window.SoulHuntAICloud.getPlayerClient();const {data:{user},error}=await client.auth.getUser();if(error||!user)throw error||new Error('プレイヤー認証に失敗しました');me=user.id;}
function switchTab(tab){activeTab=tab;panel.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('shs-title').textContent=({friends:'フレンド',party:'パーティ',match:'マルチモード'})[tab];render().catch(e=>notify(e.message||'読み込みに失敗しました'));}
async function render(){if(!client)await ready();const root=$('shs-content');root.innerHTML='<p>読み込み中…</p>';if(activeTab==='friends')await friends(root);else if(activeTab==='party')await party(root);else await match(root);}
async function friends(root){
 const [profiles,requests,accepted,ai]=await Promise.all([
 client.from('sh_profiles').select('user_id,display_name').neq('user_id',me).limit(100),
 client.from('sh_friendships').select('id,requester_id,addressee_id,status,created_at').eq('addressee_id',me).eq('status','pending'),
 client.from('sh_friendships').select('id,requester_id,addressee_id,status').eq('status','accepted'),
 client.from('sh_ai_friendships').select('ai_account_id')
 ]);
 for(const r of [profiles,requests,accepted,ai])if(r.error)throw r.error;
 const friendIds=new Set(accepted.data.map(x=>x.requester_id===me?x.addressee_id:x.requester_id));
 const profileMap=new Map(profiles.data.map(x=>[x.user_id,x]));
 const aiIds=ai.data.map(x=>x.ai_account_id);let aiRows=[];
 if(aiIds.length){const q=await client.from('soul_hunt_ai_accounts').select('id,name,personality,main_role').in('id',aiIds);if(!q.error)aiRows=q.data;}
 const incoming='<div class="shs-scroll-list">'+(requests.data.map(x=>'<div class="shs-row"><span>プレイヤー '+esc(x.requester_id.slice(0,8))+'</span><span class="shs-actions"><button data-accept="'+x.id+'">承認</button><button class="shs-muted" data-decline="'+x.id+'">拒否</button></span></div>').join('')||'<p>受信した申請はありません。</p>')+'</div>';
 const human='<div class="shs-scroll-list">'+([...friendIds].map(id=>{const p=profileMap.get(id);return '<div class="shs-row"><span>'+esc(p?.display_name||('プレイヤー '+id.slice(0,8)))+'<small>'+esc(id)+'</small></span><span>オンラインフレンド</span></div>';}).join('')||'<p>プレイヤーのフレンドはいません。</p>')+'</div>';
 const aiHtml='<div class="shs-scroll-list">'+(aiRows.map(x=>'<div class="shs-row"><span>'+esc(x.name)+'<small>'+esc(x.personality||'マイペース')+' ・ AIアカウント</small></span><button class="shs-muted" data-ai-remove="'+esc(x.id)+'">解除</button></div>').join('')||'<p>AIフレンドはいません。</p>')+'</div>';
 const candidates=(await client.from('soul_hunt_ai_accounts').select('id,name,personality,main_role').limit(500)).data||[];
 root.innerHTML='<div class="shs-grid"><section class="shs-card"><h3>プレイヤーをフレンド追加</h3><p>相手のプレイヤーID（クラウドID）を入力してください。</p><input class="shs-input" id="shs-friend-id" placeholder="プレイヤーID / UUID"><button class="shs-primary" id="shs-send-friend">申請を送る</button></section><section class="shs-card"><h3>AIアカウントをフレンド追加</h3><select class="shs-select" id="shs-ai-select"><option value="">AIアカウントを選択</option>'+candidates.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' / '+esc(x.personality||'マイペース')+'</option>').join('')+'</select><button id="shs-add-ai">AIフレンドに追加</button></section><section class="shs-card"><h3>フレンド申請</h3>'+incoming+'</section><section class="shs-card"><h3>プレイヤーフレンド</h3>'+human+'</section><section class="shs-card"><h3>AIフレンド</h3>'+aiHtml+'</section></div>';
 $('shs-send-friend').onclick=async()=>{try{await call('sh_send_friend_request',{target:$('shs-friend-id').value.trim()});notify('フレンド申請を送信しました');await friends(root);}catch(e){notify(e.message);}};
 $('shs-add-ai').onclick=async()=>{try{const id=$('shs-ai-select').value;if(!id)throw new Error('AIアカウントを選択してください');const {error}=await client.from('sh_ai_friendships').insert({user_id:me,ai_account_id:id});if(error)throw error;notify('AIをフレンドに追加しました');await friends(root);}catch(e){notify(e.message);}};
 root.querySelectorAll('[data-accept]').forEach(b=>b.onclick=async()=>{try{await call('sh_friend_respond',{request_id:b.dataset.accept,accept:true});await friends(root);}catch(e){notify(e.message);}});
 root.querySelectorAll('[data-decline]').forEach(b=>b.onclick=async()=>{try{await call('sh_friend_respond',{request_id:b.dataset.decline,accept:false});await friends(root);}catch(e){notify(e.message);}});
 root.querySelectorAll('[data-ai-remove]').forEach(b=>b.onclick=async()=>{const {error}=await client.from('sh_ai_friendships').delete().eq('user_id',me).eq('ai_account_id',b.dataset.aiRemove);if(error)notify(error.message);else await friends(root);});
}
async function party(root){
 const [mine,invites]=await Promise.all([
  client.from('sh_party_members').select('party_id,user_id,ready,joined_at').eq('user_id',me).maybeSingle(),
  client.from('sh_party_invites').select('id,party_id,inviter_id,created_at').eq('invitee_id',me).eq('status','pending')
 ]);
 if(mine.error)throw mine.error;if(invites.error)throw invites.error;
 if(!mine.data){
  root.innerHTML='<div class="shs-grid"><section class="shs-card"><h3>パーティを作成</h3><p>プレイヤーとAIフレンドを合わせて最大4枠で編成できます。</p><button class="shs-primary" id="shs-create-party">パーティを作成</button></section><section class="shs-card"><h3>パーティ招待</h3><div class="shs-scroll-list">'+(invites.data.map(x=>'<div class="shs-row"><span>パーティ招待 '+esc(x.party_id.slice(0,8))+'</span><span class="shs-actions"><button data-join="'+x.id+'">参加</button><button class="shs-muted" data-reject="'+x.id+'">辞退</button></span></div>').join('')||'<p>招待はありません。</p>')+'</div></section></div>';
  $('shs-create-party').onclick=async()=>{try{await call('sh_create_party');notify('パーティを作成しました');await party(root);}catch(e){notify(e.message);}};
  root.querySelectorAll('[data-join]').forEach(b=>b.onclick=async()=>{try{await call('sh_party_respond',{invite_id:b.dataset.join,accept:true});await party(root);}catch(e){notify(e.message);}});
  root.querySelectorAll('[data-reject]').forEach(b=>b.onclick=async()=>{try{await call('sh_party_respond',{invite_id:b.dataset.reject,accept:false});await party(root);}catch(e){notify(e.message);}});
  return;
 }
 const pid=mine.data.party_id;
 const [partyInfo,members,friendRows,aiMembers,aiFriendRows]=await Promise.all([
  client.from('sh_parties').select('id,leader_id,status').eq('id',pid).single(),
  client.from('sh_party_members').select('user_id,ready,joined_at').eq('party_id',pid).order('joined_at'),
  client.from('sh_friendships').select('requester_id,addressee_id').eq('status','accepted'),
  client.from('sh_party_ai_members').select('ai_account_id,joined_at').eq('party_id',pid).order('joined_at'),
  client.from('sh_ai_friendships').select('ai_account_id').eq('user_id',me)
 ]);
 for(const q of [partyInfo,members,friendRows,aiMembers,aiFriendRows])if(q.error)throw q.error;
 const ids=members.data.map(x=>x.user_id);
 const profiles=ids.length?(await client.from('sh_profiles').select('user_id,display_name').in('user_id',ids)): {data:[]};
 if(profiles.error)throw profiles.error;
 const names=new Map((profiles.data||[]).map(x=>[x.user_id,x.display_name]));
 const aiIds=aiMembers.data.map(x=>x.ai_account_id);
 const aiRows=aiIds.length?(await client.from('soul_hunt_ai_accounts').select('id,name,personality,main_role').in('id',aiIds)): {data:[]};
 if(aiRows.error)throw aiRows.error;
 const aiMap=new Map((aiRows.data||[]).map(x=>[x.id,x]));
 const isLeader=partyInfo.data.leader_id===me;
 const friendIds=[...new Set(friendRows.data.map(x=>x.requester_id===me?x.addressee_id:x.requester_id))].filter(id=>!ids.includes(id));
 const friendProfiles=friendIds.length?(await client.from('sh_profiles').select('user_id,display_name').in('user_id',friendIds)).data||[]:[];
 const aiFriendIds=aiFriendRows.data.map(x=>x.ai_account_id).filter(id=>!aiIds.includes(id));
 const aiFriendOptions=aiFriendIds.length?(await client.from('soul_hunt_ai_accounts').select('id,name,personality,main_role').in('id',aiFriendIds)).data||[]:[];
 const total=members.data.length+aiMembers.data.length;
 const humanSlots=members.data.map((m,i)=>'<div class="shs-slot '+(m.ready?'ready':'')+'"><strong>PLAYER '+(i+1)+'</strong><b>'+esc(names.get(m.user_id)||m.user_id.slice(0,8))+'</b><small>'+(m.ready?'準備完了':'準備中')+'</small></div>');
 const aiSlots=aiMembers.data.map((m,i)=>{const a=aiMap.get(m.ai_account_id)||{};return '<div class="shs-slot ready"><strong>AI MEMBER '+(i+1)+'</strong><b>'+esc(a.name||m.ai_account_id)+'</b><small>'+esc(a.personality||'マイペース')+' ・ 自動準備完了</small><button class="shs-muted" data-ai-remove="'+esc(m.ai_account_id)+'">AIを退出</button></div>';});
 const blankSlots=Array.from({length:Math.max(0,4-total)},(_,i)=>'<div class="shs-slot"><strong>PLAYER '+(total+i+1)+'</strong><b>空き</b></div>');
 root.innerHTML='<section class="shs-card"><h3>パーティ '+esc(pid.slice(0,8))+'</h3><p>最大4枠（プレイヤー＋AI） ・ '+(isLeader?'あなたがリーダーです':'リーダー：'+esc(names.get(partyInfo.data.leader_id)||partyInfo.data.leader_id.slice(0,8)))+'</p><div class="shs-slots">'+humanSlots.join('')+aiSlots.join('')+blankSlots.join('')+'</div><div class="shs-actions"><button id="shs-ready">'+(mine.data.ready?'準備解除':'準備完了')+'</button><button class="shs-muted" id="shs-leave">パーティを退出</button></div></section>'+(isLeader?'<div class="shs-grid"><section class="shs-card"><h3>プレイヤーフレンドを招待</h3><select class="shs-select" id="shs-invite-target"><option value="">フレンドを選択</option>'+friendProfiles.map(x=>'<option value="'+x.user_id+'">'+esc(x.display_name)+'</option>').join('')+'</select><button id="shs-invite">招待を送る</button></section><section class="shs-card"><h3>AIフレンドをパーティに追加</h3><select class="shs-select" id="shs-ai-invite-target"><option value="">AIフレンドを選択</option>'+aiFriendOptions.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' / '+esc(x.personality||'マイペース')+'</option>').join('')+'</select><button id="shs-ai-invite">AIを追加</button></section></div>':'');
 $('shs-ready').onclick=async()=>{try{await call('sh_party_ready',{is_ready:!mine.data.ready});await party(root);}catch(e){notify(e.message);}};
 $('shs-leave').onclick=async()=>{try{await call('sh_party_leave');await party(root);}catch(e){notify(e.message);}};
 if(isLeader&&$('shs-invite'))$('shs-invite').onclick=async()=>{try{const target=$('shs-invite-target').value;if(!target)throw new Error('フレンドを選択してください');await call('sh_party_invite',{target});notify('招待を送信しました');}catch(e){notify(e.message);}};
 if(isLeader&&$('shs-ai-invite'))$('shs-ai-invite').onclick=async()=>{try{const id=$('shs-ai-invite-target').value;if(!id)throw new Error('AIフレンドを選択してください');await call('sh_party_ai_add',{p_ai:id});notify('AIフレンドをパーティに追加しました');await party(root);}catch(e){notify(e.message);}};
 root.querySelectorAll('[data-ai-remove]').forEach(b=>b.onclick=async()=>{try{await call('sh_party_ai_remove',{p_ai:b.dataset.aiRemove});await party(root);}catch(e){notify(e.message);}});
}
async function match(root){
 let memberQ=await client.from('sh_match_members').select('room_id,user_id,team,slot,character_id,outfit_id,persona,ready').eq('user_id',me).maybeSingle();
 if(memberQ.error)throw memberQ.error;
 if(!memberQ.data){
  const queueQ=await client.rpc('sh_match_queue_status');
  if(queueQ.error)throw queueQ.error;
  const q=queueQ.data;
  if(q&&q.matched&&q.room_id){
   memberQ=await client.from('sh_match_members').select('room_id,user_id,team,slot,character_id,outfit_id,persona,ready').eq('user_id',me).maybeSingle();
   if(memberQ.error)throw memberQ.error;
  }
  if(!memberQ.data&&q&&q.queued){
   root.innerHTML='<section class="shs-card"><h3>マッチング中</h3><p>選択陣営：'+(q.team==='hunter'?'ハンター':'サバイバー')+'</p><p>パーティのAI参加者：'+(Number(q.ai_count)||0)+'人</p><p>対戦相手を探しています。マッチング成立後にキャラピックへ進みます。</p><div class="shs-actions"><button class="shs-muted" id="shs-cancel-queue">マッチングをキャンセル</button></div></section>';
   $('shs-cancel-queue').onclick=async()=>{try{await call('sh_match_queue_leave');await match(root);}catch(e){notify(e.message);}};
   if(refreshTimer)clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(panel.style.display==='block'&&activeTab==='match')match(root).catch(e=>notify(e.message));},1800);
   return;
  }
  if(!memberQ.data&&q&&q.matched){
   root.innerHTML='<section class="shs-card"><h3>マッチング成立</h3><p>参加情報を読み込んでいます…</p></section>';
   if(refreshTimer)clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(panel.style.display==='block'&&activeTab==='match')match(root).catch(e=>notify(e.message));},1000);
   return;
  }
  if(!memberQ.data){
   root.innerHTML='<section class="shs-card"><h3>陣営を選択</h3><p>最初に陣営だけを選びます。キャラクターはマッチング成立後に選択します。</p><div class="shs-actions"><button class="shs-primary" id="shs-queue-survivor">サバイバーで参加</button><button id="shs-queue-hunter">ハンターで参加</button></div><p>サバイバー4人対ハンター1人。パーティはサバイバー側で参加します。キャラクター重複可。</p></section>';
   const enter=async team=>{try{await call('sh_match_queue_enter',{p_team:team});await match(root);}catch(e){notify(e.message||'マッチングに参加できませんでした');}};
   $('shs-queue-survivor').onclick=()=>enter('survivor');$('shs-queue-hunter').onclick=()=>enter('hunter');return;
  }
 }
 const roomId=memberQ.data.room_id;
 const [roomQ,membersQ,aiQ]=await Promise.all([
  client.from('sh_match_rooms').select('id,host_id,status,revision,snapshot,created_at,updated_at').eq('id',roomId).single(),
  client.from('sh_match_members').select('user_id,team,slot,character_id,outfit_id,persona,ready,last_seen_at').eq('room_id',roomId).order('team').order('slot'),
  client.from('sh_match_ai_members').select('ai_account_id,team,slot,character_id,persona,profile,ready,last_seen_at').eq('room_id',roomId).order('team').order('slot')
 ]);
 for(const q of [roomQ,membersQ,aiQ])if(q.error)throw q.error;
 const mine=membersQ.data.find(x=>x.user_id===me);if(!mine)throw new Error('試合参加情報が見つかりません');
 const humanIds=membersQ.data.map(x=>x.user_id);
 const profileQ=humanIds.length?await client.from('sh_profiles').select('user_id,display_name').in('user_id',humanIds):{data:[],error:null};
 if(profileQ.error)throw profileQ.error;
 const profileMap=new Map((profileQ.data||[]).map(x=>[x.user_id,x.display_name]));
 const participants=[
  ...membersQ.data.map(x=>({...x,kind:'human',name:profileMap.get(x.user_id)||('プレイヤー '+x.user_id.slice(0,8))})),
  ...aiQ.data.map(x=>({...x,kind:'ai',name:x.profile?.name||x.persona?.name||'AIアカウント',personality:x.profile?.personality||x.persona?.name||'マイペース'}))
 ].sort((a,b)=>(a.team===b.team?a.slot-b.slot:a.team==='survivor'?-1:1));
 const survivorNames=new Map(survivors),hunterNames=new Map(hunters);
 const label=x=>(x.team==='hunter'?hunterNames:survivorNames).get(x.character_id)||x.character_id||'未選択';
 const personaText=x=>{
  if(x.kind==='ai'){
   const p=x.persona||{},traits=p.traits||{};
   const tags=[p.name||x.personality||'マイペース',p.style==='egoist'?'エゴイスト人格':p.style==='rescuer'?'救助重視':p.style==='decoder'?'解読重視':p.style==='chaser'?'チェイス重視':p.style==='strategist'?'慎重型':'適応型'];
   if(p.focus==='rescue')tags.push('救助担当');else if(p.focus==='decode')tags.push('解読担当');else if(p.focus==='self')tags.push('自己優先');
   return tags.join(' ・ ');
  }
  const p=x.persona||{};
  if(Array.isArray(p))return p.map(v=>typeof v==='string'?v:(v.name||v.label||v.id||'')).filter(Boolean).join(' ・ ');
  if(typeof p==='object')return Object.entries(p).filter(([k,v])=>v!==null&&v!==false&&v!=='').map(([k,v])=>typeof v==='string'?v:(v.name||v.label||k)).join(' ・ ')||'人格未設定';
  return '人格未設定';
 };
 const cards=team=>participants.filter(x=>x.team===team).sort((a,b)=>a.slot-b.slot).map(x=>'<div class="shs-slot '+(x.ready?'ready':'')+'"><small class="shs-persona">'+esc(personaText(x))+'</small><div class="shs-portrait">'+esc(label(x))+'</div><strong>'+(team==='hunter'?'ハンター':'サバイバー '+x.slot)+(x.kind==='ai'?' / AI':'')+'</strong><small>'+(x.ready?'選択確定':'選択中')+'</small><small>'+esc(x.name)+'</small></div>').join('');
 const isPicking=roomQ.data.status==='picking';
 const snapshot=roomQ.data.snapshot||{};
 const deadline=mine.team==='hunter'?snapshot.hunter_pick_deadline:snapshot.survivor_pick_deadline;
 const remaining=deadline?Math.max(0,Math.ceil((new Date(deadline).getTime()-Date.now())/1000)):null;
 const myList=mine.team==='hunter'?hunters:survivors;
 root.innerHTML='<section class="shs-card"><h3>'+(isPicking?'キャラピック':'試合準備')+'</h3><p>サバイバー4人 対 ハンター1人 ・ 同キャラ選択可</p><p>あなたの陣営：'+(mine.team==='hunter'?'ハンター':'サバイバー')+' ・ 残り時間：'+(remaining===null?'--':remaining+'秒')+'</p><div class="shs-slots shs-team-slots">'+cards('survivor')+cards('hunter')+'</div>'+(isPicking?'<label>使用キャラクター</label><select class="shs-select" id="shs-pick">'+myList.map(x=>'<option value="'+x[0]+'" '+(x[0]===mine.character_id?'selected':'')+'>'+x[1]+'</option>').join('')+'</select><label>人格構成（このキャラクターの上に表示）</label><textarea class="shs-input" id="shs-persona" rows="2" placeholder="人格名や構成を入力">'+esc(JSON.stringify(mine.persona||{}))+'</textarea><div class="shs-actions"><button class="shs-primary" id="shs-pick-ready">'+(mine.ready?'確定済み':'キャラ・人格を確定')+'</button><button class="shs-muted" id="shs-pick-edit">選択を変更</button><button class="shs-muted" id="shs-leave-room">退出</button></div>':'<p>全員の選択が確定しました。試合を同期しています。</p>')+'<p>キャラバン・スポーン選択はありません。</p></section>';
 if(isPicking){
  if(remaining===0)call('sh_match_pick_timeout',{p_room:roomId}).then(()=>match(root)).catch(e=>notify(e.message));
  const save=async readyState=>{let persona={};try{persona=JSON.parse($('shs-persona').value||'{}');}catch{persona={build:$('shs-persona').value};}await call('sh_match_pick',{p_room:roomId,p_character:$('shs-pick').value,p_outfit:null,p_persona:persona,p_ready:readyState});await match(root);};
  $('shs-pick-ready').onclick=()=>save(true).catch(e=>notify(e.message));$('shs-pick-edit').onclick=()=>save(false).catch(e=>notify(e.message));
  $('shs-leave-room').onclick=async()=>{try{await call('sh_match_room_leave',{p_room:roomId});await match(root);}catch(e){notify(e.message);}};
  if(refreshTimer)clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(panel.style.display==='block'&&activeTab==='match')match(root).catch(e=>notify(e.message));},1500);
  return;
 }
 if(['loading','playing'].includes(roomQ.data.status)){
  if(refreshTimer){clearInterval(refreshTimer);refreshTimer=null;}
  try{
   if(!window.SoulHuntMultiplayer)throw new Error('マルチ対戦エンジンが読み込まれていません');
   close();
   await window.SoulHuntMultiplayer.startFromLobby({roomId,room:roomQ.data,participants,localMember:mine});
  }catch(e){notify('試合の開始に失敗しました：'+(e.message||e));}
  return;
 }
 if(channel)client.removeChannel(channel);
 channel=client.channel('sh-match-'+roomId).on('postgres_changes',{event:'*',schema:'public',table:'sh_match_members',filter:'room_id=eq.'+roomId},()=>match(root)).on('postgres_changes',{event:'*',schema:'public',table:'sh_match_ai_members',filter:'room_id=eq.'+roomId},()=>match(root)).on('postgres_changes',{event:'UPDATE',schema:'public',table:'sh_match_rooms',filter:'id=eq.'+roomId},()=>match(root)).subscribe();
 if(refreshTimer)clearInterval(refreshTimer);
 refreshTimer=setInterval(()=>{if(panel.style.display==='block'&&activeTab==='match')match(root).catch(e=>notify(e.message));},1600);
}
panel.querySelector('#shs-close').onclick=close;panel.querySelectorAll('nav button').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
document.addEventListener('click',e=>{const b=e.target.closest('#sh-menu-match');if(b){e.preventDefault();open('match');} });
const home=$('sh-home-menu');if(home){const grid=home.querySelector('.sh-menu-grid');if(grid){const matchLabel=$('sh-menu-match');if(matchLabel){const status=matchLabel.querySelector('em');if(status)status.textContent='テスト実装';}const add=(id,title,sub)=>{const b=document.createElement('button');b.type='button';b.className='sh-menu-card';b.id=id;b.innerHTML='<strong>'+title+'</strong><span>'+sub+'</span><em>利用可能</em>';grid.appendChild(b);};add('sh-menu-friends','👥 フレンド','プレイヤー・AIとフレンドになる');add('sh-menu-party','🛡️ パーティ','フレンドと最大4人で編成');$('sh-menu-friends').onclick=()=>open('friends');$('sh-menu-party').onclick=()=>open('party');}}
window.SoulHuntSocial={open,close,refresh:render};
window.addEventListener('sh-player-account-ready',()=>{if(panel.style.display==='block')render().catch(e=>notify(e.message));});
})();