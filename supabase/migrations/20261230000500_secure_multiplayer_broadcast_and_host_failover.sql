-- Restrict authoritative state broadcast to the designated simulation host.
drop policy if exists sh_multiplayer_room_broadcast_insert on realtime.messages;
create policy sh_multiplayer_room_broadcast_insert on realtime.messages
for insert to authenticated
with check (
  topic like 'sh-game-%' and exists(
    select 1 from public.sh_match_game_sessions s
    where s.room_id::text=substring(topic from 9) and s.authority_user_id=auth.uid()
  )
);
drop policy if exists sh_multiplayer_room_broadcast_select on realtime.messages;
create policy sh_multiplayer_room_broadcast_select on realtime.messages
for select to authenticated
using (
  topic like 'sh-game-%' and exists(
    select 1 from public.sh_match_members m
    where m.room_id::text=substring(topic from 9) and m.user_id=auth.uid()
  )
);

create policy sh_multiplayer_input_select on realtime.messages
for select to authenticated
using (
  topic like 'sh-input-%' and (
    substring(topic from 47)::uuid=auth.uid()
    or exists(select 1 from public.sh_match_game_sessions s
      where s.room_id::text=substring(topic from 10 for 36)
        and s.authority_user_id=auth.uid())
  )
);
create policy sh_multiplayer_input_insert on realtime.messages
for insert to authenticated
with check (
  topic like 'sh-input-%'
  and substring(topic from 47)::uuid=auth.uid()
  and exists(select 1 from public.sh_match_members m
    where m.room_id::text=substring(topic from 10 for 36)
      and m.user_id=auth.uid() and m.team='survivor')
);

create or replace function public.sh_match_game_ping(p_room uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  s public.sh_match_game_sessions%rowtype;
  next_authority uuid;
begin
  if me is null or not exists(select 1 from public.sh_match_members where room_id=p_room and user_id=me) then
    raise exception '試合メンバーではありません';
  end if;
  update public.sh_match_members set last_seen_at=now() where room_id=p_room and user_id=me;
  select * into s from public.sh_match_game_sessions where room_id=p_room for update;
  if not found then raise exception '試合同期セッションがありません'; end if;
  if s.authority_user_id=me then
    update public.sh_match_game_sessions set authority_last_seen_at=now(),updated_at=now()
      where room_id=p_room;
  elsif s.authority_last_seen_at < now()-interval '12 seconds' then
    select m.user_id into next_authority
      from public.sh_match_members m
      where m.room_id=p_room and m.user_id<>s.authority_user_id
        and m.last_seen_at>now()-interval '10 seconds'
      order by m.last_seen_at desc,m.team,m.slot limit 1;
    if next_authority is not null then
      update public.sh_match_game_sessions set authority_user_id=next_authority,
        authority_last_seen_at=now(),updated_at=now()
        where room_id=p_room returning * into s;
      update public.sh_match_rooms set host_id=next_authority,revision=revision+1,updated_at=now()
        where id=p_room;
    end if;
  end if;
  select * into s from public.sh_match_game_sessions where room_id=p_room;
  return jsonb_build_object('authority_user_id',s.authority_user_id,'sequence',s.sequence,
    'game_state',s.game_state,'authority_last_seen_at',s.authority_last_seen_at);
end
$$;
revoke all on function public.sh_match_game_ping(uuid) from public,anon;
grant execute on function public.sh_match_game_ping(uuid) to authenticated;
