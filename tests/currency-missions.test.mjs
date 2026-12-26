import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261226000500_soul_hunt_currency_missions.sql', import.meta.url), 'utf8');
const missions = await readFile(new URL('../currency-missions.js', import.meta.url), 'utf8');

test('daily currency caps and activity rewards are raised', () => {
  assert.match(migration, /daily_clue_limit',5000/);
  assert.match(migration, /daily_shards_limit',6000/);
  assert.match(migration, /when 'cipher' then 80/);
  assert.match(migration, /when 'rescue' then 100/);
  assert.match(migration, /when 'chase' then 40/);
  assert.match(migration, /else 150/);
});

test('daily and weekly missions have server-side progress and one-time claims', () => {
  for (const id of ['daily_decode_5','daily_rescue_2','daily_chase_10','daily_matches_3','weekly_decode_25','weekly_rescue_10','weekly_chase_50','weekly_matches_12']) {
    assert.ok(migration.includes(id), 'missing mission '+id);
  }
  assert.match(migration, /private\.claim_soul_hunt_mission/);
  assert.match(migration, /mission already claimed/);
  assert.match(missions, /get_soul_hunt_mission_state/);
  assert.match(missions, /claim_soul_hunt_mission/);
  assert.match(missions, /ウィークリーミッション/);
});

test('mission UI is touch-friendly and displays progress and both currencies', () => {
  assert.match(missions, /進捗/);
  assert.match(missions, /報酬/);
  assert.match(missions, /min-height:34px/);
  assert.match(missions, /shards_awarded/);
});


test('quests are reachable directly from the home menu without opening wardrobe', () => {
  assert.match(missions, /sh-menu-quests/);
  assert.match(missions, /デイリー・ウィークリーミッションと報酬を確認/);
  assert.match(missions, /sh-quests-overlay/);
  assert.match(missions, /sh-quests-back/);
  assert.doesNotMatch(missions, /sh-cosmetics-overlay/);
});
