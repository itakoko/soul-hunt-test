import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const js=fs.readFileSync(new URL('../social-multiplayer.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../supabase/migrations/20261230000100_faction_first_multiplayer_matchmaking.sql',import.meta.url),'utf8');

test('social client is loaded on the test game and home buttons are wired',()=>{
 assert.match(html,/social-multiplayer\.js\?v=/);
 for(const id of ['sh-menu-friends','sh-menu-party','sh-menu-match'])assert.ok(js.includes(id),id);
});
test('friend and AI friend flows use authenticated database operations',()=>{
 for(const s of ['sh_send_friend_request','sh_friend_respond','sh_ai_friendships','sh_profiles'])assert.ok(js.includes(s),s);
});
test('party supports four members, invitations, readiness and leader handoff',()=>{
 for(const s of ['sh_create_party','sh_party_invite','sh_party_respond','sh_party_ready','sh_party_leave'])assert.ok(js.includes(s),s);
 assert.match(js,/最大4人/);
});
test('multiplayer flow is faction selection, matchmaking, then character pick',()=>{
 const match=js.slice(js.indexOf('async function match(root){'),js.indexOf("\npanel.querySelector('#shs-close')"));
 assert.ok(match.indexOf('陣営を選択')<match.indexOf('マッチング中'));
 assert.ok(match.indexOf('マッチング中')<match.indexOf('キャラピック'));
 assert.match(match,/sh_match_queue_enter/);assert.match(match,/sh_match_queue_leave/);
 assert.doesNotMatch(match,/ルームIDを共有|新しい待機室を作成|sh_match_join/);
});
test('both factions see all survivor and hunter picks with persona above each character',()=>{
 assert.match(js,/cards\('survivor'\)\+cards\('hunter'\)/);
 assert.match(js,/shs-persona/);assert.match(js,/personaText/);
 assert.match(js,/sh_match_pick/);
});
test('hunter pick deadline is exactly 15 seconds longer and duplicates are allowed',()=>{
 assert.match(migration,/'survivor_pick_seconds',90/);
 assert.match(migration,/'hunter_pick_seconds',105/);
 assert.match(js,/キャラクター重複可/);
});
test('queue preserves party groups and creates exactly four survivors plus one hunter',()=>{
 assert.match(migration,/member_count between 1 and 4/);
 assert.match(migration,/team='hunter' and member_count=1/);
 assert.match(migration,/survivor_count=4/);
 assert.match(migration,/values\(room_id,member_id,'hunter',1/);
 assert.match(migration,/foreach member_id in array survivor_ids/);
});
test('no caravan or spawn selection is part of multiplayer',()=>{
 assert.match(js,/キャラバン・スポーン選択はありません/);
 assert.match(migration,/'caravan',false/);assert.match(migration,/'spawn_selection',false/);
});
test('match lobby subscribes to server updates and polls queue state',()=>{
 assert.match(js,/postgres_changes/);assert.match(js,/setInterval\(\(\)=>\{if\(panel\.style\.display==='block'&&activeTab==='match'\)/);
});
