-- לוח השיאים של "מרוץ הכנסת" ב-Supabase.
-- מריצים פעם אחת: Supabase → SQL Editor → New query → הדבקה → Run.
-- הגישה מהדפדפן היא רק דרך שתי הפונקציות: top_scores ו-submit_score.
-- לטבלאות עצמן אין גישה ישירה (RLS פעיל בלי מדיניות).

create table if not exists public.scores (
  id         uuid primary key default gen_random_uuid(),
  mode       text not null default 'civics' check (mode in ('civics', 'english')),
  name       text not null check (char_length(name) between 2 and 16 and name ~ '^[A-Za-z0-9א-ת _.''-]+$'),
  score      int  not null check (score >= 0 and score % 10 = 0),
  correct    int  not null check (correct between 0 and 5000),
  wrong      int  not null check (wrong between 0 and 5000),
  coins      int  not null check (coins between 0 and 100000),
  created_at timestamptz not null default now(),
  -- סבירות: לכל היותר 2000 לתשובה נכונה (×10 רצף ×2 בוס) ו-10 למטבע
  constraint plausible_score check (score <= correct * 2000 + coins * 10)
);
-- אם הקובץ כבר הורץ בגרסה הקודמת (בלי מצבי משחק) — משדרגים במקום
alter table public.scores add column if not exists mode text not null default 'civics' check (mode in ('civics', 'english'));
drop function if exists public.top_scores(int);
drop function if exists public.submit_score(text, int, int, int, int);
drop index if exists public.scores_rank_idx;
create index if not exists scores_rank_idx on public.scores (mode, score desc, created_at asc);
alter table public.scores enable row level security;

-- הגבלת קצב: שליחה אחת ל-5 שניות מכל כתובת. נשמר רק hash של הכתובת, לא הכתובת עצמה.
create table if not exists public.score_throttle (
  ip_hash text primary key,
  last_at timestamptz not null
);
alter table public.score_throttle enable row level security;

create or replace function public.top_scores(p_mode text default 'civics', lim int default 20)
returns table (id uuid, name text, score int, correct int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.score, s.correct, s.created_at
  from public.scores s
  where s.mode = coalesce(p_mode, 'civics')
  order by s.score desc, s.created_at asc
  limit least(greatest(coalesce(lim, 20), 1), 50);
$$;

create or replace function public.submit_score(p_mode text, p_name text, p_score int, p_correct int, p_wrong int, p_coins int)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_ip   text := coalesce(nullif(btrim(split_part(
              coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), ''), 'unknown');
  v_hash text := md5('civrun:' || v_ip);
  v_last timestamptz;
  v_row  public.scores;
  v_rank int;
begin
  select last_at into v_last from public.score_throttle where ip_hash = v_hash;
  if v_last is not null and v_last > now() - interval '5 seconds' then
    raise exception 'rate_limited';
  end if;
  insert into public.score_throttle (ip_hash, last_at) values (v_hash, now())
    on conflict (ip_hash) do update set last_at = excluded.last_at;

  insert into public.scores (mode, name, score, correct, wrong, coins)
    values (coalesce(p_mode, 'civics'), v_name, p_score, p_correct, p_wrong, p_coins)
    returning * into v_row;

  select count(*) + 1 into v_rank from public.scores
    where mode = v_row.mode and (score > v_row.score or (score = v_row.score and created_at < v_row.created_at));

  return json_build_object('id', v_row.id, 'mode', v_row.mode, 'name', v_row.name, 'score', v_row.score,
                           'correct', v_row.correct, 'at', v_row.created_at, 'rank', v_rank);
end;
$$;

revoke all on function public.top_scores(text, int) from public;
revoke all on function public.submit_score(text, text, int, int, int, int) from public;
grant execute on function public.top_scores(text, int) to anon, authenticated;
grant execute on function public.submit_score(text, text, int, int, int, int) to anon, authenticated;
