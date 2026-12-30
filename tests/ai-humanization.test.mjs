import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../ai-humanization-v1.js', import.meta.url), 'utf8');

function createAI(blockedFn) {
  const calls = [];
  const window = {
    M: { w: 240, h: 220 },
    circleBlocked: blockedFn,
    aiMoveSmart(actor, target, speed, dt, state) {
      calls.push({ target: { x: target.x, y: target.y }, actor: { x: actor.x, y: actor.y } });
    }
  };
  const context = { window, performance: { now: () => 1000 }, Math };
  vm.runInNewContext(source, context);
  return { window, calls };
}

test('AI humanization wraps the existing movement API without replacing character movement', () => {
  const { window, calls } = createAI(() => false);
  assert.equal(window.__shAIHumanization.version, 1);
  const actor = { x: 20, y: 30 };
  window.aiMoveSmart(actor, { x: 120, y: 30 }, 100, .016, {});
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].target, { x: 120, y: 30 });
});

test('blocked direct route selects a locally reachable detour instead of steering into the wall', () => {
  const blocked = (x, y) => x >= 45 && x <= 55 && y >= 20 && y <= 80;
  const { window, calls } = createAI(blocked);
  const actor = { x: 10, y: 50 };
  const state = { profile: { traits: { routeSense: .9, adaptability: .8, patience: .7, caution: .6 } } };
  window.aiMoveSmart(actor, { x: 100, y: 50 }, 100, .016, state);
  assert.equal(calls.length, 1);
  assert.notDeepEqual(calls[0].target, { x: 100, y: 50 });
  assert.equal(blocked(calls[0].target.x, calls[0].target.y), false);
});

test('stuck recovery never teleports the actor or bypasses the base collision movement', () => {
  const blocked = (x, y) => x >= 45 && x <= 55 && y >= 20 && y <= 80;
  const { window, calls } = createAI(blocked);
  const actor = { x: 10, y: 50 };
  const state = { _shHumanLastPosition: { x: 10, y: 50 }, _shHumanStuckTime: .5 };
  window.aiMoveSmart(actor, { x: 100, y: 50 }, 100, .016, state);
  assert.deepEqual(actor, { x: 10, y: 50 });
  assert.ok(calls.length <= 1);
});

test('detour memory is bounded and movement falls back to the base navigator when no safe detour exists', () => {
  const { window, calls } = createAI(() => true);
  const actor = { x: 100, y: 100 };
  const state = {};
  window.aiMoveSmart(actor, { x: 180, y: 100 }, 100, .016, state);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].target, { x: 180, y: 100 });
  assert.deepEqual(actor, { x: 100, y: 100 });
  assert.ok(!state._shHumanRecentPoints || state._shHumanRecentPoints.length <= 7);
});

test('invalid actors preserve the original movement handler behavior', () => {
  const { window, calls } = createAI(() => false);
  window.aiMoveSmart(null, { x: 120, y: 30 }, 100, .016, {});
  assert.equal(calls.length, 0);
});

const indexSource = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const accountSource = readFileSync(new URL('../ai-accounts.js', import.meta.url), 'utf8');

test('persistent AI account personality and learned memory are copied into character-scoped brains', () => {
  assert.match(indexSource, /function syncAIAccountBrain\(scoped,source\)/);
  assert.match(indexSource, /scoped\.profile=profile/);
  assert.match(indexSource, /behaviorMemory:profile\.behaviorMemory\|\|memory\.behaviorMemory/);
  assert.match(indexSource, /playerRole==='survivor'\?syncAIAccountBrain\(scoped,AI\.hunter\):scoped/);
  assert.match(indexSource, /return syncAIAccountBrain\(scoped,AI\.survivor\)/);
  assert.match(accountSource, /entity\.profile=profile\(account,role,characterId\)/);
  assert.match(accountSource, /behaviorMemory:a\.behaviorMemory\|\|\{\}/);
});

test('AI navigation visibility checks and detour searches are throttled across actors', () => {
  assert.match(source, /let nextDetourScanAt=0/);
  assert.match(source, /state\._shHumanDirectCheckAt=time\+\.12/);
  assert.match(source, /nextDetourScanAt=time\+\.12/);
});

test('AI stuck recovery does not teleport actors or disable collision checks', () => {
  assert.doesNotMatch(source, /actor\.x\s*=\s*[^=]/);
  assert.doesNotMatch(source, /actor\.y\s*=\s*[^=]/);
  assert.match(source, /baseMove\.call\(this,actor,waypoint,speed,dt,state\)/);
});


test('AI without a waypoint keeps moving while the shared detour scan is throttled', () => {
  const { window, calls } = createAI((x, y) => x > 40 && x < 200);
  const actor = { x: 100, y: 100 };
  const state = { _shHumanAvoidUntil: 0 };
  window.aiMoveSmart(actor, { x: 180, y: 100 }, 100, .016, state);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].target, { x: 180, y: 100 });
});
