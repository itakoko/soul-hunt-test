alter table public.soul_hunt_player_accounts
  drop constraint if exists soul_hunt_player_accounts_owned_hunter_characters_check,
  drop constraint if exists soul_hunt_player_accounts_equipped_hunter_character_check,
  drop constraint if exists soul_hunt_player_accounts_equipped_survivor_character_check;

alter table public.soul_hunt_player_accounts
  add constraint soul_hunt_player_accounts_owned_hunter_characters_check
    check (owned_hunter_characters <@ array['flab','ivy','idora','marie','nurse']::text[]),
  add constraint soul_hunt_player_accounts_equipped_hunter_character_check
    check (equipped_hunter_character = any(owned_hunter_characters)
       and equipped_hunter_character = any(array['flab','ivy','idora','marie','nurse']::text[])),
  add constraint soul_hunt_player_accounts_equipped_survivor_character_check
    check (equipped_survivor_character = any(array['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight']::text[]));

create or replace function private.equip_soul_hunt_survivor_character(p_character_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  result_row public.soul_hunt_player_accounts%rowtype;
begin
  if uid is null then raise exception 'authentication required'; end if;
  if p_character_id not in ('itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight') then
    raise exception 'invalid survivor character';
  end if;
  update public.soul_hunt_player_accounts
  set equipped_survivor_character = p_character_id,
      updated_at = now()
  where user_id = uid
    and (p_character_id in ('itako','gambler','doctor','mercenary') or p_character_id = any(owned_survivor_characters))
  returning * into result_row;
  if not found then
    if not exists(select 1 from public.soul_hunt_player_accounts where user_id=uid) then
      raise exception 'player account not initialized';
    end if;
    raise exception 'character not owned';
  end if;
  return jsonb_build_object(
    'equipped_survivor_character', result_row.equipped_survivor_character,
    'clue_fragments', result_row.clue_fragments,
    'owned_survivor_characters', to_jsonb(result_row.owned_survivor_characters)
  );
end;
$$;
revoke all on function private.equip_soul_hunt_survivor_character(text) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.equip_soul_hunt_survivor_character(text) to authenticated;
