-- Make every non-Itako R outfit visibly distinct while preserving the original garment silhouette.
-- Itako's approved blue hakama palette is intentionally left unchanged.
with r_palette(character_id,color,accent) as (
 values
 ('gambler','#7b2948','#f0c66f'),
 ('doctor','#287b78','#e8f4ed'),
 ('mercenary','#35465b','#d6b77b'),
 ('traveler','#245b7a','#e7c47b'),
 ('helper','#8b5a32','#f3d28a'),
 ('magician','#49306f','#e7c5ff'),
 ('collector','#315f50','#d9c18b'),
 ('offense','#315b78','#f0d17a'),
 ('farmer','#405d31','#e5c68b'),
 ('dopagagi','#126d86','#a9f1f4'),
 ('knight','#344d78','#f0d28a'),
 ('flab','#793b55','#f4c5a8'),
 ('ivy','#2f6849','#d4e8a6'),
 ('marie','#ad4779','#f6d9e9'),
 ('idora','#45366f','#e5d8ff'),
 ('nurse','#36758d','#e7f4f8')
)
update private.soul_hunt_cosmetic_catalog c
set style=coalesce(c.style,'{}'::jsonb)||jsonb_build_object('color',p.color,'accent',p.accent)
from r_palette p
where c.slot='outfit' and c.is_default=false and c.character_id=p.character_id;
