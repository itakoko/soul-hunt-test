-- Use exact topic/member matches for private per-user input channels; avoid unsafe UUID casts.
drop policy if exists sh_multiplayer_input_select on realtime.messages;
create policy sh_multiplayer_input_select on realtime.messages
for select to authenticated
using (
  topic like 'sh-input-%' and exists(
    select 1
    from public.sh_match_members m
    left join public.sh_match_game_sessions s on s.room_id=m.room_id
    where m.team='survivor'
      and topic='sh-input-'||m.room_id::text||'-'||m.user_id::text
      and (m.user_id=auth.uid() or s.authority_user_id=auth.uid())
  )
);
drop policy if exists sh_multiplayer_input_insert on realtime.messages;
create policy sh_multiplayer_input_insert on realtime.messages
for insert to authenticated
with check (
  topic like 'sh-input-%' and exists(
    select 1 from public.sh_match_members m
    where m.team='survivor' and m.user_id=auth.uid()
      and topic='sh-input-'||m.room_id::text||'-'||auth.uid()::text
  )
);
