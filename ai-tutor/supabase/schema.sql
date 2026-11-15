-- =====================================================================
-- AI Tutor - Supabase database setup
-- Paste this whole file into: Supabase dashboard -> SQL Editor -> New query -> Run
-- It is safe to read top to bottom: tables, then security rules, then helper functions.
-- =====================================================================

-- ---------- 1. TABLES ----------

-- One row per person who signs up (parent or student)
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('parent', 'student')),
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

-- One row per child. user_id = the student's own login. parent_id = filled when a parent links the child.
create table public.students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users on delete set null,
  parent_id uuid references public.profiles(id) on delete set null,
  student_code text unique not null default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  full_name text not null,
  email text,
  board text not null default 'CBSE',
  grade int not null default 10,
  section text default 'A',
  subjects text[] not null default array['Mathematics','Science','English','Social Science'],
  about text default '',
  joined date not null default current_date
);
create index on public.students (parent_id);

-- Minutes studied on each day
create table public.daily_activity (
  student_id uuid not null references public.students(id) on delete cascade,
  day date not null,
  minutes int not null default 0,
  primary key (student_id, day)
);

-- Quiz results: one attempt, with one row per chapter
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null,
  taken_at timestamptz not null default now()
);
create index on public.quiz_attempts (student_id, taken_at desc);

create table public.quiz_attempt_items (
  attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  subject text not null,
  chapter text not null,
  correct int not null check (correct >= 0),
  total int not null check (total > 0)
);
create index on public.quiz_attempt_items (attempt_id);

-- ---------- 2. SECURITY (Row Level Security) ----------
-- With this ON, the browser can only see rows these rules allow. Without it, anyone could read everything.

alter table public.profiles          enable row level security;
alter table public.students          enable row level security;
alter table public.daily_activity    enable row level security;
alter table public.quiz_attempts     enable row level security;
alter table public.quiz_attempt_items enable row level security;

-- Profiles: you can read and edit only your own (and only name + phone, never your role)
create policy "read own profile"   on public.profiles for select using (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant  update (full_name, phone) on public.profiles to authenticated;

-- Students: a student sees their own row, a parent sees the children linked to them. Nobody edits from the browser.
create policy "read own or linked child" on public.students for select
  using (user_id = auth.uid() or parent_id = auth.uid());

-- Activity: read-only from the browser. Writing goes through add_minutes() below.
create policy "read activity" on public.daily_activity for select using (
  student_id in (select id from public.students where user_id = auth.uid() or parent_id = auth.uid()));

-- Quiz attempts: student and linked parent can read; only the student can add
create policy "read attempts" on public.quiz_attempts for select using (
  student_id in (select id from public.students where user_id = auth.uid() or parent_id = auth.uid()));
create policy "student adds attempts" on public.quiz_attempts for insert with check (
  student_id in (select id from public.students where user_id = auth.uid()));

create policy "read attempt items" on public.quiz_attempt_items for select using (
  attempt_id in (select id from public.quiz_attempts));
create policy "student adds attempt items" on public.quiz_attempt_items for insert with check (
  attempt_id in (
    select qa.id from public.quiz_attempts qa
    join public.students s on s.id = qa.student_id
    where s.user_id = auth.uid()));

-- ---------- 2b. PERMISSIONS (GRANTS) ----------
-- Security rules decide WHICH rows; grants decide whether the logged-in role may touch the table at all.
-- Some Supabase projects do not grant these automatically, so we do it explicitly.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.students, public.daily_activity,
               public.quiz_attempts, public.quiz_attempt_items to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant insert on public.quiz_attempts, public.quiz_attempt_items to authenticated;

-- ---------- 3. FUNCTIONS ----------

-- When someone signs up, create their profile (and a student record if they signed up as a student).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := case when new.raw_user_meta_data->>'role' = 'parent' then 'parent' else 'student' end;
        n text := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
begin
  insert into public.profiles (id, role, full_name) values (new.id, r, n);
  if r = 'student' then
    insert into public.students (user_id, full_name, email) values (new.id, n, new.email);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Parent links a child by typing the child's Student ID (student_code)
create function public.link_child(code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.students set parent_id = auth.uid()
  where student_code = upper(trim(code)) and parent_id is null
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'parent');
  if not found then raise exception 'Invalid or already-linked code'; end if;
end $$;

-- Student's browser adds study minutes for a day (today, give or take a day for time zones)
create function public.add_minutes(p_student uuid, p_day date, p_minutes int default 1) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_minutes < 1 or p_minutes > 5 then raise exception 'Invalid minutes'; end if;
  if p_day < current_date - 1 or p_day > current_date + 1 then raise exception 'Invalid day'; end if;
  if not exists (select 1 from public.students where id = p_student and user_id = auth.uid()) then
    raise exception 'Not allowed';
  end if;
  insert into public.daily_activity (student_id, day, minutes) values (p_student, p_day, p_minutes)
  on conflict (student_id, day) do update set minutes = public.daily_activity.minutes + excluded.minutes;
end $$;

-- Only logged-in users may call these two functions
revoke execute on function public.link_child(text) from public, anon;
revoke execute on function public.add_minutes(uuid, date, int) from public, anon;
grant  execute on function public.link_child(text) to authenticated;
grant  execute on function public.add_minutes(uuid, date, int) to authenticated;
