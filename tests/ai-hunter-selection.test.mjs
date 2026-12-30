import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';

const source = await readFile(new URL('../ai-accounts.js', import.meta.url), 'utf8');

test('AI hunter account is selected independently, then its character is weighted by personality', () => {
  assert.match(source, /preparedHunter=playerRole==='survivor'\?choose\('hunter',new Set\(\)\):null/);
  assert.ok(source.includes("const explicitTrialChoice=window.__shTrialExplicitHunterSelection===true"));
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
  for (const id of ['flab','ivy','idora','marie','nurse','judge']) assert.ok(source.includes(id));
});

test('Nurse remains selectable and is purchased free on the test server', () => {
  assert.match(source, /const hunterCharacterIds=\[\.\.\.hunters,'idora','marie','nurse','judge'\]/);
  assert.match(source, /const price=window\.__SH_TEST_SERVER__===true\?0:4508/);
  assert.match(source, /hunterCharacterIds\.includes\(requested\)/);
});

test('base hunters Flaballow and Ivy participate in personality-based scoring', () => {
  assert.match(source, /flab:\{aggression:\.34,boldness:\.24,skillUse:\.14\}/);
  assert.match(source, /ivy:\{prediction:\.28,adaptability:\.22,patience:\.18,skillUse:\.12\}/);
});

test('survivor-side AI hunter selection ignores default arguments unless the trial UI explicitly selects a hunter', () => {
  assert.ok(source.includes("explicitTrialChoice?h:null"));
});


test('AI hunter character is the single source of truth for its runtime scope, including Nurse', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /runtime\.activate\('hunter',id\);hunterVisual=id;HN\.type=id;HN\.aiCharacterId=id/);
  assert.match(index, /HN\.aiCharacterId\|\|HN\.type\|\|hunterVisual\|\|window\.__shAIHunterCharacter/);
  assert.match(index, /\['flab','ivy','idora','marie','nurse','judge'\]\.includes\(selectedId\)/);
  assert.match(source, /HN\.aiCharacterId!==selected/);
  assert.match(source, /if\(!applied\)throw new Error\('AI hunter character could not be activated:/);
});

test('legacy AI saves reconcile actual ownership for Idora, Marie and Nurse even when distribution markers already exist', () => {
  assert.ok(source.includes('function reconcileHunterCharacterDistribution(id)'));
  assert.ok(source.includes("reconcileHunterCharacterDistribution(id);"));
  assert.ok(source.includes('if(owned.includes(id))return'));
  assert.ok(source.includes('ai_hunter_distribution_'));
});

test('hunter character selection uses an account-specific advancing seed rather than the page-global PRNG', () => {
  assert.ok(source.includes("stableCharacterHash(String(account?.id||'ai')+':hunter:'+selectionNo)"));
  assert.ok(source.includes('a.aiCharacterSelections.hunter=Math.max(0,Number(a.aiCharacterSelections.hunter)||0)+1'));
  assert.ok(source.includes('avoidPrevious=pool.length>1&&pool.includes(previous)?new Set([previous]):new Set()'));
});

test('AI hunter identity is reconciled both before and after each simulation update', () => {
  const updateStart = source.indexOf("const oldUpdate=window.update;");
  const tick = source.indexOf("const out=oldUpdate.apply(this,arguments);", updateStart);
  const afterTick = source.indexOf("Legacy character modules can restore their default identity", tick);
  const reapply = source.indexOf("window.__shApplyAIHunterCharacter(window.__shAIHunterCharacter)", afterTick);
  assert.ok(updateStart >= 0 && tick > updateStart && afterTick > tick && reapply > afterTick);
});

test('explicit hunter chosen in the trial selection is forced instead of being replaced by the AI weighted pick', () => {
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /const chosen=\['flab','ivy','marie','idora','nurse','judge'\]\.includes\(h\)\?h:'flab'/);
  assert.ok(source.includes("preparedHunterCharacter=preparedHunter?chooseHunterCharacter(preparedHunter,forcedTestHunter||(explicitTrialChoice?h:null),!!forcedTestHunter||explicitTrialChoice):h;"));
  assert.match(source, /if\(forceRequested&&hunterCharacterIds\.includes\(requested\)\)/);
  assert.match(source, /a\.equipped\.hunterCharacter=requested;return requested/);
});

test('real touch/click hunter-card launch marks the selection as explicit only during startMatch', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /window\.__shTrialExplicitHunterSelection=true;[\s\S]*?result=startMatch\(id\);[\s\S]*?window\.__shTrialExplicitHunterSelection=false/);
  assert.match(source, /const explicitTrialChoice=window\.__shTrialExplicitHunterSelection===true/);
});

test('Judge is distributed to a personality-weighted share of AI hunters and stays selectable', () => {
  assert.match(source, /const hunterCharacterIds=\[\.\.\.hunters,'idora','marie','nurse','judge'\]/);
  assert.match(source, /\['flab','ivy','idora','marie','nurse','judge'\]\.includes\(window\.__shAIHunterCharacter\)/);
  assert.match(source, /reconcileHunterCharacterDistribution\(id\)/);
  assert.match(source, /judge:\{prediction:\.34,skillUse:\.3,mindGame:\.18,patience:\.12\}/);
});
