import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const js=fs.readFileSync(new URL('../social-multiplayer.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const runtime=fs.readFileSync(new URL('../multiplayer-runtime.js',import.meta.url),'utf8');
const survivorModule=fs.readFileSync(new URL('../survivor-characters-v1.js',import.meta.url),'utf8');
const knightModule=fs.readFileSync(new URL('../knight.js',import.meta.url),'utf8');
const prisonerModule=fs.readFileSync(new URL('../prisoner-survivor.js',import.meta.url),'utf8');
const aiMigration=fs.readFileSync(new URL('../supabase/migrations/20261230000400_ai_party_and_live_game_sync.sql',import.meta.url),'utf8');
const secureMigration=fs.readFileSync(new URL('../supabase/migrations/20261230000500_secure_multiplayer_broadcast_and_host_failover.sql',import.meta.url),'utf8');
const aiPickMigration=fs.readFileSync(new URL('../supabase/migrations/20261230000600_ai_pick_personality_and_unlocks.sql',import.meta.url),'utf8');
const requeueMigration=fs.readFileSync(new URL('../supabase/migrations/20261230000700_allow_requeue_after_finished_matches.sql',import.meta.url),'utf8');
const activeMemberMigration=fs.readFileSync(new URL('../supabase/migrations/20261230000800_active_match_membership_lookup.sql',import.meta.url),'utf8');
const inputSecurityMigration=fs.readFileSync(new URL('../supabase/migrations/20261230000900_harden_private_input_channel_policies.sql',import.meta.url),'utf8');
const helperSecurityMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001000_restrict_internal_ai_match_helpers.sql',import.meta.url),'utf8');
const legacyMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001100_retire_legacy_multiplayer_entrypoints.sql',import.meta.url),'utf8');
const rpcOnlyMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001200_route_party_and_match_writes_through_rpc.sql',import.meta.url),'utf8');
const partyLockMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001300_serialize_party_slot_allocation.sql',import.meta.url),'utf8');
const balanceMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001400_balance_ai_survivor_team_picks.sql',import.meta.url),'utf8');
const aiFillMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001600_auto_fill_multiplayer_with_personality_ai.sql',import.meta.url),'utf8');
const seededPersonalityMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001700_support_seeded_ai_personalities.sql',import.meta.url),'utf8');
const aiSlotMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001800_fix_ai_match_slot_overload.sql',import.meta.url),'utf8');
const partyReuseMigration=fs.readFileSync(new URL('../supabase/migrations/20261230001900_prevent_party_reuse_of_active_participants.sql',import.meta.url),'utf8');
const reserveAiMigration=fs.readFileSync(new URL('../supabase/migrations/20261230002000_reserve_ai_accounts_during_queue_and_matches.sql',import.meta.url),'utf8');
const idoraIntegration=fs.readFileSync(new URL('../idora-integration.js',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../supabase/migrations/20261230000100_faction_first_multiplayer_matchmaking.sql',import.meta.url),'utf8');
const timerMigration=fs.readFileSync(new URL('../supabase/migrations/20261230000300_pick_timer_40_55_and_timeout.sql',import.meta.url),'utf8');

test('social client is loaded on the test game and home buttons are wired',()=>{
 assert.match(html,/social-multiplayer\.js\?v=/);
 for(const id of ['sh-menu-friends','sh-menu-party','sh-menu-match'])assert.ok(js.includes(id),id);
});
test('friend and AI friend flows use authenticated database operations',()=>{
 for(const s of ['sh_send_friend_request','sh_friend_respond','sh_ai_friendships','sh_profiles'])assert.ok(js.includes(s),s);
});
test('party supports four members, invitations, readiness and leader handoff',()=>{
 for(const s of ['sh_create_party','sh_party_invite','sh_party_respond','sh_party_ready','sh_party_leave'])assert.ok(js.includes(s),s);
 assert.match(js,/最大4枠/);
});
test('multiplayer flow is faction selection, matchmaking, then character pick',()=>{
 const match=js.slice(js.indexOf('async function match(root){'),js.indexOf("\npanel.querySelector('#shs-close')"));
 assert.match(match,/q&&q\.queued/);
 assert.match(match,/陣営を選択/);
 assert.match(match,/キャラピック/);
 assert.match(match,/sh_match_queue_enter/);assert.match(match,/sh_match_queue_leave/);
 assert.doesNotMatch(match,/ルームIDを共有|新しい待機室を作成|sh_match_join/);
});
test('both factions see all survivor and hunter picks with persona above each character',()=>{
 assert.match(js,/cards\('survivor'\)\+cards\('hunter'\)/);
 assert.match(js,/shs-persona/);assert.match(js,/personaText/);
 assert.match(js,/sh_match_pick/);
});
test('hunter pick deadline is exactly 15 seconds longer and duplicates are allowed',()=>{
 assert.match(timerMigration,/'survivor_pick_seconds',40/);
 assert.match(timerMigration,/'hunter_pick_seconds',55/);
 assert.match(timerMigration,/interval '40 seconds'/);
 assert.match(timerMigration,/interval '55 seconds'/);
 assert.match(timerMigration,/sh_match_pick_timeout/);
 assert.match(js,/キャラクター重複可/);
});
test('queue preserves party groups and creates exactly four survivors plus one hunter',()=>{
 assert.match(migration,/member_count between 1 and 4/);
 assert.match(migration,/team='hunter' and member_count=1/);
 assert.match(migration,/survivor_count=4/);
 assert.match(migration,/values\(room_id,member_id,'hunter',1/);
 assert.match(migration,/foreach member_id in array survivor_ids/);
});
test('friend lists remain scrollable as the list grows',()=>{
 assert.match(js,/\.shs-scroll-list\{max-height:min\(48vh,430px\);overflow-y:auto/);
 assert.match(js,/class="shs-scroll-list"/);
});
test('no caravan or spawn selection is part of multiplayer',()=>{
 assert.match(js,/キャラバン・スポーン選択はありません/);
 assert.match(migration,/'caravan',false/);assert.match(migration,/'spawn_selection',false/);
});
test('match lobby subscribes to server updates and polls queue state',()=>{
 assert.match(js,/postgres_changes/);assert.match(js,/setInterval\(\(\)=>\{if\(panel\.style\.display==='block'&&activeTab==='match'\)/);
});

test('AI friends can join parties and occupy real match slots',()=>{
 for(const token of ['sh_party_ai_add','sh_party_ai_remove','sh_party_ai_members','sh_match_ai_members','sh_create_ai_match_member'])assert.ok(aiMigration.includes(token),token);
 assert.match(js,/sh_party_ai_add/);
 assert.match(js,/sh_party_ai_members/);
 assert.match(js,/sh_match_ai_members/);
});
test('AI character picks respect owned characters and personality-based team roles',()=>{
 assert.match(aiPickMigration,/inventory->'characters'->p_team/);
 assert.match(aiPickMigration,/積極的/);
 assert.match(aiPickMigration,/協力的/);
 assert.match(aiPickMigration,/慎重/);
 assert.match(aiPickMigration,/マイペース/);
 assert.match(aiPickMigration,/egoist/);
 assert.match(aiPickMigration,/p_used/);
});
test('multiplayer launches from the pick lobby into a synchronized live match',()=>{
 assert.match(html,/multiplayer-runtime\.js\?v=/);
 for(const token of ['startFromLobby','sh_match_start_game','sh_match_game_ping','sh_match_store_game_state','sh_match_finish_game','player_input','game_state'])assert.ok(runtime.includes(token),token);
 assert.match(js,/startFromLobby/);
 assert.match(js,/全員の選択が確定しました/);
});
test('live match broadcasts are private, authenticated, and support host failover',()=>{
 assert.match(secureMigration,/sh_multiplayer_input_insert/);
 assert.match(secureMigration,/sh_multiplayer_room_broadcast_insert/);
 assert.match(secureMigration,/authority_last_seen_at < now\(\)-interval '12 seconds'/);
 assert.match(runtime,/sh-input-/);
 assert.match(runtime,/runtime\.authorityId=data\.authority_user_id/);
});
test('survivor actors keep server slot identity across client-specific local slot order',()=>{
 assert.match(html,/function survivorId\(v\)\{return v\?\(v\._shMatchSlot\?/);
 assert.match(runtime,/Number\(a\?\._shMatchSlot\)===Number\(entry\.slot\)/);
 assert.doesNotMatch(runtime,/slots\[0\]\.id='s1'/);
});

test('finished matches do not block re-queue and party readiness resets',()=>{
 assert.match(requeueMigration,/r\.status in\('picking','loading','playing'\)/);
 assert.match(requeueMigration,/update public\.sh_party_members set ready=false/);
 assert.match(activeMemberMigration,/sh_match_current_member/);
 assert.match(js,/sh_match_current_member/);
});

test('remote survivor abilities execute against the assigned actor and not only local S',()=>{
 assert.match(survivorModule,/__shUseSkillForActor=function\(actor,characterId\)/);
 assert.match(knightModule,/useActorSkill\(v,action='up'\)/);
 assert.match(runtime,/__shUseSkillForActor\?\.\(actor,character\)/);
 assert.ok(runtime.includes("/^knight:(up|left|right|down|handle|dance|whetstone|residual|spirit)$/"));
});
test('Prisoner transmission choices and soul decoding synchronize in multiplayer',()=>{
 assert.match(prisonerModule,/root\.__shPrisoner=\{state:fieldState/);
 assert.match(runtime,/type==='prisonerConfig'/);
 assert.match(runtime,/snapshot\.prisoner/);
 assert.match(runtime,/updateSoulDecode\?\.\(dt,actor\)/);
 assert.match(runtime,/prisonerSoulDecode/);
});

test('private input channels bind user and host identity without unsafe casts',()=>{
 assert.match(inputSecurityMigration,/topic='sh-input-'\|\|m\.room_id::text\|\|'-'\|\|m\.user_id::text/);
 assert.match(inputSecurityMigration,/s\.authority_user_id=auth\.uid\(\)/);
 assert.doesNotMatch(inputSecurityMigration,/substring\(topic from 47\)::uuid/);
});

test('legacy match entry points and direct table mutation paths are disabled',()=>{
 assert.match(legacyMigration,/sh_create_match_room\(text,text,jsonb\).*from public,anon,authenticated/s);
 assert.match(legacyMigration,/sh_match_join\(uuid,text,text,jsonb\).*from public,anon,authenticated/s);
 for(const token of ['revoke insert,update,delete','sh_party_members_join','sh_match_members_create_self','sh_match_rooms_create','security definer','sh_party_respond'])assert.ok(rpcOnlyMigration.includes(token),token);
 assert.match(requeueMigration,/update public\.sh_party_members set ready=false/); 
});
test('AI helper functions are private and party slots are serialized',()=>{
 assert.match(helperSecurityMigration,/sh_ai_choose_character\(text,text,text\[\]\).*from public,anon,authenticated/s);
 assert.match(partyLockMigration,/for update/);
 assert.match(partyLockMigration,/sh_party_ai_add/);
});
test('AI survivor choices avoid redundant roles while honoring character unlocks',()=>{
 assert.match(balanceMigration,/has_rescue/);
 assert.match(balanceMigration,/has_decoder/);
 assert.match(balanceMigration,/- case when c=any\(used\) then 2\.5 else 0/);
 assert.match(balanceMigration,/inventory->'characters'->p_team/);
});
test('remote player updates preserve queued actions and advance character state',()=>{
 assert.match(runtime,/queuedActions=\[\.\.\.\(previous\?\.actions\|\|\[\]\),\.\.\.safeActions\]/);
 assert.match(runtime,/invokeFor\('survivor',character,'aiTimers'/);
 assert.match(runtime,/dispatchFor\('survivor',character,'aiPostUpdate'/);
 assert.match(runtime,/tryRescue\?\.\(actor\)/);
 assert.match(runtime,/tryHeal\?\.\(actor,target\.target\)/);
});

test('unranked public matchmaking fills missing seats with personality-driven AI',()=>{
 assert.match(aiFillMigration,/interval '12 seconds'/);
 assert.match(aiFillMigration,/sh_match_queue_fill_ai_if_ready/);
 assert.match(aiFillMigration,/sh_create_ai_match_member/);
 assert.match(aiFillMigration,/'ai_fill',true/);
 assert.match(aiSlotMigration,/p_slot::smallint/);
});
test('AI pick logic recognizes the actual seeded Soul Hunt personality labels',()=>{
 for(const label of ['積極派','協力型','慎重派','職人肌','読み合い重視','マイペース','勝負師','冷静沈着','救助優先','奇襲好き'])assert.ok(seededPersonalityMigration.includes(label),label);
 assert.match(seededPersonalityMigration,/when egoist then 'egoist'/);
 assert.match(runtime,/function setAIHunterIdentity/);
 assert.match(runtime,/setAIHunterIdentity\(hunter\)/);
});
test('Idora special body, followers, walls and attack state are included in multiplayer snapshots',()=>{
 assert.match(idoraIntegration,/serializeMatchState/);
 assert.match(idoraIntegration,/restoreMatchState/);
 assert.match(idoraIntegration,/updateAISymbols, serializeMatchState, restoreMatchState/);
 assert.match(runtime,/serializeMatchState\?\.\(\)/);
 assert.match(runtime,/restoreMatchState\)/);
 assert.match(html,/idora-integration\.js\?v=20261230-multiplayer-state-1/);
});
test('live snapshots include objectives, exit gates, carried survivor and faction-relative match results',()=>{
 for(const token of ['gateState','carriedId','gateWork','farmerVines','snapshot.gates','runtime.team===\'hunter\'?\'hunter\':\'survivors\''])assert.ok(runtime.includes(token),token);
});

test('AI accounts cannot be allocated to two active matches or queue/party slots',()=>{
 assert.match(partyReuseMigration,/sh_match_ai_members/);
 assert.match(partyReuseMigration,/sh_match_queue_users/);
 assert.match(reserveAiMigration,/sh_party_ai_members/);
 assert.match(reserveAiMigration,/mr\.status in\('picking','loading','playing'\)/);
 assert.match(reserveAiMigration,/a\.main_role when 'survivor' then 0 when 'flex' then 1/);
 assert.match(reserveAiMigration,/a\.main_role when 'hunter' then 0 when 'flex' then 1/);
});
test('server-selected AI hunter character is applied to the actual local hunter simulation',()=>{
 assert.match(runtime,/window\.__shApplyAIHunterCharacter\(participant\.character_id\)/);
});
