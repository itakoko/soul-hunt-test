-- Resolve an existing ambiguous PL/pgSQL variable that otherwise aborts AI
-- account match updates when cosmetic rewards are processed.
create or replace function private.sync_soul_hunt_ai_cosmetic_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_matches integer := 0;
  new_matches integer := 0;
  delta_matches integer := 0;
  v_character_id text;
  item private.soul_hunt_cosmetic_catalog%rowtype;
  inventory jsonb;
  equipped jsonb;
  slot_array jsonb;
  slot_key text;
begin
  if tg_op <> 'UPDATE' then return new; end if;
  if coalesce(old.stats->>'matches','') ~ '^[0-9]+$' then old_matches := (old.stats->>'matches')::integer; end if;
  if coalesce(new.stats->>'matches','') ~ '^[0-9]+$' then new_matches := (new.stats->>'matches')::integer; end if;
  delta_matches := greatest(0,new_matches-old_matches);
  if delta_matches=0 then return new; end if;
  new.shards := coalesce(old.shards,0) + delta_matches*10;
  new.shard_total_earned := coalesce(old.shard_total_earned,0) + delta_matches*10;
  new.shard_total_spent := coalesce(old.shard_total_spent,0);
  inventory := coalesce(new.inventory,'{}'::jsonb);
  equipped := coalesce(new.equipped,'{}'::jsonb);
  equipped := jsonb_set(equipped,'{cosmetics}',coalesce(equipped->'cosmetics','{}'::jsonb),true);
  v_character_id := coalesce(equipped->>'survivorCharacter',equipped->>'hunterCharacter','itako');
  for i in 1..least(delta_matches,5) loop
    select * into item
    from private.soul_hunt_cosmetic_catalog c
    where not c.is_default and c.price_shards<=new.shards
      and (c.character_id is null or c.character_id=v_character_id)
      and not (coalesce(inventory->case c.slot when 'outfit' then 'outfits' when 'accessory' then 'accessories' when 'pet' then 'pets' else 'carryItems' end,'[]'::jsonb) @> jsonb_build_array(c.id))
    order by c.price_shards,c.id limit 1;
    if item.id is null then exit; end if;
    slot_key := case item.slot when 'outfit' then 'outfits' when 'accessory' then 'accessories' when 'pet' then 'pets' else 'carryItems' end;
    slot_array := coalesce(inventory->slot_key,'[]'::jsonb) || jsonb_build_array(item.id);
    inventory := jsonb_set(inventory,array[slot_key],slot_array,true);
    equipped := jsonb_set(equipped,array['cosmetics',v_character_id,item.slot],to_jsonb(item.id),true);
    new.shards := new.shards-item.price_shards;
    new.shard_total_spent := new.shard_total_spent+item.price_shards;
    new.history := coalesce(new.history,'[]'::jsonb)||jsonb_build_array(jsonb_build_object(
      'event','cosmetic_purchase','item_id',item.id,'slot',item.slot,'price_shards',item.price_shards
    ));
  end loop;
  new.inventory := inventory;
  new.equipped := equipped;
  return new;
end;
$$;

-- Persist per-character learning from authoritative server match results.
create or replace function private.track_ai_character_learning()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_char text;
  v_winner text;
  v_won boolean;
  v_memory jsonb;
  v_role_memory jsonb;
  v_roles jsonb;
  v_chars jsonb;
  v_role_chars jsonb;
  v_char_memory jsonb;
  v_recent jsonb;
  v_streak integer;
begin
  if coalesce((new.stats->>'matches')::integer,0) <= coalesce((old.stats->>'matches')::integer,0) then
    return new;
  end if;

  v_role := coalesce(new.history->0->>'role','');
  if v_role not in ('survivor','hunter') then
    return new;
  end if;

  v_char := coalesce(
    new.equipped->>case when v_role='survivor' then 'survivorCharacter' else 'hunterCharacter' end,
    case when v_role='survivor' then 'itako' else 'ivy' end
  );
  v_winner := coalesce(new.history->0->>'winner','draw');
  v_won := coalesce((new.history->0->>'won')::boolean, false);

  v_memory := coalesce(new.behavior_memory,'{}'::jsonb);
  v_role_memory := coalesce(v_memory->'roles'->v_role,'{}'::jsonb);
  v_char_memory := coalesce(v_memory->'characters'->v_role->v_char,'{}'::jsonb);
  v_recent := coalesce(v_char_memory->'recent_results','[]'::jsonb) || jsonb_build_array(
    jsonb_build_object('winner',v_winner,'won',v_won,'at',extract(epoch from now())::bigint)
  );
  select coalesce(jsonb_agg(value order by ord),'[]'::jsonb)
    into v_recent
    from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
          order by ord desc limit 12) recent;
  v_streak := case
    when v_winner='draw' then 0
    when v_won then greatest(0,coalesce((v_char_memory->>'streak')::integer,0))+1
    else least(0,coalesce((v_char_memory->>'streak')::integer,0))-1
  end;

  v_char_memory := v_char_memory || jsonb_build_object(
    'matches',coalesce((v_char_memory->>'matches')::integer,0)+1,
    'wins',coalesce((v_char_memory->>'wins')::integer,0)+case when v_won then 1 else 0 end,
    'losses',coalesce((v_char_memory->>'losses')::integer,0)+case when v_winner<>'draw' and not v_won then 1 else 0 end,
    'draws',coalesce((v_char_memory->>'draws')::integer,0)+case when v_winner='draw' then 1 else 0 end,
    'streak',v_streak,
    'last_result',v_winner,
    'last_won',v_won,
    'recent_results',v_recent,
    'updated_at',now()
  );

  v_role_memory := v_role_memory || jsonb_build_object(
    'matches',coalesce((v_role_memory->>'matches')::integer,0)+1,
    'wins',coalesce((v_role_memory->>'wins')::integer,0)+case when v_won then 1 else 0 end,
    'last_character',v_char,
    'last_result',v_winner
  );

  v_chars := coalesce(v_memory->'characters','{}'::jsonb);
  v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
  v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
  v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
  v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
  v_roles := coalesce(v_memory->'roles','{}'::jsonb);
  v_roles := jsonb_set(v_roles,array[v_role],v_role_memory,true);
  v_memory := jsonb_set(v_memory,'{roles}',v_roles,true);
  new.behavior_memory := v_memory;
  return new;
end;
$$;

drop trigger if exists soul_hunt_ai_character_learning on public.soul_hunt_ai_accounts;
create trigger soul_hunt_ai_character_learning
before update of stats, history, equipped on public.soul_hunt_ai_accounts
for each row execute function private.track_ai_character_learning();

-- Merge bounded, whitelisted tactical counters into each AI account's durable
-- per-character memory. Values are counters, never executable strategy text.
create or replace function public.apply_soul_hunt_ai_tactical_memory(
  p_ai_accounts text[],
  p_match_id text,
  p_tactical jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_id text;
  v_role text;
  v_char text;
  v_opponent text;
  v_counters jsonb;
  v_memory jsonb;
  v_chars jsonb;
  v_role_chars jsonb;
  v_char_memory jsonb;
  v_recent jsonb;
  v_matchups jsonb;
  v_key text;
  v_value integer;
  v_processed integer := 0;
begin
  if p_ai_accounts is null or cardinality(p_ai_accounts) <> 4
     or jsonb_typeof(p_tactical) is distinct from 'array'
     or jsonb_array_length(p_tactical) <> 4 then
    raise exception 'invalid tactical roster' using errcode='22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_tactical)
  loop
    v_id := v_item->>'id';
    v_role := v_item->>'role';
    v_char := v_item->>'characterId';
    v_opponent := coalesce(v_item->>'opponentId','unknown');
    v_counters := coalesce(v_item->'counters','{}'::jsonb);
    if v_id is null or not (v_id=any(p_ai_accounts))
       or v_role not in ('survivor','hunter')
       or v_char !~ '^[a-z_]{2,24}$'
       or v_opponent !~ '^[a-z_]{2,24}$'
       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();


       or v_opponent !~ '^[a-z_]{2,24}
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();


       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or v_opponent !~ '^[a-z_]{2,24}
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

       or jsonb_typeof(v_counters) is distinct from 'object' then
      raise exception 'invalid tactical participant' using errcode='22023';
    end if;
    v_memory := '{}'::jsonb;
    select coalesce(behavior_memory,'{}'::jsonb) into v_memory
      from public.soul_hunt_ai_accounts where id=v_id for update;
    if not found then raise exception 'unknown AI account' using errcode='22023'; end if;
    v_chars := coalesce(v_memory->'characters','{}'::jsonb);
    v_role_chars := coalesce(v_chars->v_role,'{}'::jsonb);
    v_char_memory := coalesce(v_role_chars->v_char,'{}'::jsonb);
    foreach v_key in array array[
      'rescueAttempts','rescueSuccesses','rescueAborts','chaseSeconds','chaseDowns',
      'decodeSeconds','decodeInterruptions','decodeCompleted','healsStarted',
      'healsCompleted','stuckEvents','skillUses'
    ] loop
      if coalesce(v_counters->>v_key,'') ~ '^[0-9]{1,6}$' then
        v_value := least(36000,(v_counters->>v_key)::integer);
        v_char_memory := jsonb_set(v_char_memory,array[v_key],
          to_jsonb(least(1000000,coalesce((v_char_memory->>v_key)::integer,0)+v_value)),true);
      end if;
    end loop;
    v_recent := coalesce(v_char_memory->'recent_tactical_matches','[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('match_id',p_match_id,'at',now(),'counters',v_counters));
    select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_recent
      from (select value,ord from jsonb_array_elements(v_recent) with ordinality as r(value,ord)
        order by ord desc limit 20) recent;
    v_char_memory := jsonb_set(v_char_memory,'{recent_tactical_matches}',v_recent,true);
    v_char_memory := jsonb_set(v_char_memory,'{tactical_updated_at}',to_jsonb(now()),true);
    v_matchups := coalesce(v_char_memory->'matchups','{}'::jsonb);
    v_matchups := jsonb_set(v_matchups,array[v_opponent],
      coalesce(v_matchups->v_opponent,'{}'::jsonb) || jsonb_build_object(
        'last_match_id',p_match_id,'updated_at',now(),'recent_counters',v_counters
      ),true);
    v_char_memory := jsonb_set(v_char_memory,'{matchups}',v_matchups,true);
    v_role_chars := jsonb_set(v_role_chars,array[v_char],v_char_memory,true);
    v_chars := jsonb_set(v_chars,array[v_role],v_role_chars,true);
    v_memory := jsonb_set(v_memory,'{characters}',v_chars,true);
    update public.soul_hunt_ai_accounts set behavior_memory=v_memory where id=v_id;
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;
revoke all on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_soul_hunt_ai_tactical_memory(text[],text,jsonb) to service_role;

-- Tactical learning is applied in the same transaction as the authoritative
-- match report, so a duplicate/retried report cannot double-count it.
create or replace function private.apply_ai_tactical_report_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tactical jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p->>'id','role',p->>'role','characterId',p->>'characterId','opponentId',p->>'opponentId',
    'counters',coalesce(p->'tactical'->'counters','{}'::jsonb)
  )),'[]'::jsonb)
  into v_tactical
  from jsonb_array_elements(coalesce(new.report->'participants','[]'::jsonb)) as item(p);
  if jsonb_array_length(v_tactical)=4 then
    perform public.apply_soul_hunt_ai_tactical_memory(new.ai_accounts,new.match_id,v_tactical);
  end if;
  return new;
end;
$$;
drop trigger if exists soul_hunt_ai_tactical_report_after_insert on public.soul_hunt_ai_player_match_reports;
create trigger soul_hunt_ai_tactical_report_after_insert
after insert on public.soul_hunt_ai_player_match_reports
for each row execute function private.apply_ai_tactical_report_after_insert();

