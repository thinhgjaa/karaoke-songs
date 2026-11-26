-- =====================================================================
-- MIGRATION 0004: Hàm save_song lưu bài hát + tag TRỌN GÓI (1 transaction)
--   - Thêm mới hoặc cập nhật bài hát và toàn bộ ca sĩ / thể loại / tâm trạng
--     trong cùng một lần gọi. Lỗi ở bất kỳ bước nào => rollback, không ghi gì.
--   - Client tự sinh id (uuid) cho bài mới, nên bấm "Lưu" lại sau khi mất mạng
--     chỉ cập nhật đúng bài đó chứ không tạo bài trùng (idempotent).
--   - SECURITY INVOKER: chạy bằng quyền người đăng nhập => RLS vẫn áp dụng.
-- Cách dùng: Supabase Dashboard -> SQL Editor -> New query
--            -> paste toàn bộ file này -> Run (chạy 1 lần duy nhất,
--            sau khi đã chạy 0003_artists_table.sql)
-- =====================================================================

create or replace function public.save_song(
  p_id          uuid,
  p_title       text,
  p_youtube_url text,
  p_lyrics      text,
  p_notes       text,
  p_rating      integer,
  p_is_duet     boolean,
  p_artist_ids  uuid[],
  p_genre_ids   uuid[],
  p_mood_ids    uuid[]
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_artist_ids uuid[] := coalesce(p_artist_ids, '{}');
  v_genre_ids  uuid[] := coalesce(p_genre_ids, '{}');
  v_mood_ids   uuid[] := coalesce(p_mood_ids, '{}');
  v_created_at timestamptz;
begin
  if p_id is null then
    raise exception 'Thiếu id bài hát' using errcode = '22004';
  end if;

  -- 1. Kiểm tra tag có tồn tại và thuộc về người dùng hiện tại (RLS lọc sẵn)
  if exists (
    select 1 from unnest(v_artist_ids) as x(id)
    where not exists (select 1 from public.artists a where a.id = x.id)
  ) then
    raise exception 'Có ca sĩ không tồn tại hoặc đã bị xóa' using errcode = '23503';
  end if;

  if exists (
    select 1 from unnest(v_genre_ids) as x(id)
    where not exists (select 1 from public.genres g where g.id = x.id)
  ) then
    raise exception 'Có thể loại không tồn tại hoặc đã bị xóa' using errcode = '23503';
  end if;

  if exists (
    select 1 from unnest(v_mood_ids) as x(id)
    where not exists (select 1 from public.moods m where m.id = x.id)
  ) then
    raise exception 'Có tâm trạng không tồn tại hoặc đã bị xóa' using errcode = '23503';
  end if;

  -- 2. Thêm mới hoặc cập nhật bài hát
  insert into public.songs as s (id, title, youtube_url, lyrics, notes, rating, is_duet)
  values (p_id, p_title, coalesce(p_youtube_url, ''), coalesce(p_lyrics, ''),
          coalesce(p_notes, ''), coalesce(p_rating, 0), coalesce(p_is_duet, false))
  on conflict (id) do update
    set title       = excluded.title,
        youtube_url = excluded.youtube_url,
        lyrics      = excluded.lyrics,
        notes       = excluded.notes,
        rating      = excluded.rating,
        is_duet     = excluded.is_duet
  returning s.created_at into v_created_at;

  -- 3. Đồng bộ ca sĩ: xóa cái bị bỏ chọn, thêm cái mới chọn
  delete from public.song_artists
  where song_id = p_id and artist_id <> all (v_artist_ids);

  insert into public.song_artists (song_id, artist_id)
  select p_id, x.id from unnest(v_artist_ids) as x(id)
  on conflict (song_id, artist_id) do nothing;

  -- 4. Đồng bộ thể loại
  delete from public.song_genres
  where song_id = p_id and genre_id <> all (v_genre_ids);

  insert into public.song_genres (song_id, genre_id)
  select p_id, x.id from unnest(v_genre_ids) as x(id)
  on conflict (song_id, genre_id) do nothing;

  -- 5. Đồng bộ tâm trạng
  delete from public.song_moods
  where song_id = p_id and mood_id <> all (v_mood_ids);

  insert into public.song_moods (song_id, mood_id)
  select p_id, x.id from unnest(v_mood_ids) as x(id)
  on conflict (song_id, mood_id) do nothing;

  return jsonb_build_object('id', p_id, 'created_at', v_created_at);
end;
$$;

-- Chỉ người đã đăng nhập mới được gọi hàm
revoke all on function public.save_song(uuid, text, text, text, text, integer, boolean, uuid[], uuid[], uuid[])
  from public, anon;
grant execute on function public.save_song(uuid, text, text, text, text, integer, boolean, uuid[], uuid[], uuid[])
  to authenticated;

-- ---------------------------------------------------------------------
-- GHI NHẬN VERSION ĐÃ CHẠY
-- ---------------------------------------------------------------------
insert into public.schema_migrations (version, name)
values ('0004', 'save_song_rpc');
