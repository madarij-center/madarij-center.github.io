-- 14: новости, статьи и материалы для сайта центра (пишут админы, читают все)
-- Запустить один раз: Supabase → SQL Editor → вставить всё → Run. Можно запускать повторно: ничего не удалится.

create table if not exists public.site_posts (
  id           text primary key check (id ~ '^[a-z0-9-]{4,60}$'),
  kind         text not null check (kind in ('news','article','material')),
  div          text not null default 'school' check (div in ('school','sadik','madrasa','markaz')),
  cat          text not null default '' check (char_length(cat) <= 60),
  title        text not null default '' check (char_length(title) <= 140),
  lead         text not null default '' check (char_length(lead) <= 400),
  body         text not null default '' check (char_length(body) <= 120000),
  author       text not null default '' check (char_length(author) <= 80),
  sources      text not null default '' check (char_length(sources) <= 4000),
  cover        text not null default '' check (char_length(cover) <= 500),
  file         text not null default '' check (char_length(file) <= 500),
  file_name    text not null default '' check (char_length(file_name) <= 160),
  link         text not null default '' check (link = '' or link ~ '^https://'),
  status       text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists site_posts_pub_idx on public.site_posts (status, published_at desc);

drop trigger if exists touch on public.site_posts;
create trigger touch before update on public.site_posts for each row execute function public.touch_updated_at();

alter table public.site_posts enable row level security;
drop policy if exists site_posts_read   on public.site_posts;
drop policy if exists site_posts_insert on public.site_posts;
drop policy if exists site_posts_update on public.site_posts;
drop policy if exists site_posts_delete on public.site_posts;
drop policy if exists site_posts_admin  on public.site_posts;
-- читать: все — только то, что показано на сайте; черновики видят только админы
create policy site_posts_read   on public.site_posts for select to anon, authenticated using (status = 'published');
create policy site_posts_admin  on public.site_posts for select to authenticated using (public.is_admin());
-- писать, менять и удалять: только админы
create policy site_posts_insert on public.site_posts for insert to authenticated with check (public.is_admin());
create policy site_posts_update on public.site_posts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy site_posts_delete on public.site_posts for delete to authenticated using (public.is_admin());

revoke all on public.site_posts from anon, authenticated;
grant select on public.site_posts to anon, authenticated;
grant insert, update, delete on public.site_posts to authenticated;

-- место для фотографий и файлов: смотреть могут все, загружать и удалять — только админы
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site', 'site', true, 26214400, array[
  'image/webp','image/jpeg','image/png','application/pdf','audio/mpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists site_files_read   on storage.objects;
drop policy if exists site_files_insert on storage.objects;
drop policy if exists site_files_delete on storage.objects;
create policy site_files_read   on storage.objects for select to authenticated using (bucket_id = 'site' and public.is_admin());
create policy site_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'site' and public.is_admin());
create policy site_files_delete on storage.objects for delete to authenticated using (bucket_id = 'site' and public.is_admin());

select 'готово' as статус, count(*) as записей from public.site_posts;
