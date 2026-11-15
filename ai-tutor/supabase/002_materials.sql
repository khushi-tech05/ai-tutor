-- =====================================================================
-- Study Materials - run ONCE in Supabase: SQL Editor -> New query -> Run
-- (Run supabase/schema.sql first. Do not run this twice.)
-- =====================================================================

-- ---------- 1. TABLES ----------

-- One row per uploaded file. The file itself goes in Storage; the text we read out of it is kept here.
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  subject text not null default 'Other',
  file_name text,
  file_path text,          -- where the file is in Storage
  mime text,
  size_bytes bigint not null default 0,
  pages int not null default 0,
  word_count int not null default 0,
  content_text text not null default '',   -- pages separated by a form-feed character
  created_at timestamptz not null default now()
);
create index on public.materials (student_id, created_at desc);

-- Counts how many AI requests each user made per day (written only by the AI function)
create table public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

-- ---------- 2. SECURITY ----------
alter table public.materials enable row level security;
alter table public.ai_usage  enable row level security;   -- no policies: the browser can never touch it

create policy "student reads own materials" on public.materials for select
  using (student_id in (select id from public.students where user_id = auth.uid()));
create policy "student adds own materials" on public.materials for insert
  with check (student_id in (select id from public.students where user_id = auth.uid()));
create policy "student deletes own materials" on public.materials for delete
  using (student_id in (select id from public.students where user_id = auth.uid()));

grant select, insert, delete on public.materials to authenticated;
grant all on public.ai_usage to service_role;

-- ---------- 3. FILE STORAGE ----------
-- A private bucket. Each student's files live in a folder named after their user id.
-- file_size_limit must match APP_CONFIG.maxUploadMB in js/config.js (25 MB = 26214400 bytes).
insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', false, 26214400)
on conflict (id) do nothing;

create policy "materials: read own files" on storage.objects for select to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "materials: upload own files" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "materials: delete own files" on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);
