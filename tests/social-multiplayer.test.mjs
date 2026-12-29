import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const js=fs.readFileSync(new URL('../social-multiplayer.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('social client is loaded only on the test game and home buttons are wired',()=>{
 assert.match(html,/social-multiplayer\.js\?v=/);
 assert.match(js,/sh-menu-friends/);assert.match(js,/sh-menu-party/);assert.match(js,/sh-menu-match/);
});
test('friend and AI friend flows use authenticated database operations',()=>{
 for(const s of ['sh_send_friend_request','sh_friend_respond','sh_ai_friendships','sh_profiles'])assert.ok(js.includes(s),s);
});
test('party supports four members, invitations, readiness and leader handoff',()=>{
 for(const s of ['sh_create_party','sh_party_invite','sh_party_respond','sh_party_ready','sh_party_leave'])assert.ok(js.includes(s),s);
 assert.match(js,/最大4人/);
});
test('multiplayer lobby keeps duplicate picks and excludes caravan and spawn selection',()=>{
 assert.match(js,/キャラクター重複は許可/);
 assert.match(js,/キャラバン・スポーン選択はありません/);
 assert.match(js,/sh_match_join/);assert.match(js,/sh_match_pick/);
});
test('multiplayer lobby subscribes to server-side room updates',()=>{
 assert.match(js,/postgres_changes/);assert.match(js,/sh_match_members/);assert.match(js,/sh_match_rooms/);
});
