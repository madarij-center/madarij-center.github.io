-- 12: проверка — какие ключи разрешено сохранять в таблицу school (нужно для «Сиры для детей»)
-- Запустить: Supabase → SQL Editor → вставить → Run, прислать скрин результата
select 'ограничение' as что, conname as имя, pg_get_constraintdef(oid) as правило
  from pg_constraint where conrelid = 'public.school'::regclass
union all
select 'политика', policyname, coalesce(with_check, qual)
  from pg_policies where schemaname = 'public' and tablename = 'school';
