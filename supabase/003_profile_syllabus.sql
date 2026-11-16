-- =====================================================================
-- AI Tutor - first-time profile (board + class) and saved syllabi
-- Run this ONCE in: Supabase dashboard -> SQL Editor -> New query -> Run
-- (after schema.sql and 002_materials.sql)
-- =====================================================================

-- ---------- 1. "Has this student set up their profile yet?" ----------
-- Students who already exist count as done. Every NEW student starts as not done,
-- so the app asks them for their board and class the first time they log in.
alter table public.students add column if not exists profile_done boolean not null default true;
alter table public.students alter column profile_done set default false;

-- ---------- 2. Saved syllabi ----------
-- The syllabus for a board + class is found online ONCE (by the ai-syllabus function) and saved here,
-- so every later student of that board and class gets it instantly and for free.
create table if not exists public.syllabi (
  board_key   text not null,                      -- the board name in lower case, letters and digits only (e.g. cbse)
  grade       int  not null check (grade between 1 and 12),
  board_name  text not null,                      -- the board name as the first student typed it
  data        jsonb not null,                     -- { note, subjects: [ { name, units: [ { name, chapters: [..] } ] } ] }
  sources     jsonb not null default '[]'::jsonb, -- web pages the syllabus was found on
  source_kind text  not null default 'ai' check (source_kind in ('web', 'ai')),
  created_at  timestamptz not null default now(),
  primary key (board_key, grade)
);

alter table public.syllabi enable row level security;
-- Anyone logged in may READ syllabi. Nobody can write from the browser: only the ai-syllabus function can.
create policy "logged in users read syllabi" on public.syllabi for select to authenticated using (true);
grant select on public.syllabi to authenticated;
grant all    on public.syllabi to service_role;

-- ---------- 3. Saving the student's own board, class and subjects ----------
-- The browser cannot edit the students table directly, so it calls these two checked functions.
create or replace function public.set_my_profile(p_board text, p_grade int) returns void
language plpgsql security definer set search_path = public as $$
declare b text := regexp_replace(trim(coalesce(p_board, '')), '\s+', ' ', 'g');
begin
  if p_grade is null or p_grade < 1 or p_grade > 12 then
    raise exception 'The class must be from 1 to 12';
  end if;
  if length(b) < 2 or length(b) > 40 or b !~ '^[A-Za-z0-9 .,&()/-]+$' then
    raise exception 'Please type a valid board name';
  end if;
  update public.students set board = b, grade = p_grade, profile_done = true where user_id = auth.uid();
  if not found then raise exception 'No student record was found for this account'; end if;
end $$;

create or replace function public.set_my_subjects(p_subjects text[]) returns void
language plpgsql security definer set search_path = public as $$
declare s text;
begin
  if p_subjects is null or cardinality(p_subjects) < 1 or cardinality(p_subjects) > 15 then
    raise exception 'Invalid subject list';
  end if;
  foreach s in array p_subjects loop
    if s is null or length(trim(s)) < 1 or length(s) > 60 then raise exception 'Invalid subject name'; end if;
  end loop;
  update public.students set subjects = p_subjects where user_id = auth.uid();
  if not found then raise exception 'No student record was found for this account'; end if;
end $$;

revoke execute on function public.set_my_profile(text, int) from public, anon;
revoke execute on function public.set_my_subjects(text[]) from public, anon;
grant  execute on function public.set_my_profile(text, int) to authenticated;
grant  execute on function public.set_my_subjects(text[]) to authenticated;
