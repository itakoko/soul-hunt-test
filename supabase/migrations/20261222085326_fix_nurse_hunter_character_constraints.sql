-- Ensure Nurse can be stored as an owned/equipped hunter.
-- The purchase RPC allow-list is installed by the preceding Nurse purchase migration.

alter table public.soul_hunt_player_accounts
  drop constraint if exists soul_hunt_player_accounts_owned_hunter_characters_check,
  add constraint soul_hunt_player_accounts_owned_hunter_characters_check
    check (owned_hunter_characters <@ array['flab','ivy','idora','marie','nurse']::text[]),
  drop constraint if exists soul_hunt_player_accounts_equipped_hunter_character_check,
  add constraint soul_hunt_player_accounts_equipped_hunter_character_check
    check (
      equipped_hunter_character = any(owned_hunter_characters)
      and equipped_hunter_character = any(array['flab','ivy','idora','marie','nurse']::text[])
    );
