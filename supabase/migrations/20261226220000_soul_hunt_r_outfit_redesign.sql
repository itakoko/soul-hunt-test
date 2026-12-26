-- Test-server only: redesign the existing R outfit visuals while preserving initial outfits.
update private.soul_hunt_cosmetic_catalog
set style = case character_id
 when 'itako' then jsonb_build_object('color','#292744','accent','#e6d8ff','motif','moon','design','midnight-shrine')
 when 'gambler' then jsonb_build_object('color','#172d3b','accent','#e8c36f','motif','diamond','design','velvet-tailcoat')
 when 'doctor' then jsonb_build_object('color','#f0eee5','accent','#5aa59a','motif','cross','design','dawn-clinic')
 when 'mercenary' then jsonb_build_object('color','#303d3b','accent','#c49b64','motif','shield','design','shadow-guard')
 when 'traveler' then jsonb_build_object('color','#633e31','accent','#e5bb79','motif','star','design','stargazer-cloak')
 when 'helper' then jsonb_build_object('color','#1e3444','accent','#f0c56d','motif','lantern','design','night-lantern')
 when 'magician' then jsonb_build_object('color','#302044','accent','#e1c9fa','motif','star','design','violet-stage')
 when 'collector' then jsonb_build_object('color','#4a3d30','accent','#d6b17a','motif','patch','design','relic-keeper')
 when 'offense' then jsonb_build_object('color','#8d303b','accent','#f5d98b','motif','stripe','design','red-comet')
 when 'farmer' then jsonb_build_object('color','#35452c','accent','#d8b66f','motif','leaf','design','black-earth')
 when 'dopagagi' then jsonb_build_object('color','#123e58','accent','#8ceafa','motif','wave','design','overcurrent')
 when 'knight' then jsonb_build_object('color','#34445f','accent','#e8d7a7','motif','shield','design','silver-vanguard')
 when 'flab' then jsonb_build_object('color','#54283e','accent','#f2c4a5','motif','diamond','design','masquerade')
 when 'ivy' then jsonb_build_object('color','#243d2c','accent','#c5df99','motif','leaf','design','abyss-vine')
 when 'marie' then jsonb_build_object('color','#56334f','accent','#f1d4df','motif','star','design','rose-court')
 when 'idora' then jsonb_build_object('color','#2d2855','accent','#d8d0ff','motif','moon','design','dream-ritual')
 when 'nurse' then jsonb_build_object('color','#3c7188','accent','#e8f6fa','motif','cross','design','moon-white')
 else style end
where slot='outfit' and is_default=false and rarity='R';

-- Keep every existing owned cosmetic and add all R outfits on the test server.
update public.soul_hunt_player_accounts p
set owned_cosmetics = (
  select coalesce(jsonb_agg(to_jsonb(v.id) order by v.id),'[]'::jsonb)
  from (
    select distinct value as id
    from (
      select jsonb_array_elements_text(coalesce(p.owned_cosmetics,'[]'::jsonb)) as value
      union all
      select c.id from private.soul_hunt_cosmetic_catalog c where c.slot='outfit' and c.rarity='R'
    ) all_items
  ) v
)
where exists (select 1 from private.soul_hunt_cosmetic_catalog c where c.slot='outfit' and c.rarity='R');