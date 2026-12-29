-- AI party members, AI picks, and live game authority for the test server.
-- This migration is additive: the existing human-only tables remain intact.

create table if not exists public.sh_party_ai_members(
  party_id uuid not null references public.sh_parties(id) on delete cascade,
  ai_account_id text not null references public.soul_hunt_ai_accounts(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(party_id,ai_account_id),
  unique(ai_account_id)
);
alter table public.sh_party_ai_members enable row level security;
revoke all on public.sh_party_ai_members from public,anon,authenticated;
create policy sh_party_ai_members_read on public.sh_party_ai_members
  for select to authenticated
  using (public.sh_private.is_party_member(party_id,auth.uid()));
grant select on public.sh_party_ai_members to authenticated;

alter table public.sh_match_queue_groups
  add column if not exists ai_member_ids text[] not null default '{}'::text[];
alter table public.sh_match_queue_groups
  drop constraint if exists sh_match_queue_groups_check;
alter table public.sh_match_queue_groups
  add constraint sh_match_queue_groups_check
  check(cardinality(member_ids)=member_count and cardinality(ai_member_ids)<=4);

create table if not exists public.sh_match_ai_members(
  room_id uuid not null references public.sh_match_rooms(id) on delete cascade,
  ai_account_id text not null references public.soul_hunt_ai_accounts(id) on delete cascade,
  team text not null check(team in('survivor','hunter')),
  slot smallint not null check(slot between 1 and 4),
  character_id text,
  persona jsonb not null default '{}'::jsonb,
  profile jsonb not null default '{}'::jsonb,
  ready boolean not null default true,
  last_seen_at timestamptz not null default now(),
  primary key(room_id,ai_account_id),
  unique(room_id,team,slot)
);
create index if not exists sh_match_ai_members_room_idx on public.sh_match_ai_members(room_id,team,slot);
alter table public.sh_match_ai_members enable row level security;
revoke all on public.sh_match_ai_members from public,anon,authenticated;
create policy sh_match_ai_members_read on public.sh_match_ai_members
  for select to authenticated using(public.sh_private.is_match_member(room_id,auth.uid()));
grant select on public.sh_match_ai_members to authenticated;

create table if not exists public.sh_match_game_sessions(
  room_id uuid primary key references public.sh_match_rooms(id) on delete cascade,
  authority_user_id uuid not null references auth.users(id) on delete restrict,
  sequence bigint not null default 0,
  game_state jsonb not null default '{}'::jsonb,
  authority_last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.sh_match_game_sessions enable row level security;
revoke all on public.sh_match_game_sessions from public,anon,authenticated;
create policy sh_match_game_sessions_member_read on public.sh_match_game_sessions
  for select to authenticated using(public.sh_private.is_match_member(room_id,auth.uid()));
grant select on public.sh_match_game_sessions to authenticated;

create table if not exists public.sh_match_results(
  room_id uuid primary key references public.sh_match_rooms(id) on delete cascade,
  result jsonb not null default '{}'::jsonb,
  finished_by uuid references auth.users(id) on delete set null,
  finished_at timestamptz not null default now()
);
alter table public.sh_match_results enable row level security;
revoke all on public.sh_match_results from public,anon,authenticated;
create policy sh_match_results_member_read on public.sh_match_results
  for select to authenticated using(public.sh_private.is_match_member(room_id,auth.uid()));
grant select on public.sh_match_results to authenticated;

create or replace function sh_private.sh_ai_choose_character(p_ai text,p_team text,p_used text[] default '{}'::text[])
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare
  a public.soul_hunt_ai_accounts%rowtype;
  allowed text[];
  unlocked text[];
  candidates text[];
  picked text;
  traits jsonb;
  teamwork numeric:=0.5;
  aggression numeric:=0.5;
  efficiency numeric:=0.5;
  rescue_sense numeric:=0.5;
  route_sense numeric:=0.5;
  skill_use numeric:=0.5;
  caution numeric:=0.5;
  adaptability numeric:=0.5;
  prediction numeric:=0.5;
begin
  select * into a from public.soul_hunt_ai_accounts where id=p_ai;
  if not found then raise exception 'AIアカウントが見つかりません'; end if;
  traits:=coalesce(a.traits,'{}'::jsonb);
  teamwork:=coalesce(nullif(traits->>'teamwork','')::numeric,.5);
  aggression:=coalesce(nullif(traits->>'aggression','')::numeric,.5);
  efficiency:=coalesce(nullif(traits->>'efficiency','')::numeric,.5);
  rescue_sense:=coalesce(nullif(traits->>'rescueSense','')::numeric,.5);
  route_sense:=coalesce(nullif(traits->>'routeSense','')::numeric,.5);
  skill_use:=coalesce(nullif(traits->>'skillUse','')::numeric,.5);
  caution:=coalesce(nullif(traits->>'caution','')::numeric,.5);
  adaptability:=coalesce(nullif(traits->>'adaptability','')::numeric,.5);
  prediction:=coalesce(nullif(traits->>'prediction','')::numeric,.5);
  if p_team='survivor' then
    allowed:=array['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight','prisoner'];
  elsif p_team='hunter' then
    allowed:=array['flab','ivy','idora','marie','nurse','judge'];
  else
    raise exception '陣営が不正です';
  end if;
  select coalesce(array_agg(v),array[]::text[]) into unlocked
    from jsonb_array_elements_text(
      case when jsonb_typeof(coalesce(a.inventory,'{}'::jsonb)->p_team)='array'
        then a.inventory->p_team else '[]'::jsonb end
    ) as q(v);
  select coalesce(array_agg(c),array[]::text[]) into candidates
    from unnest(allowed) c
    where cardinality(unlocked)=0 or c=any(unlocked);
  if cardinality(candidates)=0 then candidates:=allowed; end if;
  if p_team='survivor' then
    select c into picked from unnest(candidates) c
    order by
      (case c
        when 'dopagagi' then efficiency*2.1 + skill_use*.25
        when 'prisoner' then efficiency*1.8 + route_sense*.35
        when 'mercenary' then rescue_sense*1.5 + teamwork*.7
        when 'offense' then rescue_sense*1.1 + aggression*.7 + teamwork*.25
        when 'knight' then rescue_sense*1.0 + aggression*.8 + skill_use*.3
        when 'doctor' then teamwork*1.1 + skill_use*.7
        when 'farmer' then teamwork*.9 + route_sense*.6
        when 'helper' then teamwork*1.2 + skill_use*.6
        when 'itako' then skill_use*1.2 + adaptability*.2
        when 'gambler' then aggression*.8 + route_sense*.7
        when 'magician' then route_sense*1.25 + caution*.4
        when 'traveler' then route_sense*1.1 + adaptability*.5
        when 'collector' then skill_use*.8 + teamwork*.4
        else .5 end
        + case when teamwork<.34 and aggression>.62 and c in('gambler','offense','knight') then 1.4 else 0 end
        - case when c=any(coalesce(p_used,array[]::text[])) then .18 else 0 end
      ) desc, random()
    limit 1;
  else
    select c into picked from unnest(candidates) c
    order by
      (case c
        when 'judge' then skill_use*1.4 + aggression*.8
        when 'idora' then skill_use*1.2 + aggression*.9
        when 'ivy' then route_sense*1.3 + caution*.5
        when 'nurse' then skill_use*1.1 + route_sense*.7
        when 'marie' then teamwork*.4 + aggression*.8
        when 'flab' then adaptability*.8 + prediction*.7
        else .5 end
      ) desc, random()
    limit 1;
  end if;
  return coalesce(picked,allowed[1]);
end
$fn$;

create or replace function public.sh_party_ai_add(p_ai text) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); pid uuid; n integer;
begin
  if me is null then raise exception 'ログインが必要です'; end if;
  select party_id into pid from public.sh_party_members where user_id=me;
  if pid is null or not exists(select 1 from public.sh_parties where id=pid and leader_id=me and status='open') then
    raise exception 'パーティリーダーのみAIを追加できます';
  end if;
  if not exists(select 1 from public.sh_ai_friendships where user_id=me and ai_account_id=p_ai) then
    raise exception 'AIフレンドのみパーティに招待できます';
  end if;
  select (select count(*) from public.sh_party_members where party_id=pid)
       + (select count(*) from public.sh_party_ai_members where party_id=pid) into n;
  if n>=4 then raise exception 'パーティはプレイヤーとAIを合わせて4枠までです'; end if;
  insert into public.sh_party_ai_members(party_id,ai_account_id) values(pid,p_ai);
  return true;
exception when unique_violation then
  raise exception 'このAIはすでに別のパーティに参加しています';
end
$$;

create or replace function public.sh_party_ai_remove(p_ai text) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); pid uuid;
begin
  select party_id into pid from public.sh_party_members where user_id=me;
  if pid is null or not exists(select 1 from public.sh_parties where id=pid and leader_id=me and status='open') then
    raise exception 'パーティリーダーのみAIを退出させられます';
  end if;
  delete from public.sh_party_ai_members where party_id=pid and ai_account_id=p_ai;
  return found;
end
$$;

create or replace function sh_private.sh_create_ai_match_member(
  p_room uuid,p_ai text,p_team text,p_slot smallint,p_used text[] default '{}'::text[]
) returns void language plpgsql security definer set search_path='' as $$
declare
  a public.soul_hunt_ai_accounts%rowtype;
  cid text;
  egoist boolean;
  play_style text;
  persona_data jsonb;
begin
  select * into a from public.soul_hunt_ai_accounts where id=p_ai;
  if not found then raise exception 'AIアカウントが見つかりません'; end if;
  cid:=sh_private.sh_ai_choose_character(p_ai,p_team,p_used);
  egoist:=coalesce(nullif(a.traits->>'teamwork','')::numeric,.5)<.34
          and coalesce(nullif(a.traits->>'aggression','')::numeric,.5)>.62;
  play_style:=case when egoist then 'egoist'
    when coalesce(nullif(a.traits->>'rescueSense','')::numeric,.5)>.72 then 'rescuer'
    when coalesce(nullif(a.traits->>'efficiency','')::numeric,.5)>.72 then 'decoder'
    when coalesce(nullif(a.traits->>'routeSense','')::numeric,.5)>.72 then 'chaser'
    else 'adaptive' end;
  persona_data:=jsonb_build_object(
    'name',coalesce(a.personality,'マイペース'),
    'style',play_style,
    'egoist',egoist,
    'traits',coalesce(a.traits,'{}'::jsonb),
    'strengths',coalesce(a.strengths,'[]'::jsonb),
    'weaknesses',coalesce(a.weaknesses,'[]'::jsonb),
    'focus',case play_style when 'rescuer' then 'rescue' when 'decoder' then 'decode' when 'chaser' then 'chase' else 'adapt' end
  );
  insert into public.sh_match_ai_members(room_id,ai_account_id,team,slot,character_id,persona,profile,ready)
  values(p_room,p_ai,p_team,p_slot,cid,persona_data,
    jsonb_build_object('id',a.id,'name',a.name,'personality',a.personality,'main_role',a.main_role,
      'traits',coalesce(a.traits,'{}'::jsonb),'strengths',coalesce(a.strengths,'[]'::jsonb),
      'weaknesses',coalesce(a.weaknesses,'[]'::jsonb),'role_preference',coalesce(a.role_preference,'{}'::jsonb)),
    true);
end
$$;

create or replace function sh_private.sh_rebalance_ai_survivors(p_room uuid) returns void
language plpgsql security definer set search_path='' as $$
declare ai record; used text[]:=array[]::text[]; cid text;
begin
  select coalesce(array_agg(character_id) filter(where character_id is not null),array[]::text[])
    into used from public.sh_match_members where room_id=p_room and team='survivor';
  for ai in
    select ai_account_id,slot from public.sh_match_ai_members
    where room_id=p_room and team='survivor' order by slot
  loop
    cid:=sh_private.sh_ai_choose_character(ai.ai_account_id,'survivor',used);
    update public.sh_match_ai_members set character_id=cid where room_id=p_room and ai_account_id=ai.ai_account_id;
    used:=array_append(used,cid);
  end loop;
end
$$;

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
     or exists(select 1 from public.sh_match_members where user_id=me) then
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
       or exists(select 1 from public.sh_match_members where user_id=any(ids)) then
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
  end if;
  delete from public.sh_match_queue_groups where id=hunter_group or id=any(selected_groups);
  return jsonb_build_object('queued',false,'matched',true,'room_id',room_id);
end
$$;

create or replace function public.sh_match_queue_status() returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); g public.sh_match_queue_groups%rowtype; rid uuid;
begin
  if me is null then raise exception 'ログインが必要です'; end if;
  select qg.* into g from public.sh_match_queue_users qu
    join public.sh_match_queue_groups qg on qg.id=qu.group_id where qu.user_id=me;
  if found then
    return jsonb_build_object('queued',true,'team',g.team,'group_id',g.id,'created_at',g.created_at,
      'ai_count',cardinality(g.ai_member_ids));
  end if;
  select room_id into rid from public.sh_match_members where user_id=me
    and room_id in(select id from public.sh_match_rooms where status in('picking','loading','playing'))
    order by room_id desc limit 1;
  if rid is not null then return jsonb_build_object('queued',false,'matched',true,'room_id',rid); end if;
  return jsonb_build_object('queued',false);
end
$$;

create or replace function public.sh_match_pick(p_room uuid,p_character text,p_outfit text,p_persona jsonb,p_ready boolean)
returns bigint language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); rev bigint; n integer; ready_n integer; rstatus text;
begin
  if me is null then raise exception 'ログインが必要です'; end if;
  select status into rstatus from public.sh_match_rooms where id=p_room for update;
  if rstatus<>'picking' then raise exception 'キャラピックは終了しています'; end if;
  if p_character is null or length(p_character)>80 then raise exception 'キャラクターが不正です'; end if;
  update public.sh_match_members set character_id=p_character,outfit_id=p_outfit,
    persona=coalesce(p_persona,'{}'::jsonb),ready=p_ready,last_seen_at=now()
    where room_id=p_room and user_id=me;
  if not found then raise exception '試合メンバーではありません'; end if;
  perform sh_private.sh_rebalance_ai_survivors(p_room);
  select (select count(*) from public.sh_match_members where room_id=p_room)
       + (select count(*) from public.sh_match_ai_members where room_id=p_room),
         (select count(*) from public.sh_match_members where room_id=p_room and ready and character_id is not null)
       + (select count(*) from public.sh_match_ai_members where room_id=p_room and ready and character_id is not null)
    into n,ready_n;
  update public.sh_match_rooms set revision=revision+1,updated_at=now(),
    status=case when n=5 and ready_n=5 then 'loading' else status end,
    snapshot=snapshot||case when n=5 and ready_n=5
      then jsonb_build_object('phase','loading','all_picks_locked_at',now()) else '{}'::jsonb end
    where id=p_room returning revision into rev;
  return rev;
end
$$;

create or replace function public.sh_match_pick_timeout(p_room uuid) returns bigint
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.sh_match_rooms%rowtype; rev bigint; now_at timestamptz:=clock_timestamp();
  participant_count integer; ready_count integer;
begin
  if me is null then raise exception 'ログインが必要です'; end if;
  select * into r from public.sh_match_rooms where id=p_room for update;
  if not found or not exists(select 1 from public.sh_match_members where room_id=p_room and user_id=me) then
    raise exception '試合メンバーではありません';
  end if;
  if r.status<>'picking' then return r.revision; end if;
  update public.sh_match_members m
    set character_id=coalesce(m.character_id,case when m.team='hunter' then 'flab' else 'itako' end),
      persona=coalesce(m.persona,'{}'::jsonb),ready=true,last_seen_at=now_at
    where m.room_id=p_room and not m.ready
      and now_at >= (case when m.team='hunter'
        then (r.snapshot->>'hunter_pick_deadline')::timestamptz
        else (r.snapshot->>'survivor_pick_deadline')::timestamptz end);
  select (select count(*) from public.sh_match_members where room_id=p_room)
       + (select count(*) from public.sh_match_ai_members where room_id=p_room),
         (select count(*) from public.sh_match_members where room_id=p_room and ready and character_id is not null)
       + (select count(*) from public.sh_match_ai_members where room_id=p_room and ready and character_id is not null)
    into participant_count,ready_count;
  if participant_count=5 and ready_count=5 then
    perform sh_private.sh_rebalance_ai_survivors(p_room);
    update public.sh_match_rooms set status='loading',revision=revision+1,updated_at=now_at,
      snapshot=snapshot||jsonb_build_object('phase','loading','all_picks_locked_at',now_at)
      where id=p_room returning revision into rev;
  else
    update public.sh_match_rooms set revision=revision+1,updated_at=now_at where id=p_room returning revision into rev;
  end if;
  return rev;
end
$$;

create or replace function public.sh_match_start_game(p_room uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.sh_match_rooms%rowtype; n integer; ready_n integer; session_row public.sh_match_game_sessions%rowtype;
begin
  if me is null then raise exception 'ログインが必要です'; end if;
  select * into r from public.sh_match_rooms where id=p_room for update;
  if not found or not exists(select 1 from public.sh_match_members where room_id=p_room and user_id=me) then
    raise exception '試合メンバーではありません';
  end if;
  select (select count(*) from public.sh_match_members where room_id=p_room)
       + (select count(*) from public.sh_match_ai_members where room_id=p_room),
         (select count(*) from public.sh_match_members where room_id=p_room and ready and character_id is not null)
       + (select count(*) from public.sh_match_ai_members where room_id=p_room and ready and character_id is not null)
    into n,ready_n;
  if n<>5 or ready_n<>5 then raise exception '全員のキャラ選択が完了していません'; end if;
  if r.status='loading' then
    update public.sh_match_rooms set status='playing',revision=revision+1,updated_at=now(),
      snapshot=snapshot||jsonb_build_object('phase','playing','started_at',now())
      where id=p_room;
  elsif r.status<>'playing' then
    raise exception '試合を開始できない状態です';
  end if;
  insert into public.sh_match_game_sessions(room_id,authority_user_id,sequence,game_state)
    values(p_room,r.host_id,0,'{}'::jsonb)
    on conflict(room_id) do nothing;
  select * into session_row from public.sh_match_game_sessions where room_id=p_room;
  return jsonb_build_object('room_id',p_room,'authority_user_id',session_row.authority_user_id,
    'sequence',session_row.sequence,'game_state',session_row.game_state);
end
$$;

create or replace function public.sh_match_game_ping(p_room uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); s public.sh_match_game_sessions%rowtype;
begin
  if me is null or not exists(select 1 from public.sh_match_members where room_id=p_room and user_id=me) then
    raise exception '試合メンバーではありません';
  end if;
  update public.sh_match_members set last_seen_at=now() where room_id=p_room and user_id=me;
  update public.sh_match_game_sessions set authority_last_seen_at=now(),updated_at=now()
    where room_id=p_room and authority_user_id=me;
  select * into s from public.sh_match_game_sessions where room_id=p_room;
  if not found then raise exception '試合同期セッションがありません'; end if;
  return jsonb_build_object('authority_user_id',s.authority_user_id,'sequence',s.sequence,
    'game_state',s.game_state,'authority_last_seen_at',s.authority_last_seen_at);
end
$$;

create or replace function public.sh_match_store_game_state(p_room uuid,p_sequence bigint,p_state jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if me is null or jsonb_typeof(p_state)<>'object' or octet_length(p_state::text)>350000 then
    raise exception '同期データが不正です';
  end if;
  update public.sh_match_game_sessions
    set sequence=p_sequence,game_state=p_state,updated_at=now(),authority_last_seen_at=now()
    where room_id=p_room and authority_user_id=me and p_sequence>sequence;
  if not found then
    if exists(select 1 from public.sh_match_game_sessions where room_id=p_room and authority_user_id=me) then return false; end if;
    raise exception '試合の同期権限がありません';
  end if;
  return true;
end
$$;

create or replace function public.sh_match_finish_game(p_room uuid,p_result jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if me is null or not exists(select 1 from public.sh_match_game_sessions
    where room_id=p_room and authority_user_id=me) then raise exception '試合の同期権限がありません'; end if;
  insert into public.sh_match_results(room_id,result,finished_by)
    values(p_room,coalesce(p_result,'{}'::jsonb),me)
    on conflict(room_id) do update set result=excluded.result,finished_by=excluded.finished_by,finished_at=now();
  update public.sh_match_rooms set status='finished',revision=revision+1,updated_at=now(),
    snapshot=snapshot||jsonb_build_object('phase','finished','finished_at',now()) where id=p_room;
  return true;
end
$$;

revoke all on function public.sh_party_ai_add(text),public.sh_party_ai_remove(text),
  public.sh_match_start_game(uuid),public.sh_match_game_ping(uuid),
  public.sh_match_store_game_state(uuid,bigint,jsonb),public.sh_match_finish_game(uuid,jsonb)
  from public,anon;
grant execute on function public.sh_party_ai_add(text),public.sh_party_ai_remove(text),
  public.sh_match_start_game(uuid),public.sh_match_game_ping(uuid),
  public.sh_match_store_game_state(uuid,bigint,jsonb),public.sh_match_finish_game(uuid,jsonb)
  to authenticated;
revoke all on function public.sh_match_queue_enter(text),public.sh_match_queue_status(),
  public.sh_match_pick(uuid,text,text,jsonb,boolean),public.sh_match_pick_timeout(uuid)
  from public,anon;
grant execute on function public.sh_match_queue_enter(text),public.sh_match_queue_status(),
  public.sh_match_pick(uuid,text,text,jsonb,boolean),public.sh_match_pick_timeout(uuid)
  to authenticated;

-- Broadcast topics are private and restricted to authenticated members of the exact room.
do $$
begin
  if not exists(select 1 from pg_policies where schemaname='realtime' and tablename='messages'
    and policyname='sh_multiplayer_room_broadcast_select') then
    execute $policy$
      create policy sh_multiplayer_room_broadcast_select on realtime.messages
      for select to authenticated
      using (
        topic like 'sh-game-%' and exists(
          select 1 from public.sh_match_members m
          where m.room_id::text=substring(topic from 9) and m.user_id=auth.uid()
        )
      )
    $policy$;
  end if;
  if not exists(select 1 from pg_policies where schemaname='realtime' and tablename='messages'
    and policyname='sh_multiplayer_room_broadcast_insert') then
    execute $policy$
      create policy sh_multiplayer_room_broadcast_insert on realtime.messages
      for insert to authenticated
      with check (
        topic like 'sh-game-%' and exists(
          select 1 from public.sh_match_members m
          where m.room_id::text=substring(topic from 9) and m.user_id=auth.uid()
        )
      )
    $policy$;
  end if;
end
$$;
