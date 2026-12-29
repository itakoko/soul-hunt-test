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
.shs-row small{display:block;color:#9db1c9}.shs-input,.shs-select{width:100%;box-sizing:border-box;background:#0b1421;color:white;border:1px solid #ffffff35;border-radius:8px;padding:10px;margin:5px 0 9px}
.shs-actions{display:flex;gap:7px;flex-wrap:wrap}.shs-primary{background:#98713f!important}.shs-muted{background:#253548!important}
.shs-slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:14px 0}
.shs-slot{border:1px solid #ffffff2b;background:linear-gradient(145deg,#263b53,#111c2b);border-radius:12px;padding:13px;min-height:100px}
.shs-slot strong{display:block;font-size:13px;color:#c7d8eb}.shs-slot b{display:block;margin:10px 0 4px}.shs-slot.ready{border-color:#69c99b}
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
 const incoming=requests.data.map(x=>'<div class="shs-row"><span>プレイヤー '+esc(x.requester_id.slice(0,8))+'</span><span class="shs-actions"><button data-accept="'+x.id+'">承認</button><button class="shs-muted" data-decline="'+x.id+'">拒否</button></span></div>').join('')||'<p>受信した申請はありません。</p>';
 const human=[...friendIds].map(id=>{const p=profileMap.get(id);return '<div class="shs-row"><span>'+esc(p?.display_name||('プレイヤー '+id.slice(0,8)))+'<small>'+esc(id)+'</small></span><span>オンラインフレンド</span></div>';}).join('')||'<p>プレイヤーのフレンドはいません。</p>';
 const aiHtml=aiRows.map(x=>'<div class="shs-row"><span>'+esc(x.name)+'<small>'+esc(x.personality||'マイペース')+' ・ AIアカウント</small></span><button class="shs-muted" data-ai-remove="'+esc(x.id)+'">解除</button></div>').join('')||'<p>AIフレンドはいません。</p>';
 const candidates=(await client.from('soul_hunt_ai_accounts').select('id,name,personality,main_role').limit(500)).data||[];
 root.innerHTML='<div class="shs-grid"><section class="shs-card"><h3>プレイヤーをフレンド追加</h3><p>相手のプレイヤーID（クラウドID）を入力してください。</p><input class="shs-input" id="shs-friend-id" placeholder="プレイヤーID / UUID"><button class="shs-primary" id="shs-send-friend">申請を送る</button></section><section class="shs-card"><h3>AIアカウントをフレンド追加</h3><select class="shs-select" id="shs-ai-select"><option value="">AIアカウントを選択</option>'+candidates.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' / '+esc(x.personality||'マイペース')+'</option>').join('')+'</select><button id="shs-add-ai">AIフレンドに追加</button></section><section class="shs-card"><h3>フレンド申請</h3>'+incoming+'</section><section class="shs-card"><h3>プレイヤーフレンド</h3>'+human+'</section><section class="shs-card"><h3>AIフレンド</h3>'+aiHtml+'</section></div>';
 $('shs-send-friend').onclick=async()=>{try{await call('sh_send_friend_request',{target:$('shs-friend-id').value.trim()});notify('フレンド申請を送信しました');await friends(root);}catch(e){notify(e.message);}};
 $('shs-add-ai').onclick=async()=>{try{const id=$('shs-ai-select').value;if(!id)throw new Error('AIアカウントを選択してください');const {error}=await client.from('sh_ai_friendships').insert({user_id:me,ai_account_id:id});if(error)throw error;notify('AIをフレンドに追加しました');await friends(root);}catch(e){notify(e.message);}};
 root.querySelectorAll('[data-accept]').forEach(b=>b.onclick=async()=>{try{await call('sh_friend_respond',{request_id:b.dataset.accept,accept:true});await friends(root);}catch(e){notify(e.message);}});
 root.querySelectorAll('[data-decline]').forEach(b=>b.onclick=async()=>{try{await call('sh_friend_respond',{request_id:b.dataset.decline,accept:false});await friends(root);}catch(e){notify(e.message);}});
 root.querySelectorAll('[data-ai-remove]').forEach(b=>b.onclick=async()=>{const {error}=await client.from('sh_ai_friendships').delete().eq('user_id',me).eq('ai_account_id',b.dataset.aiRemove);if(error)notify(error.message);else await friends(root);});
}
async function party(root){
 const [mine,invites]=await Promise.all([client.from('sh_party_members').select('party_id,user_id,ready,joined_at').eq('user_id',me).maybeSingle(),client.from('sh_party_invites').select('id,party_id,inviter_id,created_at').eq('invitee_id',me).eq('status','pending')]);
 if(mine.error)throw mine.error;if(invites.error)throw invites.error;
 if(!mine.data){root.innerHTML='<div class="shs-card"><h3>パーティを作成</h3><p>最大4人でパーティを組めます。リーダーはフレンドを招待できます。</p><button class="shs-primary" id="shs-create-party">パーティを作成</button></div><div class="shs-card"><h3>パーティ招待</h3>'+(invites.data.map(x=>'<div class="shs-row"><span>パーティ招待 '+esc(x.party_id.slice(0,8))+'</span><span class="shs-actions"><button data-join="'+x.id+'">参加</button><button class="shs-muted" data-reject="'+x.id+'">辞退</button></span></div>').join('')||'<p>招待はありません。</p>')+'</div>';
 $('shs-create-party').onclick=async()=>{try{await call('sh_create_party');notify('パーティを作成しました');await party(root);}catch(e){notify(e.message);}};
 root.querySelectorAll('[data-join]').forEach(b=>b.onclick=async()=>{try{await call('sh_party_respond',{invite_id:b.dataset.join,accept:true});await party(root);}catch(e){notify(e.message);}});
 root.querySelectorAll('[data-reject]').forEach(b=>b.onclick=async()=>{try{await call('sh_party_respond',{invite_id:b.dataset.reject,accept:false});await party(root);}catch(e){notify(e.message);}});return;
 }
 const [partyInfo,members,friendRows]=await Promise.all([client.from('sh_parties').select('id,leader_id,status').eq('id',mine.data.party_id).single(),client.from('sh_party_members').select('user_id,ready,joined_at').eq('party_id',mine.data.party_id).order('joined_at'),client.from('sh_friendships').select('requester_id,addressee_id').eq('status','accepted')]);
 if(partyInfo.error)throw partyInfo.error;if(members.error)throw members.error;
 const ids=members.data.map(x=>x.user_id);const profiles=await client.from('sh_profiles').select('user_id,display_name').in('user_id',ids);
 const names=new Map((profiles.data||[]).map(x=>[x.user_id,x.display_name]));
 const isLeader=partyInfo.data.leader_id===me;
 const friendIds=[...new Set(friendRows.data.map(x=>x.requester_id===me?x.addressee_id:x.requester_id))].filter(id=>!ids.includes(id));
 const friendProfiles=friendIds.length?(await client.from('sh_profiles').select('user_id,display_name').in('user_id',friendIds)).data||[]:[];
 root.innerHTML='<section class="shs-card"><h3>パーティ '+esc(mine.data.party_id.slice(0,8))+'</h3><p>最大4人 ・ '+(isLeader?'あなたがリーダーです':'リーダー：'+esc(names.get(partyInfo.data.leader_id)||partyInfo.data.leader_id.slice(0,8)))+'</p><div class="shs-slots">'+members.data.map((m,i)=>'<div class="shs-slot '+(m.ready?'ready':'')+'"><strong>PLAYER '+(i+1)+'</strong><b>'+esc(names.get(m.user_id)||m.user_id.slice(0,8))+'</b><small>'+(m.ready?'準備完了':'準備中')+'</small></div>').join('')+Array.from({length:4-members.data.length},(_,i)=>'<div class="shs-slot"><strong>PLAYER '+(members.data.length+i+1)+'</strong><b>空き</b></div>').join('')+'</div><div class="shs-actions"><button id="shs-ready">'+(mine.data.ready?'準備解除':'準備完了')+'</button><button class="shs-muted" id="shs-leave">パーティを退出</button></div></section>'+(isLeader?'<section class="shs-card"><h3>フレンドを招待</h3><select class="shs-select" id="shs-invite-target"><option value="">フレンドを選択</option>'+friendProfiles.map(x=>'<option value="'+x.user_id+'">'+esc(x.display_name)+'</option>').join('')+'</select><button id="shs-invite">招待を送る</button></section>':'');
 $('shs-ready').onclick=async()=>{try{await call('sh_party_ready',{is_ready:!mine.data.ready});await party(root);}catch(e){notify(e.message);}};
 $('shs-leave').onclick=async()=>{try{await call('sh_party_leave');await party(root);}catch(e){notify(e.message);}};
 if(isLeader&&$('shs-invite'))$('shs-invite').onclick=async()=>{try{await call('sh_party_invite',{target:$('shs-invite-target').value});notify('招待を送信しました');}catch(e){notify(e.message);}};
}
async function match(root){
 const mine=await client.from('sh_match_members').select('room_id,team,slot,character_id,ready').eq('user_id',me).maybeSingle();
 if(mine.error)throw mine.error;
 if(!mine.data){root.innerHTML='<div class="shs-grid"><section class="shs-card"><h3>マルチモード</h3><p>サバイバー4人対ハンター1人。キャラ重複を許可します。キャラバン・スポーン選択はありません。</p><label>参加陣営</label><select class="shs-select" id="shs-team"><option value="survivor">サバイバー</option><option value="hunter">ハンター</option></select><label>使用キャラクター</label><select class="shs-select" id="shs-character"></select><button class="shs-primary" id="shs-create-room">新しい待機室を作成</button></section><section class="shs-card"><h3>待機室に参加</h3><p>ルームIDを共有して参加します。</p><input class="shs-input" id="shs-room-id" placeholder="ルームID"><button id="shs-join-room">参加する</button></section></div>';
 const fill=()=>{const team=$('shs-team').value;const list=team==='hunter'?hunters:survivors;$('shs-character').innerHTML=list.map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join('');};$('shs-team').onchange=fill;fill();
 $('shs-create-room').onclick=async()=>{try{const team=$('shs-team').value,char=$('shs-character').value;const id=await call('sh_create_match_room',{team_name:team,char_id:char,persona_data:{}});room=id;notify('待機室を作成しました。ルームIDを共有してください');await match(root);}catch(e){notify(e.message);}};
 $('shs-join-room').onclick=async()=>{try{const id=$('shs-room-id').value.trim(),team=$('shs-team')?.value||'survivor';if(!id)throw new Error('ルームIDを入力してください');await call('sh_match_join',{p_room:id,p_team:team,p_character:'itako',p_persona:{}});room=id;await match(root);}catch(e){notify(e.message);}};return;
 }
 room=mine.data.room_id;
 const [r,m]=await Promise.all([client.from('sh_match_rooms').select('id,host_id,status,revision,snapshot').eq('id',room).single(),client.from('sh_match_members').select('user_id,team,slot,character_id,outfit_id,ready').eq('room_id',room).order('team').order('slot')]);
 if(r.error)throw r.error;if(m.error)throw m.error;
 const list=mine.data.team==='hunter'?hunters:survivors;
 root.innerHTML='<section class="shs-card"><h3>キャラピック待機室</h3><p>ルームID：<code>'+esc(room)+'</code> ・ 同期リビジョン '+r.data.revision+'</p><div class="shs-slots">'+['hunter','survivor','survivor','survivor','survivor'].map((team,i)=>{const slot=m.data.find(x=>x.team===team&&(team==='hunter'?x.slot===1:x.slot===(i)));const n=team==='hunter'?'ハンター':'サバイバー '+i;return '<div class="shs-slot '+(slot?.ready?'ready':'')+'"><strong>'+n+'</strong><b>'+(slot?esc(slot.character_id||'未選択'):'参加待ち')+'</b><small>'+(slot?(slot.ready?'準備完了':'選択中'):'空き')+'</small></div>';}).join('')+'</div><label>キャラクター</label><select class="shs-select" id="shs-pick">'+list.map(x=>'<option value="'+x[0]+'" '+(x[0]===mine.data.character_id?'selected':'')+'>'+x[1]+'</option>').join('')+'</select><div class="shs-actions"><button class="shs-primary" id="shs-pick-ready">選択を確定して準備完了</button><button class="shs-muted" id="shs-pick-edit">選択を変更</button><button class="shs-muted" id="shs-leave-room">退出</button></div><p>キャラクター重複は許可。キャラバン・スポーン選択はありません。</p></section>';
 const save=async readyState=>{await call('sh_match_pick',{p_room:room,p_character:$('shs-pick').value,p_outfit:null,p_persona:{},p_ready:readyState});await match(root);};
 $('shs-pick-ready').onclick=()=>save(true).catch(e=>notify(e.message));$('shs-pick-edit').onclick=()=>save(false).catch(e=>notify(e.message));
 $('shs-leave-room').onclick=async()=>{try{const {error}=await client.from('sh_match_members').delete().eq('room_id',room).eq('user_id',me);if(error)throw error;await match(root);}catch(e){notify(e.message);}};
 if(channel)client.removeChannel(channel);
 channel=client.channel('sh-match-'+room).on('postgres_changes',{event:'*',schema:'public',table:'sh_match_members',filter:'room_id=eq.'+room},()=>match(root)).on('postgres_changes',{event:'UPDATE',schema:'public',table:'sh_match_rooms',filter:'id=eq.'+room},()=>match(root)).subscribe();
}
panel.querySelector('#shs-close').onclick=close;panel.querySelectorAll('nav button').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
document.addEventListener('click',e=>{const b=e.target.closest('#sh-menu-match');if(b){e.preventDefault();open('match');} });
const home=$('sh-home-menu');if(home){const grid=home.querySelector('.sh-menu-grid');if(grid){const matchLabel=$('sh-menu-match');if(matchLabel){const status=matchLabel.querySelector('em');if(status)status.textContent='テスト実装';}const add=(id,title,sub)=>{const b=document.createElement('button');b.type='button';b.className='sh-menu-card';b.id=id;b.innerHTML='<strong>'+title+'</strong><span>'+sub+'</span><em>利用可能</em>';grid.appendChild(b);};add('sh-menu-friends','👥 フレンド','プレイヤー・AIとフレンドになる');add('sh-menu-party','🛡️ パーティ','フレンドと最大4人で編成');$('sh-menu-friends').onclick=()=>open('friends');$('sh-menu-party').onclick=()=>open('party');}}
window.SoulHuntSocial={open,close,refresh:render};
window.addEventListener('sh-player-account-ready',()=>{if(panel.style.display==='block')render().catch(e=>notify(e.message));});
})();