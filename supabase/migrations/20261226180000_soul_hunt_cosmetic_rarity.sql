-- Cosmetic rarity metadata and server state exposure.
alter table private.soul_hunt_cosmetic_catalog
  add column if not exists rarity text not null default 'R';

alter table private.soul_hunt_cosmetic_catalog
  drop constraint if exists soul_hunt_cosmetic_catalog_rarity_check;
alter table private.soul_hunt_cosmetic_catalog
  add constraint soul_hunt_cosmetic_catalog_rarity_check
  check (rarity in ('R','SR','SSR','UR'));

-- All 120-shard outfits are R. Higher-priced accessories use higher tiers.
update private.soul_hunt_cosmetic_catalog
set rarity = case
  when slot='outfit' and price_shards=120 then 'R'
  when price_shards>=250 then 'UR'
  when price_shards>=180 then 'SSR'
  when price_shards>=100 then 'SR'
  else 'R'
end;

create or replace function private.get_soul_hunt_cosmetics_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  a public.soul_hunt_player_accounts%rowtype;
  catalog jsonb;
  daily_clues integer;
  daily_shards integer;
  day_start timestamptz := (date_trunc('day', timezone('Asia/Tokyo', now())) at time zone 'Asia/Tokyo');
begin
  if uid is null then raise exception 'authentication required'; end if;
  select * into a from public.soul_hunt_player_accounts where user_id=uid;
  if a.user_id is null then raise exception 'player account not initialized'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'slot',c.slot,'character_id',c.character_id,'name',c.name,'icon',c.icon,
    'price_shards',c.price_shards,'rarity',c.rarity,'style',c.style,'is_default',c.is_default
  ) order by c.slot,c.price_shards,c.name),'[]'::jsonb)
  into catalog from private.soul_hunt_cosmetic_catalog c;
  select coalesce(sum(e.amount),0),coalesce(sum(e.shard_amount),0)
  into daily_clues,daily_shards from private.soul_hunt_clue_events e
  where e.user_id=uid and e.created_at>=day_start;
  return jsonb_build_object(
    'clue_fragments',a.clue_fragments,'shards',a.shards,
    'owned_survivor_characters',to_jsonb(a.owned_survivor_characters),
    'owned_hunter_characters',to_jsonb(a.owned_hunter_characters),
    'equipped_survivor_character',a.equipped_survivor_character,
    'equipped_hunter_character',a.equipped_hunter_character,
    'owned_cosmetics',a.owned_cosmetics,'equipped_cosmetics',a.equipped_cosmetics,
    'catalog',catalog,'daily_clue_earned',daily_clues,'daily_clue_limit',1200,
    'daily_shards_earned',daily_shards,'daily_shards_limit',300
  );
end;
$$;
revoke all on function private.get_soul_hunt_cosmetics_state() from public, anon;
grant execute on function private.get_soul_hunt_cosmetics_state() to authenticated;

create or replace function public.get_soul_hunt_cosmetics_state()
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.get_soul_hunt_cosmetics_state(); $$;
revoke all on function public.get_soul_hunt_cosmetics_state() from public, anon;
grant execute on function public.get_soul_hunt_cosmetics_state() to authenticated;


-- Test project only: grant every catalog item to every player, including new accounts.
create or replace function private.create_soul_hunt_player_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  all_owned jsonb;
  default_equipped jsonb;
begin
  select
    coalesce(jsonb_agg(to_jsonb(c.id) order by c.id),'[]'::jsonb),
    coalesce(jsonb_object_agg(c.character_id,jsonb_build_object('outfit',c.id))
      filter (where c.slot='outfit' and c.is_default),'{}'::jsonb)
  into all_owned,default_equipped
  from private.soul_hunt_cosmetic_catalog c;

  insert into public.soul_hunt_player_accounts(
    user_id,owned_survivor_characters,owned_hunter_characters,
    owned_cosmetics,equipped_cosmetics
  ) values (
    new.id,
    array['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight']::text[],
    array['flab','ivy','marie','idora','nurse']::text[],
    all_owned,default_equipped
  )
  on conflict(user_id) do update
    set owned_cosmetics=excluded.owned_cosmetics,
        updated_at=now();
  return new;
end;
$$;
revoke all on function private.create_soul_hunt_player_account() from public, anon, authenticated;

-- Existing test accounts receive the complete catalog as well.
update public.soul_hunt_player_accounts p
set owned_cosmetics=(
  select coalesce(jsonb_agg(to_jsonb(c.id) order by c.id),'[]'::jsonb)
  from private.soul_hunt_cosmetic_catalog c
), updated_at=now();
