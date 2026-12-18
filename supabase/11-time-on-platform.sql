-- 11: время на платформе (часы обучения в кабинете и «сколько был» в админке)
-- Запустить один раз: Supabase → SQL Editor → New query → вставить → Run
alter table public.progress add column if not exists total_min integer not null default 0;
alter table public.progress add column if not exists last_min  integer not null default 0;
-- права не меняются: ребёнок по-прежнему пишет только свою строку progress
