const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const source = readFileSync(require.resolve('../nurse-safe-substitute.js'), 'utf8');
const sandbox = { Date, Math, Object, Number, TypeError };
sandbox.globalThis = sandbox;
vm.runInNewContext(source, sandbox);
const api = sandbox.SoulHuntNurseSafe;
assert.equal(api.CONFIG.id, 'nurse');
assert.equal(api.CONFIG.price, 4508);

let now = 1000;
const moves = [];
const controller = api.createController({
  now: () => now,
  canOccupy: () => true,
  moveTo: (x, y) => moves.push({ x, y }),
  getPresence: () => 0,
  emitSignal: (ping) => moves.push(ping)
});
assert.equal(controller.beginBlink(), true);
now += 1200;
const result = controller.releaseBlink({ x: 0, y: 0 }, { x: 1, y: 0 }, 0);
assert.equal(result.ok, true);
assert.equal(moves.length, 1);
assert.equal(moves[0].x, api.CONFIG.blinkDistance);
assert.equal(controller.getState().blinkCharges, 1);

const ping = controller.sendSignal({ x: 0, y: 0 }, { x: 4, y: 0 });
assert.equal(ping.ok, true);
assert.equal(ping.durationMs, 500);
assert.equal(controller.sendSignal({ x: 0, y: 0 }, { x: 4, y: 0 }).ok, false);
assert.equal(controller.sendSignal({ x: 0, y: 0 }, { x: 9, y: 0 }).ok, false);

assert.equal(controller.activateVeil(), true);
assert.equal(controller.getState().veilActive, true);
assert.equal(controller.activateVeil(), false);
console.log('Nurse safe-substitute unit checks passed');
