-- ============================================================================================
-- DEMO DATA ONLY (Spec §2).
-- Everything below is original placeholder content written for Mezmur's own testing.
-- It contains no real Gospel lyrics and no real artists. Never add real lyrics or real
-- singers here. Ids are fixed so tests and docs can refer to them.
-- ============================================================================================

-- Platform categories ----------------------------------------------------------------------------
insert into public.categories (id, organization_id, slug, name_am, name_en) values
  ('00000000-0000-4000-8000-000000000101', null, 'praise',       'ውዳሴ',       'Praise'),
  ('00000000-0000-4000-8000-000000000102', null, 'worship',      'አምልኮ',      'Worship'),
  ('00000000-0000-4000-8000-000000000103', null, 'prayer',       'ጸሎት',       'Prayer'),
  ('00000000-0000-4000-8000-000000000104', null, 'thanksgiving', 'ምስጋና',      'Thanksgiving'),
  ('00000000-0000-4000-8000-000000000105', null, 'christmas',    'ገና',        'Christmas'),
  ('00000000-0000-4000-8000-000000000106', null, 'easter',       'ትንሣኤ',      'Easter'),
  ('00000000-0000-4000-8000-000000000107', null, 'lords-supper', 'የጌታ እራት',   'Lord''s Supper'),
  ('00000000-0000-4000-8000-000000000108', null, 'children',     'የልጆች',      'Children'),
  ('00000000-0000-4000-8000-000000000109', null, 'wedding',      'ሠርግ',       'Wedding');

-- Demo artist ----------------------------------------------------------------------------------
insert into public.artists (id, organization_id, name_am, name_en, slug, kind, bio) values
  ('00000000-0000-4000-8000-000000000201', null, 'ማሳያ አርቲስት', 'Demo Artist', 'demo-artist', 'group',
   'Placeholder artist for demo content. Not a real person or group.');

-- Demo songs (public, approved, original placeholder text) -------------------------------------
insert into public.songs (
  id, owner_organization_id, title_am, title_en, transliteration, slug, category_id, language,
  visibility, status, rights_status, copyright_owner, license_reference, source_note, approved_at
) values
  ('00000000-0000-4000-8000-000000000301', null, 'ማሳያ መዝሙር ፩', 'Demo Song 1', 'masaya mezmur and',
   'demo-song-1', '00000000-0000-4000-8000-000000000101', 'am',
   'public', 'approved', 'permission_granted', 'Mezmur (demo content)',
   'Original demo content written for Mezmur', 'DEMO DATA — placeholder lyrics for testing.', now()),
  ('00000000-0000-4000-8000-000000000302', null, 'ማሳያ መዝሙር ፪', 'Demo Song 2', 'masaya mezmur hulet',
   'demo-song-2', '00000000-0000-4000-8000-000000000102', 'am',
   'public', 'approved', 'permission_granted', 'Mezmur (demo content)',
   'Original demo content written for Mezmur', 'DEMO DATA — placeholder lyrics for testing.', now()),
  ('00000000-0000-4000-8000-000000000303', null, 'ማሳያ መዝሙር ፫', 'Demo Song 3', 'masaya mezmur sost',
   'demo-song-3', '00000000-0000-4000-8000-000000000101', 'en',
   'public', 'approved', 'permission_granted', 'Mezmur (demo content)',
   'Original demo content written for Mezmur', 'DEMO DATA — placeholder lyrics for testing.', now());

insert into public.song_artists (song_id, artist_id, role) values
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 'primary'),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201', 'primary'),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000201', 'primary');

insert into public.song_sections (id, song_id, type, number, lyrics, sort_order) values
  -- Demo Song 1
  ('00000000-0000-4000-8000-000000000311', '00000000-0000-4000-8000-000000000301', 'verse', 1,
   E'ይህ የማሳያ መዝሙር የመጀመሪያው ቁጥር ነው\nግጥሞች በስክሪኑ ላይ እንዴት እንደሚታዩ ያሳያል\nረጅም መስመሮችም ሳይቆረጡ ይታያሉ', 0),
  ('00000000-0000-4000-8000-000000000312', '00000000-0000-4000-8000-000000000301', 'chorus', null,
   E'ሰላም ለሁላችሁ፣ ይህ የማሳያ አዝማች ነው\nበፀጋና በደስታ እንዘምራለን', 1),
  ('00000000-0000-4000-8000-000000000313', '00000000-0000-4000-8000-000000000301', 'verse', 2,
   E'ይህ ሁለተኛው ቁጥር ነው\nከአዝማቹ በኋላ ይመጣል', 2),
  -- Demo Song 2 (spelling variants for search testing: ኃ / ዓ / ሐ)
  ('00000000-0000-4000-8000-000000000321', '00000000-0000-4000-8000-000000000302', 'verse', 1,
   E'ይህ ሁለተኛው የማሳያ መዝሙር ነው\nኃይልና ብርታት የሚሉ ቃላት ይዟል\nለፍለጋ ሙከራ የተዘጋጀ ነው', 0),
  ('00000000-0000-4000-8000-000000000322', '00000000-0000-4000-8000-000000000302', 'chorus', null,
   E'ዓለም ሁሉ ይስማ፣ ይህ የማሳያ አዝማች ነው\nሐሴት ይሁን በዚህ ቤት', 1),
  ('00000000-0000-4000-8000-000000000323', '00000000-0000-4000-8000-000000000302', 'bridge', null,
   E'ድልድዩ እዚህ ይጀምራል\n---\nከመስመሩ በኋላ አዲስ ስላይድ ይጀምራል', 2),
  -- Demo Song 3 (English)
  ('00000000-0000-4000-8000-000000000331', '00000000-0000-4000-8000-000000000303', 'verse', 1,
   E'This is an original demo song for testing\nIt shows how English lyrics appear on screen', 0),
  ('00000000-0000-4000-8000-000000000332', '00000000-0000-4000-8000-000000000303', 'chorus', null,
   E'Sing it once, sing it twice\nThis placeholder chorus repeats', 1);
