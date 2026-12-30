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

  v_memory := jsonb_set(v_memory,array['characters',v_role,v_char],v_char_memory,true);
  v_memory := jsonb_set(v_memory,array['roles',v_role],v_role_memory,true);
  new.behavior_memory := v_memory;
  return new;
end;
$$;

drop trigger if exists soul_hunt_ai_character_learning on public.soul_hunt_ai_accounts;
create trigger soul_hunt_ai_character_learning
before update of stats, history, equipped on public.soul_hunt_ai_accounts
for each row execute function private.track_ai_character_learning();
