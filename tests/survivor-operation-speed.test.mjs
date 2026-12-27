import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script id="soul-hunt-survivor-operation-speed-v1">([\s\S]*?)<\/script>/)?.[1] || '';

test('character operation speed table matches each documented survivor buff and debuff', () => {
  assert.ok(script, 'operation speed controller exists');
  assert.match(script, /traveler:Object\.freeze\(\{board:1\.20,window:1\.20\}\)/);
  assert.match(script, /farmer:Object\.freeze\(\{board:1\.10,window:0\.90\}\)/);
  assert.match(script, /dopagagi:Object\.freeze\(\{board:0\.85,window:0\.85\}\)/);
  assert.match(script, /prisoner:Object\.freeze\(\{board:0\.75,window:0\.75\}\)/);
  assert.match(script, /return entry&&Number\.isFinite\(entry\[kind\]\)\?entry\[kind\]:1/);
});

test('player and AI window vaults use the same character-specific duration', () => {
  assert.match(script, /window\.beginWindowVault=wrapped/);
  assert.match(script, /\.82\*\(1-defenseBonus\)\/speed\(actor,'window'\)/);
  assert.match(html, /duration:window\.__shSurvivorOperationDuration\?window\.__shSurvivorOperationDuration\(actor,'window',\.82\):\.82/);
});

test('pallet vault and pallet drop both apply the actor character speed', () => {
  assert.match(script, /window\.beginSoulHuntPalletVault=wrapped/);
  assert.match(script, /\.72\*\(1-\.035\*rank\)\/speed\(actor,'board'\)/);
  assert.match(script, /window\.dropSoulHuntPallet=wrapped/);
  assert.match(script, /board\._shFallSpeed=operationSpeed/);
  assert.match(script, /actor\.palletDropLock=\.42\/operationSpeed/);
});
