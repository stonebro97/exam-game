-- The public API is a single RPC. Save codes have 256 bits of entropy.
create schema if not exists exam_quest_private;
revoke all on schema exam_quest_private from public;

create table exam_quest_private.saves (
  code_hash bytea primary key,
  subjects jsonb not null
);

create table exam_quest_private.applied_operations (
  code_hash bytea not null references exam_quest_private.saves on delete cascade,
  operation_id uuid not null,
  primary key (code_hash, operation_id)
);

alter table exam_quest_private.saves enable row level security;
alter table exam_quest_private.applied_operations enable row level security;

create function public.exam_quest_sync(save_code text, initial_progress jsonb, operations jsonb)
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
    if jsonb_typeof(initial_progress) <> 'object' or octet_length(initial_progress::text) > 16384 then
      raise exception 'Invalid initial progress' using errcode = '22023';
    end if;
    saved := '{}';
    foreach subject in array array['chinese-history', 'english'] loop
      start_stats := initial_progress -> subject;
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

  for op in select value from jsonb_array_elements(operations) loop
    subject := op ->> 'subject';
    if subject is null or subject not in ('chinese-history', 'english') then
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

    question_id := op ->> 'question';
    correct := (op ->> 'correct')::boolean;
    award := (op ->> 'xp')::integer;
    if op ->> 'kind' is distinct from 'answer' or correct is null or award is null
      or (correct and award not in (10, 15)) or (not correct and award <> 0)
      or question_id is null
      or (subject = 'english' and question_id !~ '^e-[0-9]+$')
      or (subject = 'chinese-history' and question_id !~ '^h-[0-9]+$')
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
    if chapter is not null and chapter ~ '^[1-6]$' and rating between 0 and 3 then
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

revoke all on function public.exam_quest_sync(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.exam_quest_sync(text, jsonb, jsonb) to anon;
