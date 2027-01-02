import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const insights = fs.readFileSync(new URL('../ai-character-insights.js', import.meta.url), 'utf8');

test('AI insights launcher is hidden during matches and match visibility resets at result return', () => {
  assert.match(insights, /body\.soul-hunt-in-match #sh-ai-insights-open\{display:none!important\}/);
  assert.match(html, /document\.body\.classList\.add\('soul-hunt-in-match'\)/);
  assert.ok((html.match(/state='select';document\.body\.classList\.remove\('soul-hunt-in-match'\);/g) || []).length >= 2);
});

test('exit gate control is no longer forcibly hidden and matches the usable interaction radius', () => {
  assert.match(html, /const oldContext=updateContextButtons;updateContextButtons=function\(\)\{oldContext\(\);const a=document\.getElementById\('interact'\);if\(a\)a\.style\.display='none';\};/);
  assert.doesNotMatch(html, /const g=document\.getElementById\('gate'\);if\(g\)g\.style\.display='none'/);
  assert.match(html, /let nearGate=!S\.soul&&ciphersReady\(\)&&d\(S,survivorGatePoint\(\)\)<120;/);
  assert.match(html, /gate\.textContent=\(Number\(S\.gate\)\|\|0\)>=100\?'脱出':'ゲート操作 '\+Math\.floor\(Number\(S\.gate\)\|\|0\)\+'%'/);
});

test('survivor can open the gate and escape after all required ciphers are complete', () => {
  const match = html.match(/function gate\(\)\{[^\n]*\}/);
  assert.ok(match, 'gate() implementation should exist');
  const S = { x: 10, y: 20, gate: 0, alive: true, escaped: false, soul: false };
  const messages = [];
  const context = {
    state: 'play',
    playerRole: 'survivor',
    S,
    ciphersReady: () => true,
    d: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    survivorGatePoint: () => ({ x: 10, y: 20 }),
    say: message => messages.push(message)
  };
  vm.runInNewContext(match[0] + '\\nglobalThis.runGate = gate;', context);
  for (let i = 0; i < 20; i++) context.runGate();
  assert.equal(S.gate, 100);
  assert.equal(S.gateOpened, true);
  assert.match(messages.at(-1), /ゲートが開きました/);
  context.runGate();
  assert.equal(S.escaped, true);
  assert.equal(S.alive, false);
});
