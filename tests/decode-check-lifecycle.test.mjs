import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const match = html.match(/<script id="soul-hunt-identityv-decode-check-v1">([\\s\\S]*?)<\\/script>/);
assert.ok(match, 'decode check script exists');
const source = match[1];

test('decode check closes independently when survivor is down or target becomes invalid', () => {
  assert.match(source, /setInterval\\(\\(\\)=>\\{/);
  assert.match(source, /actor\\.down/);
  assert.match(source, /actor\\.decodeTarget!==machine/);
  assert.match(source, /hide\\(\\{cancel:true\\}\\)/);
});

test('decode check grants a meaningful success reward and uses a wider timing window', () => {
  assert.match(source, /Number\\(q\\.p\\)\\|\\|0\\)\\+2\\.0/);
  assert.match(source, /left:65%;width:18%/);
  assert.match(source, /pos>=\\.65&&pos<=\\.83/);
});

test('decode check marker animation is reset when a new check opens', () => {
  assert.match(source, /marker\\.style\\.animation='none';void marker\\.offsetWidth;marker\\.style\\.animation=''/);
});
