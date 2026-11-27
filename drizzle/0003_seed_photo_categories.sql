-- Default gallery categories (matches seedCategories in src/data/site.ts). Existing rows are left alone.
INSERT INTO "photo_categories" ("slug", "name", "sort") VALUES
  ('pre-debut', 'Pre-debut', 0),
  ('creative', 'Creative', 1),
  ('prenup', 'Prenup', 2),
  ('street-style', 'Street style', 3),
  ('cosplay', 'Cosplay', 4)
ON CONFLICT ("slug") DO NOTHING;
