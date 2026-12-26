import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const cosmetics = await readFile(new URL('../cosmetics.js', import.meta.url), 'utf8');
const outfitRenderer = await readFile(new URL('../outfit-renderer.js', import.meta.url), 'utf8');
const visibleOutfits = await readFile(new URL('../supabase/migrations/20261226200000_soul_hunt_visible_rarity_outfits.sql', import.meta.url), 'utf8');
const outfitRenderer = await readFile(new URL('../outfit-renderer.js', import.meta.url), 'utf8');
const visibleOutfits = await readFile(new URL('../supabase/migrations/20261226200000_soul_hunt_visible_rarity_outfits.sql', import.meta.url), 'utf8');
const css = await readFile(new URL('../cosmetics.css', import.meta.url), 'utf8');
const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261226000100_soul_hunt_cosmetics_shards_activity_rewards.sql', import.meta.url), 'utf8');
const characterOutfitMigration = await readFile(new URL('../supabase/migrations/20261226151600_soul_hunt_character_specific_outfits.sql', import.meta.url), 'utf8');
const seedMigration = await readFile(new URL('../supabase/migrations/20261226000200_soul_hunt_cosmetics_new_player_seed.sql', import.meta.url), 'utf8');
const capMigration = await readFile(new URL('../supabase/migrations/20261226000300_soul_hunt_reward_cap_zero_safe.sql', import.meta.url), 'utf8');
const characterMigration = await readFile(new URL('../supabase/migrations/20261226000400_soul_hunt_test_character_ownership_constraints.sql', import.meta.url), 'utf8');
const aiCloud = await readFile(new URL('../ai-cloud-sync.js', import.meta.url), 'utf8');
const aiAccounts = await readFile(new URL('../ai-accounts.js', import.meta.url), 'utf8');
const survivor = await readFile(new URL('../survivor-characters-v1.js', import.meta.url), 'utf8');

test('home menu exposes a dedicated cosmetics screen with all equipment categories', () => {
  assert.match(index, /cosmetics\.js\?v=20261226-original-outfits-1/);
  assert.match(cosmetics, /id='sh-menu-cosmetics'/);
  for (const slot of ['outfit','accessory','pet','carryItem']) assert.ok(cosmetics.includes("['"+slot+"'"));
  assert.match(cosmetics, /id=[\"']sh-cosmetics-character[\"']/);
});

test('all implemented characters receive a default outfit and the catalog includes purchasable cosmetics', () => {
  for (const id of ['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight','flab','ivy','marie','idora','nurse']) {
    assert.ok(migration.includes("'"+id+"'"), 'catalog should include '+id);
  }
  assert.match(migration, /'初期衣装'/);
  assert.match(migration, /'霧夜の装い'/);
  assert.match(migration, /'魂ぎつね'/);
  assert.match(migration, /'月光チャーム'/);
});

test('cosmetic purchases and equipment are server-validated against balances, ownership and character compatibility', () => {
  assert.match(migration, /private\.buy_soul_hunt_cosmetic/);
  assert.match(migration, /not enough shards/);
  assert.match(migration, /cosmetic already owned/);
  assert.match(migration, /private\.equip_soul_hunt_cosmetic/);
  assert.match(migration, /cosmetic not owned/);
  assert.match(migration, /character not owned/);
  assert.match(cosmetics, /cloud\.rpc\('buy_soul_hunt_cosmetic'/);
  assert.match(cosmetics, /cloud\.rpc\('equip_soul_hunt_cosmetic'/);
  assert.match(cosmetics, /loadout\.owned\.includes\(id\)/);
});

test('daily clue and shard balances are capped and activity rewards are idempotent', () => {
  for (const type of ['cipher','rescue','chase','match']) assert.ok(migration.includes("'"+type+"'"));
  assert.match(migration, /daily_clue_limit',1200/);
  assert.match(migration, /daily_shards_limit',300/);
  assert.match(migration, /e\.event_key=p_event_key/);
  assert.match(migration, /daily_type_count/);
  assert.match(capMigration, /amount between 0 and 60/);
  assert.match(capMigration, /replace\(definition,'greatest\(1,reward\)','reward'\)/);
  assert.match(cosmetics, /award_soul_hunt_clues/);
});

test('AI accounts persist shard balances, default outfits and only equip owned cosmetics', () => {
  assert.match(migration, /sync_soul_hunt_ai_cosmetic_progress/);
  assert.match(migration, /inventory->slot_key/);
  assert.match(aiCloud, /shards: Number\(row\.shards \|\| 0\)/);
  assert.match(aiAccounts, /a\.shards=\(Number\(a\.shards\)\|\|0\)\+10/);
  assert.match(aiAccounts, /a\.equipped\.cosmetics=a\.equipped\.cosmetics\|\|\{\}/);
});

test('new accounts are seeded with character-specific initial outfits and test-server character ownership', () => {
  assert.match(seedMigration, /private\.create_soul_hunt_player_account/);
  assert.match(seedMigration, /owned_cosmetics,equipped_cosmetics/);
  assert.match(seedMigration, /array\['itako','gambler','doctor'/);
  assert.match(seedMigration, /array\['flab','ivy','marie','idora','nurse'\]/);
});

test('player cipher and match rewards refresh the daily cosmetics wallet', () => {
  assert.match(survivor, /amount:type==='cipher'\?25:type==='match'\?60/);
  assert.match(survivor, /window\.SoulHuntCosmetics\?\.refresh/);
  assert.match(cosmetics, /daily_clue_earned/);
  assert.match(cosmetics, /daily_shards_earned/);
});

test('cosmetics screen remains responsive on mobile-sized layouts', () => {
  assert.match(css, /@media\(max-width:650px\)/);
  assert.match(css, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test('test-server character ownership constraints include Knight and Nurse for cosmetic equipment', () => {
  assert.match(characterMigration, /'knight'/);
  assert.match(characterMigration, /'nurse'/);
  assert.match(characterMigration, /owned_hunter_characters_check/);
  assert.match(characterMigration, /equip_soul_hunt_survivor_character/);
});

test('outfit display preserves the original character artwork and does not draw facial features', () => {
  assert.doesNotMatch(cosmetics, /function outfitSvg\s*\(/);
  assert.doesNotMatch(cosmetics, /ctx\.drawImage\(sprite\.img/);
  assert.match(cosmetics, /SoulHuntOutfitRenderer\.draw\(ctx,outfit,px,py,zoom\)/);
  assert.match(cosmetics, /sh-cosmetic-rarity/);
  assert.match(cosmetics, /drawMannequin/);
  assert.match(characterOutfitMigration, /soul_hunt_outfit_character_required/);
  assert.match(characterOutfitMigration, /soul_hunt_one_default_outfit_per_character/);
});

test('restored outfit rendering keeps the original character sprite and rarity metadata', async () => {
  assert.match(cosmetics, /SoulHuntOutfitRenderer\.draw\(ctx,outfit,px,py,zoom\)/);
  assert.doesNotMatch(cosmetics, /ctx\.drawImage\(sprite\.img/);
  assert.doesNotMatch(cosmetics, /function outfitSvg\s*\(/);
  assert.match(cosmetics, /item\.rarity\|\|'R'/);
  const rarityMigration = await readFile(new URL('../supabase/migrations/20261226180000_soul_hunt_cosmetic_rarity.sql', import.meta.url), 'utf8');
  assert.match(rarityMigration, /check \(rarity in \('R','SR','SSR','UR'\)\)/);
  assert.match(rarityMigration, /when slot='outfit' and price_shards=120 then 'R'/);
  assert.match(rarityMigration, /'rarity',c\.rarity/);
});

test('visible rarity outfits use a shared faceless renderer and define SR SSR UR designs for all characters', () => {
  assert.match(index, /outfit-renderer\\.js\\?v=20261226-rarity-outfits-1/);
  assert.match(outfitRenderer, /window\\.SoulHuntOutfitRenderer/);
  assert.match(outfitRenderer, /function drawMannequin/);
  assert.doesNotMatch(outfitRenderer, /fillText|strokeText/);
  for (const tier of ['SR','SSR','UR']) assert.ok(visibleOutfits.includes("'"+tier+"'"));
  for (const id of ['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight','flab','ivy','marie','idora','nurse']) assert.ok(visibleOutfits.includes("'"+id+"'"));
});

test('visible rarity outfits use a shared faceless renderer and define SR SSR UR designs for all characters', () => {
  assert.match(index, /outfit-renderer\.js\?v=20261226-rarity-outfits-1/);
  assert.match(outfitRenderer, /window\.SoulHuntOutfitRenderer/);
  assert.match(outfitRenderer, /function drawMannequin/);
  assert.doesNotMatch(outfitRenderer, /fillText|strokeText/);
  for (const tier of ['SR','SSR','UR']) assert.ok(visibleOutfits.includes("'"+tier+"'"));
  for (const id of ['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight','flab','ivy','marie','idora','nurse']) assert.ok(visibleOutfits.includes("'"+id+"'"));
});
