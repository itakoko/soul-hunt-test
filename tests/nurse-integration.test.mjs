import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const nurse = readFileSync(new URL('../nurse.js', import.meta.url), 'utf8');

test('Nurse is accepted by the reliable hunter launch handler', () => {
  assert.match(html, /if\(!\['flab','ivy','marie','idora','nurse'\]\.includes\(id\)\)return;/);
});

test('Nurse appears in the encyclopedia roster with parameter details', () => {
  assert.match(html, /chars\.push\(\{type:'hunter',name:'✚ ナース'/);
  assert.match(html, /if\(c\.name==='✚ ナース'\)\{stats\.push/);
  assert.match(html, /Soul Hunt encyclopedia entry render failed/);
});

test('Nurse runtime is loaded and registered for hunter actions', () => {
  assert.match(html, /<script src="\.\/nurse\.js\?v=20261222-2"><\/script>/);
  assert.match(nurse, /runtime\.register\('hunter',ID,'update'/);
  assert.match(nurse, /runtime\.registerControl\('hunter',ID,'nurseBlinkStart'/);
});
