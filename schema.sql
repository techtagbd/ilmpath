-- ============================================================================
-- IlmPath (ইলমপাথ) — Supabase PostgreSQL schema, Phase 2 (backend/auth)
-- Project: NEW Supabase project named "ilmpath" (do NOT reuse another project)
-- Brand: IlmPath · আলিম ২০২৭ · জ্ঞানের পথে, সাফল্যের সাথে।
--
-- HOW TO RUN
--   1. Create the Supabase project "ilmpath" (free plan).
--   2. Supabase Dashboard -> SQL Editor -> New query -> paste this whole
--      file -> Run. It is safe to re-run (IF NOT EXISTS / DROP POLICY IF
--      EXISTS), but re-running will NOT add new columns to existing tables.
--   3. Authentication -> Third-Party Auth -> add Clerk: paste the Clerk
--      Frontend API URL / domain of the NEW Clerk app "IlmPath".
--   4. In Clerk, create a JWT template named exactly:  supabase
--      Claims must include:
--        { "aud": "authenticated", "role": "authenticated",
--          "sub": "{{user.id}}", "email": "{{user.primary_email_address}}" }
--      RLS below reads the Clerk user id from auth.jwt()->>'sub'.
--   5. First log in on the site once with the owner account, then run the
--      commented UPDATE at the very bottom of this file to become owner.
--
-- SECURITY NOTES
--   * RLS is enabled on every table. The anon key is safe in the browser
--     ONLY because of these policies. NEVER put the service_role / secret
--     key in frontend code, GitHub, or chat.
--   * Students can never read questions.correct_index / explanation:
--     the base table has no public SELECT policy; students read the
--     questions_public view (safe columns only) and get the answer key
--     back only from submit_attempt() after submitting.
--   * Students cannot write their own score: attempts has no student
--     UPDATE policy and attempt_answers has no student INSERT policy.
--     Scoring happens server-side in submit_attempt() (SECURITY DEFINER).
--   * A student cannot promote their own role: profile INSERT forces
--     role='student' and profile UPDATE must keep the existing role.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Helpers
-- ----------------------------------------------------------------------------

-- Clerk user id from the JWT (null when anonymous / not logged in).
create or replace function public.current_clerk_id()
returns text
language sql
stable
as $$
  select nullif(auth.jwt() ->> 'sub', '');
$$;

-- (current_role() / is_admin() are defined after the tables below —
--  SQL functions are validated at creation, so profiles must exist first.)

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

-- One row per Clerk user. id is the Clerk user id (e.g. 'user_2abc...').
create table if not exists public.profiles (
  id          text primary key check (char_length(id) between 3 and 128),
  email       text,
  name        text,
  role        text not null default 'student'
              check (role in ('owner', 'admin', 'teacher', 'student')),
  class_year  int  check (class_year between 2020 and 2100),
  avatar_url  text,
  institution text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists profiles_email_lower_key
  on public.profiles (lower(email)) where email is not null;
create index if not exists profiles_role_idx on public.profiles (role);

create table if not exists public.subjects (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_bn      text not null,
  name_en      text,
  description  text,
  icon         text,
  class_year   int not null default 2027 check (class_year between 2020 and 2100),
  sort_order   int not null default 0,
  is_published boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists subjects_published_idx
  on public.subjects (is_published, class_year, sort_order);

create table if not exists public.courses (
  id            uuid primary key default gen_random_uuid(),
  subject_id    uuid not null references public.subjects (id) on delete restrict,
  slug          text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title         text not null,
  description   text,
  teacher_id    text references public.profiles (id) on delete set null,
  class_year    int not null default 2027 check (class_year between 2020 and 2100),
  is_free       boolean not null default true,
  price_bdt     numeric(10, 2) not null default 0 check (price_bdt >= 0),
  thumbnail_url text,
  status        text not null default 'draft'
                check (status in ('draft', 'published', 'archived')),
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (not is_free or price_bdt = 0)
);
create index if not exists courses_subject_idx on public.courses (subject_id, sort_order);
create index if not exists courses_status_idx  on public.courses (status, class_year);
create index if not exists courses_teacher_idx on public.courses (teacher_id);

create table if not exists public.chapters (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses (id) on delete cascade,
  title       text not null,
  description text,
  sort_order  int not null default 0,
  status      text not null default 'draft'
              check (status in ('draft', 'published', 'archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (course_id, title)
);
create index if not exists chapters_course_idx on public.chapters (course_id, sort_order);

create table if not exists public.lessons (
  id               uuid primary key default gen_random_uuid(),
  chapter_id       uuid not null references public.chapters (id) on delete cascade,
  slug             text check (slug is null or slug ~ '^[a-z0-9-]+$'),
  title            text not null,
  description      text,
  content_md       text,
  video_url        text,
  duration_seconds int check (duration_seconds is null or duration_seconds >= 0),
  is_free_preview  boolean not null default false,
  sort_order       int not null default 0,
  status           text not null default 'draft'
                   check (status in ('draft', 'published', 'archived')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (chapter_id, slug)
);
create index if not exists lessons_chapter_idx on public.lessons (chapter_id, sort_order);

create table if not exists public.resources (
  id              uuid primary key default gen_random_uuid(),
  subject_id      uuid references public.subjects (id) on delete set null,
  course_id       uuid references public.courses (id)  on delete set null,
  chapter_id      uuid references public.chapters (id) on delete set null,
  lesson_id       uuid references public.lessons (id)  on delete set null,
  title           text not null,
  type            text not null default 'pdf'
                  check (type in ('pdf', 'video', 'note', 'syllabus',
                                  'question_paper', 'model_test', 'worksheet',
                                  'link', 'other')),
  url             text not null,
  description     text,
  source          text,   -- where it came from (copyright / permission record)
  license         text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  status          text not null default 'draft'
                  check (status in ('draft', 'published', 'archived')),
  sort_order      int not null default 0,
  created_by      text references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists resources_subject_idx on public.resources (subject_id, status);
create index if not exists resources_course_idx  on public.resources (course_id, sort_order);
create index if not exists resources_lesson_idx  on public.resources (lesson_id);

-- correct_index / explanation are SECRET until submit_attempt() returns them.
create table if not exists public.questions (
  id            uuid primary key default gen_random_uuid(),
  subject_id    uuid not null references public.subjects (id) on delete restrict,
  chapter_id    uuid references public.chapters (id) on delete set null,
  lesson_id     uuid references public.lessons (id)  on delete set null,
  question_text text not null,
  options       jsonb not null
                check (jsonb_typeof(options) = 'array'
                       and jsonb_array_length(options) between 2 and 6),
  correct_index int not null check (correct_index >= 0),
  explanation   text,
  difficulty    text not null default 'medium'
                check (difficulty in ('easy', 'medium', 'hard')),
  source        text,   -- e.g. 'সিলেবাস অনুযায়ী অনুশীলনী' — never claim board origin falsely
  tags          text[] not null default '{}',
  status        text not null default 'draft'
                check (status in ('draft', 'published', 'archived')),
  created_by    text references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (correct_index < jsonb_array_length(options))
);
create index if not exists questions_subject_idx on public.questions (subject_id, status);
create index if not exists questions_chapter_idx on public.questions (chapter_id);

create table if not exists public.exams (
  id                       uuid primary key default gen_random_uuid(),
  subject_id               uuid references public.subjects (id) on delete set null,
  course_id                uuid references public.courses (id)  on delete set null,
  slug                     text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title                    text not null,
  description              text,
  type                     text not null default 'practice'
                           check (type in ('practice', 'model_test', 'weekly', 'final')),
  duration_minutes         int check (duration_minutes is null or duration_minutes > 0),
  pass_marks               numeric(10, 2) check (pass_marks is null or pass_marks >= 0),
  max_attempts             int check (max_attempts is null or max_attempts > 0),
  shuffle_questions        boolean not null default false,
  show_explanation_after   boolean not null default true,
  starts_at                timestamptz,
  ends_at                  timestamptz,
  status                   text not null default 'draft'
                           check (status in ('draft', 'published', 'archived')),
  created_by               text references public.profiles (id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);
create index if not exists exams_status_idx  on public.exams (status, type);
create index if not exists exams_subject_idx on public.exams (subject_id);

create table if not exists public.exam_questions (
  exam_id     uuid not null references public.exams (id)     on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  sort_order  int not null default 0,
  marks       numeric(10, 2) not null default 1 check (marks > 0),
  primary key (exam_id, question_id),
  unique (exam_id, sort_order)
);
create index if not exists exam_questions_question_idx
  on public.exam_questions (question_id);

create table if not exists public.attempts (
  id                uuid primary key default gen_random_uuid(),
  user_id           text not null references public.profiles (id) on delete cascade,
  exam_id           uuid not null references public.exams (id)    on delete cascade,
  status            text not null default 'in_progress'
                    check (status in ('in_progress', 'submitted', 'expired')),
  started_at        timestamptz not null default now(),
  submitted_at      timestamptz,
  score             numeric(10, 2),
  total_marks       numeric(10, 2),
  correct_count     int,
  wrong_count       int,
  unanswered_count  int,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists attempts_user_idx on public.attempts (user_id, created_at desc);
create index if not exists attempts_exam_idx on public.attempts (exam_id, status);

create table if not exists public.attempt_answers (
  attempt_id     uuid not null references public.attempts (id)  on delete cascade,
  question_id    uuid not null references public.questions (id) on delete cascade,
  selected_index int check (selected_index is null or selected_index >= 0),
  is_correct     boolean not null default false,
  marks_awarded  numeric(10, 2) not null default 0 check (marks_awarded >= 0),
  answered_at    timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table if not exists public.progress (
  user_id               text not null references public.profiles (id) on delete cascade,
  lesson_id             uuid not null references public.lessons (id)  on delete cascade,
  status                text not null default 'in_progress'
                        check (status in ('not_started', 'in_progress', 'completed')),
  percent               int not null default 0 check (percent between 0 and 100),
  last_position_seconds int not null default 0 check (last_position_seconds >= 0),
  completed_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index if not exists progress_user_idx on public.progress (user_id, status);

-- Exactly one target per bookmark row.
create table if not exists public.bookmarks (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles (id)  on delete cascade,
  course_id   uuid references public.courses (id)   on delete cascade,
  lesson_id   uuid references public.lessons (id)   on delete cascade,
  resource_id uuid references public.resources (id) on delete cascade,
  question_id uuid references public.questions (id) on delete cascade,
  created_at  timestamptz not null default now(),
  check (num_nonnulls(course_id, lesson_id, resource_id, question_id) = 1)
);
create unique index if not exists bookmarks_user_course_key
  on public.bookmarks (user_id, course_id)   where course_id   is not null;
create unique index if not exists bookmarks_user_lesson_key
  on public.bookmarks (user_id, lesson_id)   where lesson_id   is not null;
create unique index if not exists bookmarks_user_resource_key
  on public.bookmarks (user_id, resource_id) where resource_id is not null;
create unique index if not exists bookmarks_user_question_key
  on public.bookmarks (user_id, question_id) where question_id is not null;
create index if not exists bookmarks_user_idx on public.bookmarks (user_id, created_at desc);

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null references public.profiles (id) on delete cascade,
  title      text not null,
  body       text,
  type       text not null default 'info'
             check (type in ('info', 'exam', 'course', 'result', 'system')),
  link_url   text,
  is_read    boolean not null default false,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx
  on public.notifications (user_id, is_read, created_at desc);

create table if not exists public.routines (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles (id) on delete cascade,
  subject_id  uuid references public.subjects (id) on delete set null,
  title       text not null,
  day_of_week int not null check (day_of_week between 0 and 6),  -- 0 = Sunday
  start_time  time not null,
  end_time    time not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists routines_user_idx on public.routines (user_id, day_of_week, start_time);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','subjects','courses','chapters','lessons',
                           'resources','questions','exams','attempts',
                           'progress','routines']
  loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- Role helpers (after profiles exists, see note at the top)
-- ----------------------------------------------------------------------------

-- Current user's role. SECURITY DEFINER so profile policies can read the
-- role without recursive RLS on profiles.
create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role from public.profiles p where p.id = public.current_clerk_id();
$$;

-- Owner/admin gate used by every admin policy.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role() in ('owner', 'admin'), false);
$$;

-- ----------------------------------------------------------------------------
-- Safe public view of questions: NO correct_index, NO explanation.
-- Deliberately NOT security_invoker: the view owner reads the base table
-- (which has no public SELECT policy) and exposes only these columns,
-- only for published questions. Do not add secret columns here.
-- ----------------------------------------------------------------------------
create or replace view public.questions_public as
  select id, subject_id, chapter_id, lesson_id, question_text, options,
         difficulty, source, tags, created_at
  from public.questions
  where status = 'published';

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.subjects        enable row level security;
alter table public.courses         enable row level security;
alter table public.chapters        enable row level security;
alter table public.lessons         enable row level security;
alter table public.resources       enable row level security;
alter table public.questions       enable row level security;
alter table public.exams           enable row level security;
alter table public.exam_questions  enable row level security;
alter table public.attempts        enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.progress        enable row level security;
alter table public.bookmarks       enable row level security;
alter table public.notifications   enable row level security;
alter table public.routines        enable row level security;

-- Grants: RLS does the real filtering; grants just open the door to the API
-- roles. questions base table is never readable by anon.
revoke all on public.questions from anon;
grant select on public.subjects, public.courses, public.chapters,
                public.lessons, public.resources, public.exams,
                public.exam_questions, public.questions_public
  to anon, authenticated;
grant select, insert, update, delete
  on public.profiles, public.subjects, public.courses, public.chapters,
     public.lessons, public.resources, public.questions, public.exams,
     public.exam_questions, public.attempts, public.attempt_answers,
     public.progress, public.bookmarks, public.notifications, public.routines
  to authenticated;

-- ---- profiles ---------------------------------------------------------------
drop policy if exists profiles_select_own   on public.profiles;
drop policy if exists profiles_insert_own   on public.profiles;
drop policy if exists profiles_update_own   on public.profiles;
drop policy if exists profiles_admin_all    on public.profiles;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = public.current_clerk_id());

-- First login creates the profile; role is forced to 'student'.
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (id = public.current_clerk_id() and role = 'student');

-- Edit own profile, but the role can never change through this policy.
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = public.current_clerk_id())
  with check (id = public.current_clerk_id()
              and role = public.current_role());

create policy profiles_admin_all on public.profiles
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---- public read of published content ---------------------------------------
drop policy if exists subjects_public_read  on public.subjects;
drop policy if exists courses_public_read   on public.courses;
drop policy if exists chapters_public_read  on public.chapters;
drop policy if exists lessons_public_read   on public.lessons;
drop policy if exists resources_public_read on public.resources;
drop policy if exists exams_public_read     on public.exams;
drop policy if exists exam_questions_public_read on public.exam_questions;

create policy subjects_public_read on public.subjects
  for select to anon, authenticated
  using (is_published);

create policy courses_public_read on public.courses
  for select to anon, authenticated
  using (status = 'published');

create policy chapters_public_read on public.chapters
  for select to anon, authenticated
  using (status = 'published'
         and exists (select 1 from public.courses c
                     where c.id = chapters.course_id
                       and c.status = 'published'));

create policy lessons_public_read on public.lessons
  for select to anon, authenticated
  using (status = 'published'
         and exists (select 1
                     from public.chapters ch
                     join public.courses c on c.id = ch.course_id
                     where ch.id = lessons.chapter_id
                       and ch.status = 'published'
                       and c.status = 'published'));

create policy resources_public_read on public.resources
  for select to anon, authenticated
  using (status = 'published');

create policy exams_public_read on public.exams
  for select to anon, authenticated
  using (status = 'published');

-- Which questions belong to a published exam is public; the answers are not
-- (students join this with questions_public).
create policy exam_questions_public_read on public.exam_questions
  for select to anon, authenticated
  using (exists (select 1 from public.exams e
                 where e.id = exam_questions.exam_id
                   and e.status = 'published'));

-- NOTE: no public/student SELECT policy on public.questions on purpose.

-- ---- student-owned data ------------------------------------------------------
drop policy if exists attempts_select_own on public.attempts;
drop policy if exists attempts_insert_own on public.attempts;
drop policy if exists attempts_delete_own on public.attempts;
drop policy if exists attempt_answers_select_own on public.attempt_answers;
drop policy if exists progress_own_all    on public.progress;
drop policy if exists bookmarks_own_all   on public.bookmarks;
drop policy if exists routines_own_all    on public.routines;
drop policy if exists notifications_select_own on public.notifications;
drop policy if exists notifications_update_own on public.notifications;

create policy attempts_select_own on public.attempts
  for select to authenticated
  using (user_id = public.current_clerk_id());

-- Start an attempt only for yourself, only on a published exam, score empty.
-- (max_attempts is enforced in the app for now; move it into an RPC later
--  if abuse appears.)
create policy attempts_insert_own on public.attempts
  for insert to authenticated
  with check (user_id = public.current_clerk_id()
              and status = 'in_progress'
              and score is null
              and exists (select 1 from public.exams e
                          where e.id = attempts.exam_id
                            and e.status = 'published'));

-- Delete only an unfinished attempt of your own (submitted results stay).
create policy attempts_delete_own on public.attempts
  for delete to authenticated
  using (user_id = public.current_clerk_id() and status = 'in_progress');

-- No student INSERT/UPDATE on attempts or attempt_answers: submit_attempt()
-- (SECURITY DEFINER) is the only writer, so scores cannot be forged.

create policy attempt_answers_select_own on public.attempt_answers
  for select to authenticated
  using (exists (select 1 from public.attempts a
                 where a.id = attempt_answers.attempt_id
                   and a.user_id = public.current_clerk_id()));

create policy progress_own_all on public.progress
  for all to authenticated
  using (user_id = public.current_clerk_id())
  with check (user_id = public.current_clerk_id());

create policy bookmarks_own_all on public.bookmarks
  for all to authenticated
  using (user_id = public.current_clerk_id())
  with check (user_id = public.current_clerk_id());

create policy routines_own_all on public.routines
  for all to authenticated
  using (user_id = public.current_clerk_id())
  with check (user_id = public.current_clerk_id());

-- Notifications are created by admin/system; students read + mark read.
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = public.current_clerk_id());

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = public.current_clerk_id())
  with check (user_id = public.current_clerk_id());

-- ---- admin / owner full access ----------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['subjects','courses','chapters','lessons',
                           'resources','questions','exams','exam_questions',
                           'attempts','attempt_answers','progress',
                           'bookmarks','notifications','routines']
  loop
    execute format('drop policy if exists %I_admin_all on public.%I', t, t);
    execute format(
      'create policy %I_admin_all on public.%I
         for all to authenticated
         using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
end $$;
-- (profiles_admin_all was created above. Teacher role exists for future
--  content policies; for now teachers use the site as students and content
--  is managed by owner/admin only.)

-- ----------------------------------------------------------------------------
-- RPC: submit_attempt — server-side scoring.
--   p_answers format: [{"question_id":"<uuid>","selected_index":0}, ...]
--   (selected_index may be null / question omitted = unanswered.
--    An object map {"<uuid>": 0, ...} is also accepted.)
-- Returns jsonb: { attempt_id, score, total_marks, correct_count,
--   wrong_count, unanswered_count, breakdown: [ { question_id,
--   selected_index, correct_index, is_correct, marks_awarded, explanation } ] }
-- correct_index/explanation are included only when the exam's
-- show_explanation_after is true. No negative marking.
-- ----------------------------------------------------------------------------
create or replace function public.submit_attempt(
  p_attempt_id uuid,
  p_answers    jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user        text := public.current_clerk_id();
  v_attempt     public.attempts%rowtype;
  v_exam        public.exams%rowtype;
  v_answers     jsonb;
  v_score       numeric(10, 2);
  v_total       numeric(10, 2);
  v_correct     int;
  v_wrong       int;
  v_unanswered  int;
  v_breakdown   jsonb;
begin
  if v_user is null then
    raise exception 'login required';
  end if;

  select * into v_attempt
  from public.attempts
  where id = p_attempt_id
  for update;

  if not found then
    raise exception 'attempt not found';
  end if;
  if v_attempt.user_id <> v_user and not public.is_admin() then
    raise exception 'not your attempt';
  end if;
  if v_attempt.status <> 'in_progress' then
    raise exception 'attempt already submitted';
  end if;

  select * into v_exam from public.exams where id = v_attempt.exam_id;

  -- Normalise answers to an array of {question_id, selected_index}.
  if p_answers is null then
    v_answers := '[]'::jsonb;
  elsif jsonb_typeof(p_answers) = 'array' then
    v_answers := p_answers;
  elsif jsonb_typeof(p_answers) = 'object' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'question_id', key, 'selected_index', value)), '[]'::jsonb)
      into v_answers
      from jsonb_each(p_answers);
  else
    raise exception 'answers must be a JSON array or object';
  end if;

  -- Reject answers for questions that are not part of this exam.
  if exists (
    select 1
    from jsonb_array_elements(v_answers) a
    where not exists (
      select 1 from public.exam_questions eq
      where eq.exam_id = v_attempt.exam_id
        and eq.question_id = (a ->> 'question_id')::uuid
    )
  ) then
    raise exception 'answer contains a question outside this exam';
  end if;

  delete from public.attempt_answers where attempt_id = p_attempt_id;

  insert into public.attempt_answers
    (attempt_id, question_id, selected_index, is_correct, marks_awarded)
  select
    p_attempt_id,
    eq.question_id,
    ans.selected_index,
    ans.selected_index is not null
      and ans.selected_index = q.correct_index,
    case when ans.selected_index = q.correct_index then eq.marks else 0 end
  from public.exam_questions eq
  join public.questions q on q.id = eq.question_id
  left join lateral (
    select (a ->> 'selected_index')::int as selected_index
    from jsonb_array_elements(v_answers) a
    where (a ->> 'question_id')::uuid = eq.question_id
    limit 1
  ) ans on true
  where eq.exam_id = v_attempt.exam_id;

  select
    coalesce(sum(aa.marks_awarded), 0),
    coalesce(sum(eq.marks), 0),
    count(*) filter (where aa.is_correct),
    count(*) filter (where aa.selected_index is not null and not aa.is_correct),
    count(*) filter (where aa.selected_index is null)
  into v_score, v_total, v_correct, v_wrong, v_unanswered
  from public.exam_questions eq
  left join public.attempt_answers aa
    on aa.attempt_id = p_attempt_id and aa.question_id = eq.question_id
  where eq.exam_id = v_attempt.exam_id;

  update public.attempts
  set status = 'submitted',
      submitted_at = now(),
      score = v_score,
      total_marks = v_total,
      correct_count = v_correct,
      wrong_count = v_wrong,
      unanswered_count = v_unanswered
  where id = p_attempt_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'question_id',    eq.question_id,
           'selected_index', aa.selected_index,
           'correct_index',  case when v_exam.show_explanation_after
                                  then q.correct_index end,
           'is_correct',     aa.is_correct,
           'marks_awarded',  aa.marks_awarded,
           'explanation',    case when v_exam.show_explanation_after
                                  then q.explanation end
         ) order by eq.sort_order), '[]'::jsonb)
    into v_breakdown
  from public.exam_questions eq
  join public.questions q on q.id = eq.question_id
  left join public.attempt_answers aa
    on aa.attempt_id = p_attempt_id and aa.question_id = eq.question_id
  where eq.exam_id = v_attempt.exam_id;

  return jsonb_build_object(
    'attempt_id',       p_attempt_id,
    'score',            v_score,
    'total_marks',      v_total,
    'correct_count',    v_correct,
    'wrong_count',      v_wrong,
    'unanswered_count', v_unanswered,
    'breakdown',        v_breakdown
  );
end;
$$;

revoke all on function public.submit_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_attempt(uuid, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- Seed: আলিম ২০২৭ subjects (published so the site can list them at once)
-- ----------------------------------------------------------------------------
insert into public.subjects (slug, name_bn, name_en, description, icon, class_year, sort_order, is_published)
values
  ('quran',     'কুরআন',     'Al-Quran',  'তাফসির, শানে নুযূল ও তাহকীক প্র্যাকটিস।', '📖', 2027, 1, true),
  ('hadith',    'হাদিস',     'Al-Hadith', 'নির্বাচিত হাদিস, ব্যাখ্যা ও শিক্ষা।',       '🕌', 2027, 2, true),
  ('arabic-1',  'আরবি ১ম',   'Arabic 1st','গদ্য, পদ্য ও অনুবাদ অনুশীলন।',             '🔤', 2027, 3, true),
  ('arabic-2',  'আরবি ২য়',  'Arabic 2nd','সরফ, নাহু ও আরবি ব্যাকরণ।',               '✒️', 2027, 4, true),
  ('fiqh',      'ফিকহ',      'Fiqh',      'ইবাদত ও মুআমালাতের মাসআলা।',               '⚖️', 2027, 5, true),
  ('english',   'ইংরেজি',    'English',   'Grammar, writing ও board প্রশ্নের কৌশল।',  '🇬🇧', 2027, 6, true),
  ('bangla',    'বাংলা',     'Bangla',    'সাহিত্য, ব্যাকরণ ও নির্মিতি।',              '🇧🇩', 2027, 7, true),
  ('ict',       'ICT',       'ICT',       'তথ্য ও যোগাযোগ প্রযুক্তি, অধ্যায়ভিত্তিক।',  '💻', 2027, 8, true)
on conflict (slug) do update
  set name_bn = excluded.name_bn,
      name_en = excluded.name_en,
      description = excluded.description,
      icon = excluded.icon,
      class_year = excluded.class_year,
      sort_order = excluded.sort_order,
      is_published = excluded.is_published;

-- ============================================================================
-- AFTER FIRST LOGIN as the owner, run this ONE line (uncomment it):
--
-- update public.profiles set role = 'owner'
-- where email = 'qarisaidiahmed2@gmail.com';
--
-- Verify:  select id, email, role from public.profiles;
-- ============================================================================
