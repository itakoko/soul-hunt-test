import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const moduleSource = readFileSync(new URL('../ai-humanization-v1.js', import.meta.url), 'utf8');
const indexSource = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function loadPolicy() {
  const window = { M: { w: 1000, h: 1000 }, aiMoveSmart() {} };
  vm.runInNewContext(moduleSource, { window, performance: { now: () => 1000 }, Math });
  return window;
}

test('AI keeps its assigned rescue even when the hunter is camping nearby', () => {
  const policy = loadPolicy();
  assert.equal(policy.__shShouldCommitRescue(true, 300, 0), true);
  assert.equal(policy.__shShouldCommitRescue(true, 519, 0), true);
});

test('AI briefly dodges an active attack wind-up, then can resume the rescue', () => {
  const policy = loadPolicy();
  assert.equal(policy.__shShouldCommitRescue(true, 300, 0.2), false);
  assert.equal(policy.__shShouldCommitRescue(true, 300, 0), true);
});

test('AI does not commit to a rescue target outside its assignment radius', () => {
  const policy = loadPolicy();
  assert.equal(policy.__shShouldCommitRescue(true, 520, 0), false);
  assert.equal(policy.__shShouldCommitRescue(false, 100, 0), false);
});

test('AI stops inside the actual rescue interaction range, avoiding the 120–125px dead zone', () => {
  const policy = loadPolicy();
  assert.equal(policy.__shRescueStopDistance, 108);
  assert.ok(policy.__shRescueStopDistance < 120);
  assert.match(indexSource, /stationaryForRescue=a\.mode==='rescue'&&d\(A,target\)<\(Number\(window\.__shRescueStopDistance\)\|\|108\)/);
  assert.match(indexSource, /window\.__shShouldCommitRescue\?window\.__shShouldCommitRescue\(true,d\(A,rescueTarget\),HN\.attack\)/);
});
