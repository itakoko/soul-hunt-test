-- Preserve AI survivor character picks after an AI has accepted a request.
-- sh_match_pick calls sh_rebalance_ai_survivors whenever the human changes their pick.
-- The previous implementation rerolled every AI row, including ready/accepted rows.
create or replace function sh_private.sh_rebalance_ai_survivors(p_room uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  ai record;
  used text[]:=array[]::text[];
  cid text;
begin
  -- Keep human picks and already-confirmed AI picks fixed for this room.
  select coalesce(array_agg(character_id) filter(where character_id is not null),array[]::text[])
    into used
  from (
    select character_id
    from public.sh_match_members
    where room_id=p_room and team='survivor'
    union all
    select character_id
    from public.sh_match_ai_members
    where room_id=p_room and team='survivor' and ready=true
  ) confirmed;

  -- Only unconfirmed AI rows may be balanced/reselected.
  for ai in
    select ai_account_id,slot
    from public.sh_match_ai_members
    where room_id=p_room and team='survivor' and ready=false
    order by slot
  loop
    cid:=sh_private.sh_ai_choose_character(ai.ai_account_id,'survivor',used);
    update public.sh_match_ai_members
      set character_id=cid
    where room_id=p_room and ai_account_id=ai.ai_account_id and ready=false;
    used:=array_append(used,cid);
  end loop;
end
$$;

revoke all on function sh_private.sh_rebalance_ai_survivors(uuid)
  from public,anon,authenticated;
