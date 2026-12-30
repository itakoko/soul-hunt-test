import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const accounts = readFileSync(new URL('../ai-accounts.js', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../supabase/migrations/20261230002400_ai_character_learning_memory.sql', import.meta.url), 'utf8');

test('AI character selection uses observed per-character match results with a confidence gate', () => {
  assert.match(accounts, /behaviorMemory\?\.characters\?\.\[role\]\?\.\[id\]/);
  assert.match(accounts, /learningConfidence/);
  assert.match(accounts, /observedWinRate/);
});

test('server stores per-character and per-role match outcomes in persistent behavior memory', () => {
  assert.match(migration, /'characters',v_role,v_char/);
  assert.match(migration, /'recent_results',v_recent/);
  assert.match(migration, /'roles',v_role/);
  assert.match(migration, /before update of stats, history, equipped/);
});

test('learning is bounded to the latest twelve outcomes per character', () => {
  assert.match(migration, /order by ord desc limit 12/);
});
