-- 15: домашние работы — ученица сдаёт фото тетради или файл, учитель смотрит и отвечает
-- Запустить один раз: Supabase → SQL Editor → вставить всё → Run

create table if not exists public.homework (
  id          uuid primary key default gen_random_uuid(),
  student_id  text not null default public.my_id() references public.members(id) on delete cascade,
  class_id    text,
  subject     text,
  lesson      text,
  note        text check (note is null or char_length(note) <= 600),
  files       jsonb not null default '[]'::jsonb,
  status      text not null default 'new' check (status in ('new','ok','redo')),
  reply       text check (reply is null or char_length(reply) <= 400),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists homework_student_idx on public.homework (student_id, created_at desc);
create index if not exists homework_class_idx   on public.homework (class_id, created_at desc);

alter table public.homework enable row level security;
drop policy if exists hw_read   on public.homework;
drop policy if exists hw_insert on public.homework;
drop policy if exists hw_review on public.homework;
drop policy if exists hw_delete on public.homework;

-- читать: сама ученица (и родитель под её входом) или учитель/админ
create policy hw_read on public.homework for select
  using (student_id = public.my_id() or public.is_staff());
-- сдать: только сама ученица и только от своего имени
create policy hw_insert on public.homework for insert
  with check (student_id = public.my_id());
-- ответить (принять / доработать): учитель или админ
create policy hw_review on public.homework for update
  using (public.is_staff()) with check (public.is_staff());
-- удалить: админ
create policy hw_delete on public.homework for delete
  using (public.is_admin());

revoke update on public.homework from authenticated;
grant select, insert, delete on public.homework to authenticated;
grant update (status, reply, reviewed_by, reviewed_at) on public.homework to authenticated;

-- хранилище файлов: закрытое, до 20 МБ на файл
insert into storage.buckets (id, name, public, file_size_limit)
values ('homework', 'homework', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

drop policy if exists hw_files_insert on storage.objects;
drop policy if exists hw_files_read   on storage.objects;
drop policy if exists hw_files_delete on storage.objects;
-- загружать: ученица только в свою папку (homework/<её id>/...)
create policy hw_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'homework' and (storage.foldername(name))[1] = public.my_id());
-- смотреть: сама ученица (свои файлы) или учитель/админ
create policy hw_files_read on storage.objects for select to authenticated
  using (bucket_id = 'homework' and ((storage.foldername(name))[1] = public.my_id() or public.is_staff()));
-- удалять: админ
create policy hw_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'homework' and public.is_admin());

select 'готово' as статус, count(*) as работ from public.homework;
