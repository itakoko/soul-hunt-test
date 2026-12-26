-- Test-server-only rarity outfit catalog: 3 visibly distinct tiers for every character.
alter table private.soul_hunt_cosmetic_catalog
  add column if not exists rarity text not null default 'R';

alter table private.soul_hunt_cosmetic_catalog
  drop constraint if exists soul_hunt_cosmetic_catalog_rarity_check;
alter table private.soul_hunt_cosmetic_catalog
  add constraint soul_hunt_cosmetic_catalog_rarity_check
  check (rarity in ('R','SR','SSR','UR'));

with designs(character_id,sr_name,ssr_name,ur_name,sr_color,ssr_color,ur_color,accent,motif) as (
 values
 ('itako','薄霧の巫装','星詠みの神楽衣','月蝕の大祭衣','#8b78b8','#51427d','#34264f','#f0dcae','rune'),
 ('gambler','夜会の勝負服','紅蓮の賭博紳士','運命を操る大公','#4e8494','#283d52','#34253f','#f2d17d','diamond'),
 ('doctor','白百合の診療服','夜明けの医療礼装','聖灯の白衣聖女','#9ab7ad','#6f9a91','#d9e8dc','#f4e8c9','cross'),
 ('mercenary','灰狼の戦装','黒鋼の傭兵服','不落の守護騎士','#687b8b','#394b5d','#263342','#d8bd8c','shield'),
 ('traveler','風渡りの旅装','星砂の巡礼衣','天穹を渡る旅人','#b88a61','#786044','#44334c','#efd39a','star'),
 ('helper','灯火の作業服','深森の灯守装','千夜を照らす守灯','#65848a','#3c6269','#263f4c','#f0c477','wave'),
 ('magician','星屑の舞台服','幻夜の奇術礼装','終幕の大魔術師','#9271a8','#5e437b','#39284e','#f0d28a','star'),
 ('collector','古書庫の外套','黄金蒐集家の礼服','時を集める大収蔵家','#9b8067','#67513f','#423346','#e8c995','dots'),
 ('offense','疾風の競技服','雷鳴のアスリート','栄光のチャンピオン','#b76a5c','#8b3f43','#49344a','#f3d68c','wave'),
 ('farmer','豊穣の作業着','黒土の森番装','深根の大地守','#82945e','#536d48','#34483c','#e6d39a','leaf'),
 ('dopagagi','電光のストリート服','蒼雷の技術装','極光のオーバードライブ','#4b91a0','#326b83','#243e5c','#b9e9f2','rune'),
 ('knight','銀糸の近衛服','白銀の王城騎士','暁光の聖騎士','#8393ad','#52617d','#343e5d','#f0d9a2','shield'),
 ('flab','祝祭の道化服','深紅の仮面衣装','終演の幻影道化師','#b27b66','#7e4b54','#49334b','#f2d3a3','diamond'),
 ('ivy','蔦葉の深緑衣','深淵の花冠装','万象を覆う古代樹','#789064','#4d654d','#30483d','#c9dda0','leaf'),
 ('marie','薔薇色の宮廷服','月華の王妃礼装','永遠の白薔薇女王','#b487b1','#805d91','#49345f','#f6dfed','star'),
 ('idora','夢霞の祭衣','深夢の巫女装束','彼方の夢幻女神','#8275b5','#574a8c','#352b61','#e0d7ff','rune'),
 ('nurse','月白の看護服','蒼月の救護礼装','黎明の聖療看護師','#8eafbf','#547d91','#344f68','#e8f5fa','cross')
),
tiers as (
 select d.character_id,v.rarity,v.outfit_name,v.color,v.price,v.icon
 from designs d
 cross join lateral (values
  ('SR',d.sr_name,d.sr_color,160,'✦'),
  ('SSR',d.ssr_name,d.ssr_color,240,'✧'),
  ('UR',d.ur_name,d.ur_color,360,'♛')
 ) v(rarity,outfit_name,color,price,icon)
)
insert into private.soul_hunt_cosmetic_catalog(id,slot,character_id,name,icon,price_shards,style,is_default,rarity)
select 'outfit_'||lower(t.rarity)||'_'||t.character_id,'outfit',t.character_id,t.outfit_name,t.icon,t.price,
       jsonb_build_object('color',t.color,'accent',d.accent,'motif',d.motif,'silhouette',lower(t.rarity)),
       false,t.rarity
from tiers t join designs d using(character_id)
on conflict(id) do update set
 name=excluded.name,icon=excluded.icon,price_shards=excluded.price_shards,
 style=excluded.style,rarity=excluded.rarity;

-- Test environment only: grant every catalog outfit to existing test accounts.
update public.soul_hunt_player_accounts p
set owned_cosmetics=(
  select coalesce(jsonb_agg(to_jsonb(c.id) order by c.id),'[]'::jsonb)
  from private.soul_hunt_cosmetic_catalog c
),updated_at=now();
