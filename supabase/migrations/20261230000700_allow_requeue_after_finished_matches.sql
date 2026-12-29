-- Permit users to queue again after a finished/cancelled match and reset party readiness.
create or replace function public.sh_match_queue_enter(p_team text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid(); pid uuid; leader uuid; ids uuid[]; ai_ids text[]:=array[]::text[];
  n integer; gid uuid; hunter_group uuid; survivor_ids uuid[]:=array[]::uuid[];
  survivor_ai_ids text[]:=array[]::text[]; selected_groups uuid[]:=array[]::uuid[];
  survivor_count integer:=0; room_id uuid; member_id uuid; ai_id text;
  slot_no integer:=0; grp record; party_ids uuid[]:=array[]::uuid[];
begin
  if me is null then raise exception 'ログインが必要です'; end if;
  if p_team not in('survivor','hunter') then raise exception '陣営が不正です'; end if;
  perform pg_advisory_xact_lock(hashtext('soul-hunt-multiplayer-matchmaker'));
  if exists(select 1 from public.sh_match_queue_users where user_id=me)
     or exists(select 1 from public.sh_match_members m join public.sh_match_rooms r on r.id=m.room_id where m.user_id=me and r.status in('picking','loading','playing')) then
    raise exception 'すでにマッチング中または試合参加中です';
  end if;
  select party_id into pid from public.sh_party_members where user_id=me;
  if pid is not null then
    select leader_id into leader from public.sh_parties where id=pid and status='open' for update;
    if leader is distinct from me then raise exception 'パーティリーダーがマッチングを開始してください'; end if;
    if p_team<>'survivor' then raise exception 'パーティはサバイバー側で参加してください'; end if;
    if exists(select 1 from public.sh_party_members where party_id=pid and ready=false) then
      raise exception 'パーティ全員が準備完了してから参加してください';
    end if;
    select array_agg(user_id order by joined_at),count(*) into ids,n
      from public.sh_party_members where party_id=pid;
    select coalesce(array_agg(ai_account_id order by joined_at),array[]::text[]) into ai_ids
      from public.sh_party_ai_members where party_id=pid;
    if n<1 or n+cardinality(ai_ids)>4 then raise exception 'パーティ人数が不正です'; end if;
    if exists(select 1 from public.sh_match_queue_users where user_id=any(ids))
       or exists(select 1 from public.sh_match_members m join public.sh_match_rooms r on r.id=m.room_id where m.user_id=any(ids) and r.status in('picking','loading','playing')) then
      raise exception 'パーティメンバーがすでにマッチング中です';
    end if;
  else
    ids:=array[me]; n:=1; ai_ids:=array[]::text[];
  end if;
  if p_team='hunter' and (n<>1 or cardinality(ai_ids)>0) then
    raise exception 'ハンター側はプレイヤー1人で参加してください';
  end if;
  insert into public.sh_match_queue_groups(leader_id,team,party_id,member_ids,member_count,ai_member_ids)
    values(me,p_team,pid,ids,n,ai_ids) returning id into gid;
  insert into public.sh_match_queue_users(user_id,group_id) select unnest(ids),gid;
  if pid is not null then update public.sh_parties set status='queued',updated_at=now() where id=pid; end if;

  select id into hunter_group
    from public.sh_match_queue_groups where team='hunter' and member_count=1
    order by created_at,id limit 1 for update skip locked;
  if hunter_group is null then return jsonb_build_object('queued',true,'group_id',gid); end if;

  for grp in
    select id,member_ids,member_count,ai_member_ids,party_id
      from public.sh_match_queue_groups where team='survivor'
      order by created_at,id for update skip locked
  loop
    if survivor_count+grp.member_count+cardinality(grp.ai_member_ids)<=4 then
      survivor_ids:=survivor_ids||grp.member_ids;
      survivor_ai_ids:=survivor_ai_ids||grp.ai_member_ids;
      survivor_count:=survivor_count+grp.member_count+cardinality(grp.ai_member_ids);
      selected_groups:=array_append(selected_groups,grp.id);
      if survivor_count=4 then exit; end if;
    end if;
  end loop;
  if survivor_count<>4 then return jsonb_build_object('queued',true,'group_id',gid); end if;

  select array_agg(party_id) filter(where party_id is not null) into party_ids
    from public.sh_match_queue_groups where id=any(selected_groups);
  insert into public.sh_match_rooms(host_id,status,snapshot)
    select leader_id,'picking',jsonb_build_object(
      'mode','multiplayer','phase','character_pick','duplicate_characters_allowed',true,
      'caravan',false,'spawn_selection',false,'sync_protocol',3,
      'survivor_pick_seconds',40,'hunter_pick_seconds',55,
      'survivor_pick_deadline',now()+interval '40 seconds',
      'hunter_pick_deadline',now()+interval '55 seconds'
    ) from public.sh_match_queue_groups where id=hunter_group returning id into room_id;
  select leader_id into member_id from public.sh_match_queue_groups where id=hunter_group;
  insert into public.sh_match_members(room_id,user_id,team,slot,character_id,persona)
    values(room_id,member_id,'hunter',1,null,'{}'::jsonb);

  slot_no:=0;
  foreach member_id in array survivor_ids loop
    slot_no:=slot_no+1;
    insert into public.sh_match_members(room_id,user_id,team,slot,character_id,persona)
      values(room_id,member_id,'survivor',slot_no,null,'{}'::jsonb);
  end loop;
  foreach ai_id in array survivor_ai_ids loop
    slot_no:=slot_no+1;
    perform sh_private.sh_create_ai_match_member(room_id,ai_id,'survivor',slot_no,array[]::text[]);
  end loop;
  if cardinality(party_ids)>0 then
    update public.sh_parties set status='open',updated_at=now() where id=any(party_ids);
    update public.sh_party_members set ready=false where party_id=any(party_ids);
  end if;
  delete from public.sh_match_queue_groups where id=hunter_group or id=any(selected_groups);
  return jsonb_build_object('queued',false,'matched',true,'room_id',room_id);
end
$$;

create or replace function public.sh_match_queue_leave() returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); gid uuid; party uuid;
begin
 if me is null then raise exception 'ログインが必要です'; end if;
 select group_id into gid from public.sh_match_queue_users where user_id=me;
 if gid is null then return true; end if;
 select party_id into party from public.sh_match_queue_groups where id=gid;
 if party is not null and not exists(select 1 from public.sh_parties where id=party and leader_id=me) then
   raise exception 'パーティリーダーがキャンセルしてください';
 end if;
 delete from public.sh_match_queue_groups where id=gid;
 if party is not null then update public.sh_parties set status='open',updated_at=now() where id=party; update public.sh_party_members set ready=false where party_id=party; end if;
 return true;
end$$;
revoke all on function public.sh_match_queue_enter(text),public.sh_match_queue_leave() from public,anon;
grant execute on function public.sh_match_queue_enter(text),public.sh_match_queue_leave() to authenticated;
