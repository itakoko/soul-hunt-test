import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const nurse = readFileSync(new URL('../nurse.js', import.meta.url), 'utf8');
const hunterShop = readFileSync(new URL('../hunter-characters-v1.js', import.meta.url), 'utf8');
const purchaseMigration = readFileSync(new URL('../supabase/migrations/20261221165353_add_nurse_hunter_purchase_support.sql', import.meta.url), 'utf8');
const constraintMigration = readFileSync(new URL('../supabase/migrations/20261222085326_fix_nurse_hunter_character_constraints.sql', import.meta.url), 'utf8');

test('Nurse is accepted by the reliable hunter launch handler', () => {
  assert.match(html, /if\(!\['flab','ivy','marie','idora','nurse'\]\.includes\(id\)\)return;/);
});

test('Nurse appears in the encyclopedia roster with parameter details', () => {
  assert.match(html, /chars\.push\(\{type:'hunter',name:'✚ ナース'/);
  assert.match(html, /if\(c\.name==='✚ ナース'\)\{stats\.push/);
  assert.match(html, /Soul Hunt encyclopedia entry render failed/);
});

test('Nurse runtime is loaded and registered for hunter actions', () => {
  assert.ok(html.includes('<script src="./nurse.js?v=20261222-9"></script>'));
  assert.match(nurse, /runtime\.register\('hunter',ID,'update'/);
  assert.match(nurse, /runtime\.registerControl\('hunter',ID,'nurseBlinkStart'/);
});

test('Nurse keeps its own match silhouette instead of the Flaballow placeholder', () => {
  assert.match(html, /hunterVisual!=='marie'&&hunterVisual!=='nurse'/);
  assert.match(nurse, /drawNurse\(overlayCtx,hp\.x,hp\.y/);
});

test('Nurse exposes its normal attack and skill controls to the human hunter', () => {
  assert.match(nurse, /registerControl\('hunter',ID,'hAttack'/);
  assert.match(nurse, /const visible=humanNow&&unlocked/);
  assert.match(html, /if\(nurseMatch\)/);
});

test('All hunter character artwork uses fixed front-facing presentation; Nurse does not rotate with movement', () => {
  assert.match(nurse, /drawNurse\(overlayCtx,hp\.x,hp\.y,cam\.zoom,0\)/);
  assert.doesNotMatch(nurse, /drawNurse\(overlayCtx,hp\.x,hp\.y,cam\.zoom,Math\.atan2/);
  assert.match(html, /hunterVisual!=='marie'&&hunterVisual!=='nurse'/);
  assert.match(html, /hunterVisual==='ivy'\?drawIvyStanding:drawFlabStanding/);
});

test('Final human Nurse launch guard reasserts Nurse identity after legacy start wrappers', () => {
  assert.match(html, /soul-hunt-nurse-human-launch-guard-v1/);
  assert.match(html, /hunterVisual='nurse';HN\.type='nurse'/);
  assert.match(html, /runtime\.activate\('hunter','nurse'\)/);
  assert.match(html, /__SH_NURSE_REFRESH_CONTROLS/);
});

test('Nurse world artwork is layered above the game canvas', () => {
  assert.match(nurse, /zIndex:'7',pointerEvents:'none'/);
});

test('Nurse blink captures touch input until release and displays charge progress', () => {
  assert.match(nurse, /btn\.setPointerCapture\(e\.pointerId\)/);
  assert.match(nurse, /lostpointercapture/);
  assert.match(nurse, /ブリンク チャージ '\+Math\.round\(ratio\*100\)\+'%'/);
  assert.match(nurse, /fillRect\(bx,by,barW\*ratio,barH\)/);
});

test('Nurse AI blink chooses a target-distance charge instead of always full charge', () => {
  assert.match(nurse, /const wanted=clamp\(\(d\/blinkRange\(\)-\.35\)\/\.65,0,1\)/);
  assert.match(nurse, /n.aiBlinkCharging=true/);
});

test('Nurse AI prioritizes blink during medium-range chase before using the ampoule', () => {
  const blinkAt = nurse.indexOf("d>150&&d<blinkRange()");
  const ampuleAt = nurse.indexOf("d<=256){fireAmpule(dx,dy)");
  assert.ok(blinkAt >= 0 && ampuleAt > blinkAt);
});

test('Nurse blink uses button-local pointer capture without global release interception', () => {
  const endBlink = nurse.slice(nurse.indexOf('const endBlink=e=>'), nurse.indexOf("btn.addEventListener('pointerdown',startBlink)"));
  assert.ok(endBlink.indexOf('if(!q||!q.blinkCharging)return;') < endBlink.indexOf('if(e)e.preventDefault();'));
  assert.ok(endBlink.indexOf('btn.dataset.blinkPointer') < endBlink.indexOf('if(e)e.preventDefault();'));
  for (const fragment of [
    "btn.setPointerCapture(e.pointerId)",
    "btn.addEventListener('pointerup',endBlink)",
    "btn.addEventListener('lostpointercapture'",
    "id='nurseBlinkGauge'"
  ]) assert.ok(nurse.includes(fragment), 'missing ' + fragment);
  for (const fragment of [
    "root.addEventListener('pointerup',endBlink",
    "root.addEventListener('touchend',endBlink",
    "btn.addEventListener('touchstart',startBlink"
  ]) assert.ok(!nurse.includes(fragment), 'unexpected global or duplicate handler ' + fragment);
});

test('Nurse does not install document-wide observers, timers, or shared vault/attack replacements', () => {
  for (const fragment of [
    'new MutationObserver',
    'setInterval(',
    'root.updateVaulting=',
    'root.updateHunterAttack=',
    'root.updateSoulHuntPalletVaulting='
  ]) assert.ok(!nurse.includes(fragment), 'unexpected shared hook ' + fragment);
  assert.ok(nurse.includes("b.state()!=='play'||b.hunterId()!==ID"));
});
test('Nurse AI charges blink over update frames before firing', () => {
  assert.match(nurse, /if\(n\.aiBlinkCharging\)/);
  assert.match(nurse, /n\.aiBlinkCharge\+dt/);
  assert.match(nurse, /n\.aiBlinkNeed\/1\.2/);
});

test('Nurse is free and unlocked in the test server shop while production price remains 4,508', () => {
  assert.match(hunterShop, /const PRICE=4508/);
  assert.match(hunterShop, /const owns=id=>TEST_SERVER\|\|/);
  assert.match(hunterShop, /if\(TEST_SERVER\)account\.owned=\[\.\.\.new Set\(\[\.\.\.account\.owned,ID,MARIE,NURSE\]\)\]/);
  assert.match(hunterShop, /if\(TEST_SERVER\)\{if\(!ready\|\|loading\|\|!owns\(id\)\)return;account\.equipped=id/);
});

test('Nurse purchase RPC is limited to authenticated account and uses the established 4,508 price', () => {
  assert.match(purchaseMigration, /p_character_id not in \('idora','marie','nurse'\)/);
  assert.match(purchaseMigration, /clue_fragments = clue_fragments - 4508/);
  assert.match(purchaseMigration, /set search_path to ''/);
  assert.match(purchaseMigration, /revoke all on function public\.buy_soul_hunt_hunter_character\(text\) from public, anon/);
  assert.match(purchaseMigration, /grant execute on function public\.buy_soul_hunt_hunter_character\(text\) to authenticated/);
});

test('Nurse ownership constraints include Nurse for both owned and equipped hunter IDs', () => {
  assert.match(constraintMigration, /owned_hunter_characters <@ array\['flab','ivy','idora','marie','nurse'\]/);
  assert.match(constraintMigration, /equipped_hunter_character = any\(array\['flab','ivy','idora','marie','nurse'\]/);
});
