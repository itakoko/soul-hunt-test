import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const runtime = await readFile(new URL('../multiplayer-runtime.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261230002100_multiplayer_ai_hunter_main_and_practice_characters.sql', import.meta.url), 'utf8');\nconst personalityMigration = await readFile(new URL('../supabase/migrations/20261230002200_balance_ai_hunter_main_practice_by_personality.sql', import.meta.url), 'utf8');

test('a disconnected remote survivor is frozen before the 60-second AI takeover threshold', () => {
  assert.match(runtime, /const disconnectedFor=Date\.now\(\)-remote\.at/);
  assert.match(runtime, /disconnectedFor>=1800\)\{a\.sx=0;a\.sy=0;remote\.x=0;remote\.y=0;remote\.actions\.length=0;return;/);
  assert.match(runtime, /disconnectedFor>=60000\)\{remote\.aiTakeover=true/);
});

test('reconnecting before one minute restores manual control without discarding the actor state', () => {
  assert.match(runtime, /else if\(current\.session!==p\.session\)current=\{\.\.\.current,session:p\.session,seq:0,actions:\[\],at:current\.at\|\|0\}/);
  assert.match(runtime, /if\(!remote\.aiTakeover&&disconnectedFor<1800\)/);
});

test('after one minute the authority hands the disconnected survivor to AI and keeps that takeover', () => {
  assert.match(runtime, /if\(remote\.aiTakeover\)return fn\.apply\(this,arguments\)/);
  assert.match(runtime, /aiTakeover:false/);
  assert.match(runtime, /remote\.aiTakeover=true;remote\.mode='ai'/);
});

test('the database migration gives AI hunters multiple unlocked options and stores main/practice preferences', () => {
  assert.match(migration, /'mainCharacter',p\.main_character,'practiceCharacter',p\.practice_character/);
  assert.match(migration, /'flab','ivy','idora','marie','nurse','judge'/);
  assert.match(migration, /equipped=jsonb_set[\s\S]*?p\.main_character/);
});

test('multiplayer hunter selection alternates between stored main and practice preferences', () => {
  assert.match(migration, /preferred_hunter:=case when mod\(match_count,2\)=1 then practice_hunter else main_hunter end/);
  assert.match(migration, /when c=preferred_hunter then 4\.0/);
  assert.match(migration, /a\.mastery->'hunter'->>'mainCharacter'/);
  assert.match(migration, /a\.mastery->'hunter'->>'practiceCharacter'/);
});

test('seeded AI personalities map to varied hunter main and practice pools', () => {
  assert.match(personalityMigration, /when '積極的' then array\['idora','judge','marie'\]/);
  assert.match(personalityMigration, /when '協力的' then array\['marie','nurse','flab'\]/);
  assert.match(personalityMigration, /when '慎重' then array\['ivy','nurse','flab'\]/);
  assert.match(personalityMigration, /ordered_choices\[choice_offset\+1\] as main_character/);
});
