-- Add Science progress and idempotent migration of pre-cloud Science saves.
create or replace function public.exam_quest_sync(save_code text, initial_progress jsonb, operations jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  hash bytea;
  saved jsonb;
  subject text;
  op jsonb;
  item jsonb;
  stats jsonb;
  start_stats jsonb;
  imported record;
  generation integer;
  operation_id uuid;
  question_id text;
  correct boolean;
  award integer;
  chapter text;
  rating integer;
  empty_progress constant jsonb := '{"xp":0,"attempts":0,"correct":0,"last":{},"stars":{},"boss":null}';
begin
  if save_code is null or save_code !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(operations) is distinct from 'array'
    or octet_length(operations::text) > 32768
  then
    raise exception 'Invalid save request' using errcode = '22023';
  end if;
  if jsonb_array_length(operations) > 50 then
    raise exception 'Too many operations' using errcode = '22023';
  end if;

  hash := sha256(convert_to(save_code, 'UTF8'));
  if initial_progress is not null then
    if jsonb_typeof(initial_progress) <> 'object' or octet_length(initial_progress::text) > 65536 then
      raise exception 'Invalid initial progress' using errcode = '22023';
    end if;
    saved := '{}';
    foreach subject in array array['chinese-history', 'english', 'ces', 'korean', 'science'] loop
      start_stats := initial_progress -> subject;
      if start_stats is null and subject in ('ces', 'korean', 'science') then
        start_stats := empty_progress;
      end if;
      if jsonb_typeof(start_stats) is distinct from 'object'
        or jsonb_typeof(start_stats -> 'last') is distinct from 'object'
        or jsonb_typeof(start_stats -> 'stars') is distinct from 'object'
        or jsonb_typeof(start_stats -> 'xp') is distinct from 'number'
        or jsonb_typeof(start_stats -> 'attempts') is distinct from 'number'
        or jsonb_typeof(start_stats -> 'correct') is distinct from 'number'
      then
        raise exception 'Invalid initial subject' using errcode = '22023';
      end if;
      saved := jsonb_set(saved, array[subject], jsonb_build_object('generation', 0, 'progress', start_stats));
    end loop;
    insert into exam_quest_private.saves values (hash, saved) on conflict do nothing;
  end if;

  select s.subjects into saved from exam_quest_private.saves s where s.code_hash = hash for update;
  if not found then
    return null;
  end if;

  -- Subject additions preserve existing codes, progress, and generations.
  foreach subject in array array['ces', 'korean', 'science'] loop
    if not (saved ? subject) then
      saved := jsonb_set(saved, array[subject], jsonb_build_object('generation', 0, 'progress', empty_progress));
    end if;
  end loop;

  for op in select value from jsonb_array_elements(operations) loop
    subject := op ->> 'subject';
    if subject is null or subject not in ('chinese-history', 'english', 'ces', 'korean', 'science') then
      raise exception 'Invalid subject' using errcode = '22023';
    end if;
    operation_id := (op ->> 'id')::uuid;
    item := saved -> subject;
    generation := (item ->> 'generation')::integer;

    -- A reset discards older generations, including answers queued offline.
    if (op ->> 'generation')::integer is distinct from generation then
      continue;
    end if;

    insert into exam_quest_private.applied_operations values (hash, operation_id) on conflict do nothing;
    if not found then
      continue;
    end if;

    if op ->> 'kind' = 'reset' then
      saved := jsonb_set(saved, array[subject], jsonb_build_object('generation', generation + 1, 'progress', empty_progress));
      continue;
    end if;

    if op ->> 'kind' = 'import-science' then
      -- A reset is authoritative. An older device must not resurrect its local snapshot.
      if subject <> 'science' or generation <> 0 then
        continue;
      end if;
      start_stats := op -> 'progress';
      if jsonb_typeof(start_stats -> 'last') is distinct from 'object'
        or jsonb_typeof(start_stats -> 'stars') is distinct from 'object'
        or (start_stats ->> 'attempts') !~ '^[0-9]{1,9}$'
        or (start_stats ->> 'correct') !~ '^[0-9]{1,9}$'
        or (start_stats ->> 'xp') !~ '^[0-9]{1,10}$'
        or start_stats ->> 'attempts' is null or start_stats ->> 'correct' is null or start_stats ->> 'xp' is null
        or (start_stats ->> 'correct')::bigint > (start_stats ->> 'attempts')::bigint
      then
        raise exception 'Invalid Science import' using errcode = '22023';
      end if;

      stats := item -> 'progress';
      stats := jsonb_set(stats, '{attempts}', to_jsonb((stats ->> 'attempts')::bigint + (start_stats ->> 'attempts')::bigint));
      stats := jsonb_set(stats, '{correct}', to_jsonb((stats ->> 'correct')::bigint + (start_stats ->> 'correct')::bigint));
      stats := jsonb_set(stats, '{xp}', to_jsonb((stats ->> 'xp')::bigint + (start_stats ->> 'xp')::bigint));
      for imported in select * from jsonb_each(start_stats -> 'last') loop
        if imported.key !~ '^science-[a-z0-9]+(-[a-z0-9]+)*$' or length(imported.key) > 100
          or jsonb_typeof(imported.value) <> 'boolean' then
          raise exception 'Invalid imported question' using errcode = '22023';
        end if;
        stats := jsonb_set(stats, array['last', imported.key],
          to_jsonb(coalesce((stats -> 'last' ->> imported.key)::boolean, true) and imported.value::boolean));
      end loop;
      for imported in select * from jsonb_each(start_stats -> 'stars') loop
        if imported.key !~ '^([1-9]|1[0-3])$' or imported.value::text !~ '^[0-3]$' then
          raise exception 'Invalid imported chapter' using errcode = '22023';
        end if;
        stats := jsonb_set(stats, array['stars', imported.key], to_jsonb(greatest(
          (stats -> 'stars' ->> imported.key)::integer, imported.value::integer)));
      end loop;
      saved := jsonb_set(saved, array[subject, 'progress'], stats);
      continue;
    end if;

    question_id := op ->> 'question';
    correct := (op ->> 'correct')::boolean;
    award := (op ->> 'xp')::integer;
    if op ->> 'kind' is distinct from 'answer' or correct is null or award is null
      or (correct and award not in (10, 15)) or (not correct and award <> 0)
      or question_id is null
      or length(question_id) > 100
      or question_id !~ (case subject
        when 'english' then '^(e-[0-9]+|eng-[a-z0-9]+(-[a-z0-9]+)*)$'
        when 'chinese-history' then '^(h-[0-9]+|hist-[a-z0-9]+(-[a-z0-9]+)*)$'
        when 'ces' then '^(c-[0-9]+|ces-[a-z0-9]+(-[a-z0-9]+)*)$'
        when 'science' then '^science-[a-z0-9]+(-[a-z0-9]+)*$'
        when 'korean' then '^(k-[0-9]+|ko-[a-z0-9]+(-[a-z0-9]+)*)$'
      end)
    then
      raise exception 'Invalid answer operation' using errcode = '22023';
    end if;

    stats := item -> 'progress';
    stats := jsonb_set(stats, '{attempts}', to_jsonb((stats ->> 'attempts')::bigint + 1));
    stats := jsonb_set(stats, '{correct}', to_jsonb((stats ->> 'correct')::bigint + correct::integer));
    stats := jsonb_set(stats, '{xp}', to_jsonb((stats ->> 'xp')::bigint + award));
    stats := jsonb_set(stats, array['last', question_id], to_jsonb(correct));
    chapter := op ->> 'chapter';
    rating := (op ->> 'rating')::integer;
    if chapter is not null and chapter ~ '^([1-9]|1[0-3])$' and rating between 0 and 3
      and chapter::integer <= (case subject when 'chinese-history' then 13 when 'science' then 13 when 'english' then 4 else 2 end)
    then
      stats := jsonb_set(stats, array['stars', chapter], to_jsonb(greatest((stats -> 'stars' ->> chapter)::integer, rating)));
    elsif op ->> 'boss' is not null then
      rating := (op ->> 'boss')::integer;
      if rating between 0 and 100 then
        stats := jsonb_set(stats, '{boss}', to_jsonb(greatest((stats ->> 'boss')::integer, rating)));
      end if;
    end if;
    saved := jsonb_set(saved, array[subject, 'progress'], stats);
  end loop;

  if jsonb_array_length(operations) > 0 then
    update exam_quest_private.saves s set subjects = saved where s.code_hash = hash;
  end if;
  return saved;
end;
$$;
