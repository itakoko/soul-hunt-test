-- Correct AI unlock-source and derive distinct play tendencies from stored personality labels.
create or replace function sh_private.sh_ai_choose_character(p_ai text,p_team text,p_used text[] default '{}'::text[])
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare
  a public.soul_hunt_ai_accounts%rowtype;
  allowed text[];
  unlocked text[];
  candidates text[];
  picked text;
  traits jsonb;
  teamwork numeric:=0.5; aggression numeric:=0.5; efficiency numeric:=0.5;
  rescue_sense numeric:=0.5; route_sense numeric:=0.5; skill_use numeric:=0.5;
  caution numeric:=0.5; adaptability numeric:=0.5; prediction numeric:=0.5;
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

  if a.personality='積極的' then
    aggression:=greatest(aggression,.88);teamwork:=least(teamwork,.32);
    skill_use:=greatest(skill_use,.68);rescue_sense:=greatest(rescue_sense,.64);
  elsif a.personality='協力的' then
    teamwork:=greatest(teamwork,.9);rescue_sense:=greatest(rescue_sense,.76);
    caution:=greatest(caution,.62);
  elsif a.personality='慎重' then
    caution:=greatest(caution,.9);prediction:=greatest(prediction,.78);
    route_sense:=greatest(route_sense,.76);aggression:=least(aggression,.34);
  elsif a.personality='マイペース' then
    adaptability:=greatest(adaptability,.85);efficiency:=greatest(efficiency,.7);
    teamwork:=least(teamwork,.48);
  end if;

  if p_team='survivor' then
    allowed:=array['itako','gambler','doctor','mercenary','traveler','helper','magician','collector','offense','farmer','dopagagi','knight','prisoner'];
  elsif p_team='hunter' then
    allowed:=array['flab','ivy','idora','marie','nurse','judge'];
  else raise exception '陣営が不正です';
  end if;

  select coalesce(array_agg(v),array[]::text[]) into unlocked
    from jsonb_array_elements_text(
      case when jsonb_typeof(coalesce(a.inventory->'characters'->p_team,'[]'::jsonb))='array'
        then a.inventory->'characters'->p_team else '[]'::jsonb end
    ) as q(v);
  select coalesce(array_agg(c),array[]::text[]) into candidates
    from unnest(allowed) c where cardinality(unlocked)=0 or c=any(unlocked);
  if cardinality(candidates)=0 then candidates:=allowed; end if;

  if p_team='survivor' then
    select c into picked from unnest(candidates) c
    order by
      case c
        when 'dopagagi' then efficiency*1.65+skill_use*.2
        when 'prisoner' then efficiency*1.4+route_sense*.45
        when 'mercenary' then rescue_sense*1.2+teamwork*.55+aggression*.2
        when 'offense' then rescue_sense*1.05+aggression*.65+teamwork*.2
        when 'knight' then rescue_sense*1.05+aggression*.6+skill_use*.3
        when 'doctor' then teamwork*.9+skill_use*.65+caution*.2
        when 'farmer' then teamwork*.9+route_sense*.6
        when 'helper' then teamwork*1.1+skill_use*.5
        when 'itako' then skill_use*1.0+adaptability*.3
        when 'gambler' then aggression*.65+route_sense*.65
        when 'magician' then route_sense*1.0+caution*.45
        when 'traveler' then route_sense*.95+adaptability*.55
        when 'collector' then skill_use*.75+teamwork*.35
        else .5 end
      + case when teamwork<.34 and aggression>.62 and c in('gambler','offense','knight') then .75 else 0 end
      - case when c=any(coalesce(p_used,array[]::text[])) then .45 else 0 end
      + random()*.2 desc
    limit 1;
  else
    select c into picked from unnest(candidates) c
    order by
      case c
        when 'judge' then skill_use*1.15+aggression*.6+prediction*.25
        when 'idora' then skill_use*1.0+aggression*.7+adaptability*.25
        when 'ivy' then route_sense*1.0+caution*.45+prediction*.25
        when 'nurse' then skill_use*.95+route_sense*.55
        when 'marie' then teamwork*.3+aggression*.7+adaptability*.2
        when 'flab' then adaptability*.7+prediction*.65
        else .5 end
      + random()*.2 desc
    limit 1;
  end if;
  return coalesce(picked,allowed[1]);
end
$fn$;

create or replace function sh_private.sh_create_ai_match_member(
  p_room uuid,p_ai text,p_team text,p_slot smallint,p_used text[] default '{}'::text[]
) returns void language plpgsql security definer set search_path='' as $$
declare
  a public.soul_hunt_ai_accounts%rowtype;
  cid text; teamwork numeric; aggression numeric; egoist boolean; play_style text; persona_data jsonb;
begin
  select * into a from public.soul_hunt_ai_accounts where id=p_ai;
  if not found then raise exception 'AIアカウントが見つかりません'; end if;
  cid:=sh_private.sh_ai_choose_character(p_ai,p_team,p_used);
  teamwork:=coalesce(nullif(a.traits->>'teamwork','')::numeric,.5);
  aggression:=coalesce(nullif(a.traits->>'aggression','')::numeric,.5);
  if a.personality='積極的' then teamwork:=least(teamwork,.32);aggression:=greatest(aggression,.88);
  elsif a.personality='協力的' then teamwork:=greatest(teamwork,.9);
  elsif a.personality='慎重' then teamwork:=greatest(teamwork,.68);
  end if;
  egoist:=(teamwork<.34 and aggression>.62) or a.personality in('エゴイスト','自己中心的');
  play_style:=case when egoist then 'egoist'
    when coalesce(nullif(a.traits->>'rescueSense','')::numeric,.5)>.72 or a.personality='協力的' then 'rescuer'
    when coalesce(nullif(a.traits->>'efficiency','')::numeric,.72)>.72 then 'decoder'
    when a.personality='慎重' then 'strategist'
    when a.personality='マイペース' then 'flexible'
    when aggression>.72 then 'chaser' else 'adaptive' end;
  persona_data:=jsonb_build_object('name',coalesce(a.personality,'マイペース'),'style',play_style,
    'egoist',egoist,'traits',coalesce(a.traits,'{}'::jsonb),'strengths',coalesce(a.strengths,'[]'::jsonb),
    'weaknesses',coalesce(a.weaknesses,'[]'::jsonb),
    'focus',case play_style when 'rescuer' then 'rescue' when 'decoder' then 'decode'
      when 'chaser' then 'chase' when 'egoist' then 'self' else 'adapt' end);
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
  for ai in select ai_account_id,slot from public.sh_match_ai_members
    where room_id=p_room and team='survivor' order by slot loop
    cid:=sh_private.sh_ai_choose_character(ai.ai_account_id,'survivor',used);
    update public.sh_match_ai_members set character_id=cid where room_id=p_room and ai_account_id=ai.ai_account_id;
    used:=array_append(used,cid);
  end loop;
end
$$;
