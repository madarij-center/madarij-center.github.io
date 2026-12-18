-- 13: заметки учителя ученику (после урока или общие) — приходят в кабинет ученика, видит родитель
-- Запустить один раз: Supabase → SQL Editor → вставить всё → Run

create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  student_id  text not null references public.members(id) on delete cascade,
  author_id   text not null default public.my_id() references public.members(id) on delete cascade,
  author_name text,
  kind        text not null default 'general' check (kind in ('lesson','general')),
  subject     text,
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index if not exists notes_student_idx on public.notes (student_id, created_at desc);

alter table public.notes enable row level security;

drop policy if exists notes_read   on public.notes;
drop policy if exists notes_write  on public.notes;
drop policy if exists notes_seen   on public.notes;
drop policy if exists notes_delete on public.notes;

-- читать: сам ученик (и родитель под его входом) или учитель/админ
create policy notes_read on public.notes for select
  using (student_id = public.my_id() or public.is_staff());
-- писать: только учитель/админ и только от своего имени
create policy notes_write on public.notes for insert
  with check (public.is_staff() and author_id = public.my_id());
-- отметить «прочитано»: только сам ученик
create policy notes_seen on public.notes for update
  using (student_id = public.my_id()) with check (student_id = public.my_id());
-- удалить: автор или админ
create policy notes_delete on public.notes for delete
  using (author_id = public.my_id() or public.is_admin());

revoke update on public.notes from authenticated;
grant select, insert, delete on public.notes to authenticated;
grant update (read_at) on public.notes to authenticated;

select 'готово' as статус, count(*) as заметок from public.notes;
