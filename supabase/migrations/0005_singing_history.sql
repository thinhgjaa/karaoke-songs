-- =====================================================================
-- MIGRATION 0005: Lịch sử hát (Singing History)
--   - Thêm cột sung_count & last_sung_at vào bảng songs để lọc/sắp xếp nhanh
--     ("Hát nhiều nhất", "Lâu rồi chưa hát", "Mới hát gần đây")
--   - Tạo bảng song_performances lưu từng lần hát kèm mốc thời gian
--   - Tạo hàm RPC record_song_sung(p_song_id) ghi nhận 1 lần hát trọn gói
-- Cách dùng: Supabase Dashboard -> SQL Editor -> New query
--            -> paste toàn bộ file này -> Run (chạy 1 lần duy nhất,
--            sau khi đã chạy 0004_save_song_rpc.sql)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CỘT THỐNG KÊ NHANH TRÊN BẢNG songs
-- ---------------------------------------------------------------------
alter table public.songs
  add column sung_count   integer not null default 0 check (sung_count >= 0),
  add column last_sung_at timestamptz;

comment on column public.songs.sung_count is 'Tổng số lần đã hát bài này';
comment on column public.songs.last_sung_at is 'Thời điểm gần nhất hát bài này';

-- ---------------------------------------------------------------------
-- 2. BẢNG LỊCH SỬ TỪNG LẦN HÁT
-- ---------------------------------------------------------------------
create table public.song_performances (
  id      uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sung_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. INDEX
-- ---------------------------------------------------------------------
create index songs_sung_count_idx        on public.songs (user_id, sung_count desc);
create index songs_last_sung_at_idx      on public.songs (user_id, last_sung_at asc nulls first);
create index song_performances_song_idx  on public.song_performances (song_id, sung_at desc);
create index song_performances_user_idx  on public.song_performances (user_id, sung_at desc);

-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.song_performances enable row level security;

create policy "song_performances_select" on public.song_performances
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "song_performances_insert" on public.song_performances
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.songs s
      where s.id = song_id and s.user_id = (select auth.uid())
    )
  );

create policy "song_performances_delete" on public.song_performances
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.song_performances from anon;

-- ---------------------------------------------------------------------
-- 5. HÀM RPC GHI NHẬN 1 LẦN HÁT (ATOMIC TRANSACTION)
-- ---------------------------------------------------------------------
create or replace function public.record_song_sung(p_song_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now   timestamptz := now();
  v_count integer;
begin
  if p_song_id is null then
    raise exception 'Thiếu id bài hát' using errcode = '22004';
  end if;

  update public.songs
  set sung_count   = sung_count + 1,
      last_sung_at = v_now
  where id = p_song_id
  returning sung_count into v_count;

  if not found then
    raise exception 'Không tìm thấy bài hát hoặc bạn không có quyền' using errcode = 'P0002';
  end if;

  insert into public.song_performances (song_id, sung_at)
  values (p_song_id, v_now);

  return jsonb_build_object(
    'sung_count', v_count,
    'last_sung_at', v_now
  );
end;
$$;

revoke all on function public.record_song_sung(uuid) from public, anon;
grant execute on function public.record_song_sung(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. GHI NHẬN VERSION ĐÃ CHẠY
-- ---------------------------------------------------------------------
insert into public.schema_migrations (version, name)
values ('0005', 'singing_history');
