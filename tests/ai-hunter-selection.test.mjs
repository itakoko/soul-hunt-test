import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../ai-accounts.js', import.meta.url), 'utf8');

test('AI hunter account is selected independently, then its character is weighted by personality', () => {
  assert.match(source, /preparedHunter=playerRole==='survivor'\?choose\('hunter',new Set\(\)\):null/);
  assert.match(source, /chooseHunterCharacter\(preparedHunter,forcedTestHunter\|\|\(playerRole==='hunter'\?h:null\),!!forcedTestHunter\)/);
  assert.match(source, /function weightedCharacterChoice\(account,role,pool,used=new Set\(\),requested=null\)/);
  assert.match(source, /if\(requested===id\)weight\+=\.22/);
});

test('non-initial hunters including Nurse are purchased when the account is asked to consider them', () => {
  assert.match(source, /function ensureHunterCharacterOwned\(a,id\)/);
  assert.match(source, /!a\|\|!hunterCharacterIds\.includes\(id\)\|\|hunters\.includes\(id\)/);
  assert.match(source, /const price=window\.__SH_TEST_SERVER__===true\?0:4508/);
  assert.match(source, /event:'hunter_character_purchase'/);
});

test('personality-selected hunter remains authoritative when the match is bound', () => {
  assert.match(source, /preparedHunterCharacter\|\|chooseHunterCharacter\(h\)/);
  assert.match(source, /h\.equipped\.hunterCharacter=window\.__shAIHunterCharacter/);
});

test('AI hunter runtime and visual character are synchronized after AI account binding', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /window\.__shApplyAIHunterCharacter=function\(id\)/);
  assert.match(index, /hunterVisual=id;HN\.type=id/);
  assert.match(source, /window\.__shApplyAIHunterCharacter\(window\.__shAIHunterCharacter\)/);
});

test('trial match reasserts the selected AI hunter before each simulation tick', () => {
  const updateStart = source.indexOf("const oldUpdate=window.update;");
  const sync = source.indexOf("window.__shApplyAIHunterCharacter(selected)", updateStart);
  const tick = source.indexOf("const out=oldUpdate.apply(this,arguments);", updateStart);
  assert.ok(updateStart >= 0, 'AI update wrapper exists');
  assert.ok(sync > updateStart && sync < tick, 'selected AI hunter is restored before the game simulation tick');
  for (const id of ['flab','ivy','idora','marie','nurse']) assert.ok(source.includes(id));
});

test('Nurse remains selectable and is purchased free on the test server', () => {
  assert.match(source, /const hunterCharacterIds=\[\.\.\.hunters,'idora','marie','nurse'\]/);
  assert.match(source, /const price=window\.__SH_TEST_SERVER__===true\?0:4508/);
  assert.match(source, /hunterCharacterIds\.includes\(requested\)/);
});

test('base hunters Flaballow and Ivy participate in personality-based scoring', () => {
  assert.match(source, /flab:\{aggression:\.34,boldness:\.24,skillUse:\.14\}/);
  assert.match(source, /ivy:\{prediction:\.28,adaptability:\.22,patience:\.18,skillUse:\.12\}/);
});

test('survivor-side AI hunter selection ignores the default player hunter value', () => {
  assert.ok(source.includes("playerRole==='hunter'?h:null"));
});


test('AI hunter character is the single source of truth for its runtime scope, including Nurse', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /runtime\.activate\('hunter',id\);hunterVisual=id;HN\.type=id;HN\.aiCharacterId=id/);
  assert.match(index, /window\.__shAIHunterCharacter\|\|HN\.aiCharacterId\|\|hunterVisual/);
  assert.match(index, /\['flab','ivy','idora','marie','nurse'\]\.includes\(selectedId\)/);
  assert.match(source, /HN\.aiCharacterId!==selected/);
  assert.match(source, /if\(!applied\)throw new Error\('AI hunter character could not be activated:/);
});

test('legacy AI saves reconcile actual ownership for Idora, Marie and Nurse even when distribution markers already exist', () => {
  assert.match(source, /function reconcileHunterCharacterDistribution\\(id\\)/);
  assert.match(source, /for\\(const id of hunterCharacterIds\\.filter\\(id=>!hunters\\.includes\\(id\\)\\)\\)reconcileHunterCharacterDistribution\\(id\\)/);
  assert.match(source, /if\\(owned\\.includes\\(id\\)\\)return/);
  assert.match(source, /ai_hunter_distribution_/);
});

test('hunter character selection uses an account-specific advancing seed rather than the page-global PRNG', () => {
  assert.match(source, /stableCharacterHash\\(String\\(account\\?\\.id\\|\\|'ai'\\)\\+':hunter:'\\+selectionNo\\)/);
  assert.match(source, /a\\.aiCharacterSelections\\.hunter=Math\\.max\\(0,Number\\(a\\.aiCharacterSelections\\.hunter\\)\\|\\|0\\)\\+1/);
  assert.match(source, /avoidPrevious=pool\\.length>1&&pool\\.includes\\(previous\\)\\?new Set\\(\\[previous\\]\\):new Set\\(\\)/);
});

test('AI hunter identity is reconciled both before and after each simulation update', () => {
  const updateStart = source.indexOf("const oldUpdate=window.update;");
  const tick = source.indexOf("const out=oldUpdate.apply(this,arguments);", updateStart);
  const afterTick = source.indexOf("Legacy character modules can restore their default identity", tick);
  const reapply = source.indexOf("window.__shApplyAIHunterCharacter(window.__shAIHunterCharacter)", afterTick);
  assert.ok(updateStart >= 0 && tick > updateStart && afterTick > tick && reapply > afterTick);
});
