import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as readAIFile } from 'node:fs';
const aiAccounts=readAIFile(new URL('../ai-accounts.js', import.meta.url), 'utf8');
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const survivorSource = readFileSync(new URL('../survivor-characters-v1.js', import.meta.url), 'utf8');
const farmerMigration = readFileSync(new URL('../supabase/migrations/20261218000000_soul_hunt_farmer_survivor.sql', import.meta.url), 'utf8');

test('survivor and hunter movement are gently rebalanced through shared constants', () => {
  assert.match(source, /survivor:\{baseMove:116,/);
  assert.match(source, /hunter:\{baseMove:145,boostMove:184,/);
  assert.match(source, /let base=\(S\.eq==='走者'&&S\.cd>0\?165:window\.SOUL_HUNT_BALANCE\.survivor\.baseMove\)/);
  assert.match(source, /let speed=window\.SOUL_HUNT_BALANCE\.survivor\.baseMove/);
  assert.match(source, /const hunterBalance=window\.SOUL_HUNT_BALANCE\.hunter;const speed=HN\.fourActive\?hunterBalance\.boostMove/);
});

test('survivor win-rate rebalance uses 53-second ciphers and requested hunter speeds', () => {
  assert.match(source, /survivor:\{baseMove:116,decodeBaseSeconds:53,/);
  assert.match(source, /hunter:\{baseMove:145,boostMove:184,/);
  const idora = readFileSync(new URL('../idora.js', import.meta.url), 'utf8');
  assert.match(idora, /bodySpeed: 230,/);
  assert.match(idora, /followerSpeed: 140,/);
});

test('weak repeated small-loop positions are removed while additional pallets remain', () => {
  assert.doesNotMatch(source, /追加チェイスポジションA|追加チェイスポジションB/);
  assert.doesNotMatch(source, /\{x:990,y:680,w:90,h:44\}|\{x:570,y:1120,w:90,h:44\}/);
  assert.match(source, /\{x:1040,y:900,w:140,h:24\}/);
  assert.match(source, /\{x:520,y:1450,w:140,h:24\}/);
  assert.match(source, /\{x:2240,y:1180,w:24,h:140\}/);
});

test('AI survivors and player survivors can reuse windows and dropped pallets without a cooldown', () => {
  assert.doesNotMatch(source, /aiObstacleUseAllowed|_shRecentVaults|now-q\\.at<28000/);
  assert.match(source, /function windowVaultInfo\(v\)/);
  assert.match(source, /function nearestDownPallet\(actor\)/);
});

test('AI healing excludes teammates currently in an active chase', () => {
  assert.match(source, /const isBeingChased=t=>!!t&&\(Number\(t\._hitFleeTimer\)>0\|\|\(d\(t,HN\)<300&&\(HN\.attack>0\|\|HN\.attackRecovery>0\|\|t\.ai\?\.mode==='flee'\)\)\)/);
  assert.match(source, /!isBeingChased\(t\)/);
});

test('AI hunter begins breaking a nearby dropped pallet', () => {
  assert.match(source, /AI hunter prioritizes a nearby dropped pallet over circling it/);
  assert.match(source, /b\.breaking=true;b\.breakElapsed=0;HN\.palletBreaking=b/);
});

test('vaulting survivors receive a slightly more forgiving attack hitbox', () => {
  assert.match(source, /const range=hunterNormalAttackRange\(\)\+\(vaulting\?26:0\)/);
  assert.match(source, /const angle=hunterAttackHalfAngle\(\)\+\(vaulting\?Math\.PI\/18:0\)/);
  assert.match(source, /hunterNormalAttackRange\(\)\+24\+\(vaulting\?24:0\)/);
  assert.match(source, /const forgivingAngle=hunterAttackHalfAngle\(\)\+Math\.PI\/18\+\(vaulting\?Math\.PI\/12:0\)/);
});

test('hunter attacks recheck a target at impact and can terror-hit either vault type', () => {
  assert.match(source, /攻撃開始時に対象がいなくても、振り終わりまでに窓・板を乗り越えた相手を再判定/);
  assert.match(source, /if\(!a\.targetId\)\{/);
  assert.match(source, /target\.vaulting=null;target\.palletVaulting=null;/);
  assert.match(source, /wasVaulting\|\|wasPalletVaulting/);
  assert.match(source, /窓・板の乗り越え中に攻撃が命中/);
});

test('the update log describes the survivor chase rebalance', () => {
  assert.match(source, /サバイバー側チェイス調整/);
  assert.match(source, /同じ場所の再使用制限は設けない/);
});


test('Farmer Silas Hale is registered with isolated state and staged thorn-seed mechanics', () => {
  assert.match(survivorSource, /farmer:\{name:'農家（サイラス・ヘイル）'/);
  assert.match(survivorSource, /ALL_IDS=\[[^\]]*'farmer'/);
  assert.match(survivorSource, /FARMER_VINE_RADIUS=105,FARMER_SENSOR_RADIUS=360/);
  assert.match(survivorSource, /function farmerVineStage\(q,now\).*elapsed>=20\?2:elapsed>=8\?1:0/);
  assert.match(survivorSource, /v\.shFarmerCharges=3/);
  assert.match(survivorSource, /v\.shFarmerCooldown=10/);
  assert.match(survivorSource, /v\.shFarmerRecharge=30/);
  assert.match(survivorSource, /function installFarmerFieldDrawing\(\)/);
  assert.match(survivorSource, /x\.translate\(W\/2,H\/2\);x\.scale\(cs\.zoom,cs\.zoom\)/);
  assert.match(survivorSource, /HN\.shFarmerSlowUntil=performance\.now\(\)\+1200/);
  assert.match(survivorSource, /window\.__shFarmerNoiseUntil=performance\.now\(\)\+1500/);
  assert.match(survivorSource, /multiplier\*=\.90/);
  assert.match(source, /const survivorIds=\[[^\]]*'farmer'(?:,'dopagagi')?(?:,'knight')?(?:,'prisoner')?\]/);
  assert.match(farmerMigration, /'offense','farmer'/);
  assert.match(farmerMigration, /sync_soul_hunt_ai_farmer_purchase/);
  assert.match(farmerMigration, /buy_soul_hunt_survivor_character/);
});

test('AI survivor decision logic reacts earlier to hunter pressure and spreads cipher assignments', () => {
  assert.match(source, /threat&&\(threatDistance<260\|\|\(HN\.attack>0&&threatDistance<420\)\)&&!rescueCommit/);
  assert.match(source, /assignmentPenalty=assigned\?260:0/);
  assert.match(source, /const risk=Math\.max\(0,500-d\(z,hunter\)\)\*caution\*\.42/);
});

test('Dopagagi AI uses decoding boosts by progress and safety instead of random chance', () => {
  assert.match(survivorSource, /hunterDistance>330&&progress<92/);
  assert.match(survivorSource, /hunterDistance<430\|\|progress<72\|\|progress>=98/);
  assert.doesNotMatch(survivorSource, /Math\.random\(\)<Math\.min\(\.08/);
});

test('Doctor AI uses its heal deterministically when injured and safely away from the hunter', () => {
  assert.match(survivorSource, /ctx\.bodyDist>430&&!ctx\.threat/);
  assert.doesNotMatch(survivorSource, /Math\.random\(\)<ctx\.dt\*\(\.18\+skillUse\*\.34\)/);
});

test('Dopagaki AI uses Soul Peek while in soul form and finds a cipher target for the main AI actor', () => {
  assert.match(source, /if\(typeof allyUseSpiritSkillFor==='function'\)allyUseSpiritSkillFor\(S,/);
  assert.match(source, /if\(typeof allyUseSpiritSkillFor==='function'\)allyUseSpiritSkillFor\(A,/);
  assert.match(survivorSource, /v\.ai\?\.decodeTarget\|\|v\.decodeTarget\|\|cps\.filter\(q=>!q\.done\)/);
});

test('main AI survivor does not abandon all objectives solely because it is injured at a safe distance', () => {
  assert.match(source, /const danger=near<fleeRange\|\|HN\.attack>0\|\|S\.bindTimer>0;\s*if\(danger\)/);
  assert.match(source, /\(lowHP\?70:0\)/);
});

test('team-oriented AI survivors commit to a rescue from a safer approach distance', () => {
  assert.match(source, /const rescueCommit=!!rescueTarget && d\(A,rescueTarget\)<520/);
  assert.match(source, /getRescueApproachTarget\?\.\(A,rescueTarget\)/);
  assert.match(source, /canStartRescue\?\.\(A,rescueTarget\)/);
  assert.match(source, /stationaryForRescue=a\.mode==='rescue'&&d\(A,target\)<\(Number\(window\.__shRescueStopDistance\)\|\|108\)/);
  assert.doesNotMatch(source, /teamwork>=\.82\s*&&\s*bodyDist>260/);
});


test('AI survivor accounts choose characters by account playstyle and preserve the guaranteed Knight slot', () => {
  assert.match(aiAccounts, /function chooseSurvivorCharacter\(a,used=new Set\(\)\)/);
  assert.match(aiAccounts, /function weightedCharacterChoice\(account,role,pool,used=new Set\(\),requested=null\)/);
  assert.match(aiAccounts, /chooseSurvivorCharacter\(account,usedCharacters\)/);
  assert.match(aiAccounts, /const requiredCharacter=v\?\.role==='knight'\?'knight':null/);
  assert.match(aiAccounts, /pool\.includes\(selectedCharacter\)\?selectedCharacter/);
  assert.doesNotMatch(aiAccounts, /survivorCharacterCycle/);
});

test('shared AI character identity recognizes every survivor, including all seven newer non-Dopagaki characters', () => {
  assert.match(source, /const allIds=\['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight','prisoner'\]/);
  assert.match(source, /return allIds\.includes\(role\)\?role/);
});

test('Offense AI saves its ball for a carrying-hunter rescue instead of blindly dashing at nearby hunters', () => {
  assert.match(survivorSource, /const carrying=!!\(HN\.carrying\|\|HN\.carryTarget\)/);
  assert.match(survivorSource, /carrying&&distance>52&&distance<300/);
  assert.doesNotMatch(survivorSource, /nearHunter\(v\)<250/);
});

test('Marie AI chooses survivors by reachable cipher value and avoids wasting marches on distant targets', () => {
  const marie = readFileSync(new URL('../marie-antoinette.js', import.meta.url), 'utf8');
  assert.match(marie, /function selectStrategicTarget\(origin\)/);
  assert.match(marie, /cipherDistance\*\.28/);
  assert.match(marie, /if\(d<72\|\|d>360\)continue/);
  assert.match(marie, /if\(marched\)m\.marchCd=18/);
});
