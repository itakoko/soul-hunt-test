-- Add the Prisoner to the character-specific wardrobe without changing existing outfits.
insert into private.soul_hunt_cosmetic_catalog
  (id,slot,character_id,name,icon,price_shards,style,is_default)
values
  ('default_prisoner','outfit','prisoner','囚人の初期衣装','👕',0,
   '{"color":"#c58b55","accent":"#e4c99c","motif":"circuit"}'::jsonb,true),
  ('mist_prisoner','outfit','prisoner','銅線の囚人服','⚡',120,
   '{"color":"#a66f43","accent":"#f0d39b","motif":"circuit"}'::jsonb,false)
on conflict(id) do nothing;

-- Grant the Prisoner's default outfit only to accounts that own the Prisoner.
update public.soul_hunt_player_accounts p
set owned_cosmetics = case
      when coalesce(p.owned_cosmetics,'[]'::jsonb) ? 'default_prisoner'
        then coalesce(p.owned_cosmetics,'[]'::jsonb)
      else coalesce(p.owned_cosmetics,'[]'::jsonb) || '["default_prisoner"]'::jsonb
    end,
    equipped_cosmetics = case
      when coalesce(p.equipped_cosmetics,'{}'::jsonb) ? 'prisoner'
        then p.equipped_cosmetics
      else jsonb_set(coalesce(p.equipped_cosmetics,'{}'::jsonb),
        '{prisoner}', '{"outfit":"default_prisoner"}'::jsonb, true)
    end
where 'prisoner'=any(coalesce(p.owned_survivor_characters,'{}'::text[]));

-- AI inventory already uses a shared outfit list; add the Prisoner's default
-- without removing any previously granted outfits.
update public.soul_hunt_ai_accounts a
set inventory = jsonb_set(
      coalesce(a.inventory,'{}'::jsonb),
      '{outfits}',
      case when coalesce(a.inventory->'outfits','[]'::jsonb) ? 'default_prisoner'
        then coalesce(a.inventory->'outfits','[]'::jsonb)
        else coalesce(a.inventory->'outfits','[]'::jsonb) || '["default_prisoner"]'::jsonb
      end,
      true
    );
