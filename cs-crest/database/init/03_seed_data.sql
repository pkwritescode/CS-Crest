-- Default institutional seed data for CS Crest (Pure SQL / SQLite)
-- Run after schema.sql has created the tables

INSERT OR IGNORE INTO academic_years (id, label, start_date, end_date, is_current)
VALUES ('11111111-1111-1111-1111-111111111101', '2026-27', '2026-06-01', '2027-05-31', 1);

INSERT OR IGNORE INTO achievement_categories (id, name, slug, icon_key, accent_color, is_active)
VALUES
  ('22222222-2222-2222-2222-222222222201', 'Science & Math', 'science-math', 'flask', '#1E3A8A', 1),
  ('22222222-2222-2222-2222-222222222202', 'Debate & MUN', 'debate-mun', 'message-square', '#7C2D12', 1),
  ('22222222-2222-2222-2222-222222222203', 'Robotics & Tech', 'robotics-tech', 'cpu', '#991B1B', 1),
  ('22222222-2222-2222-2222-222222222204', 'Athletics & Sports', 'athletics-sports', 'trophy', '#B45309', 1),
  ('22222222-2222-2222-2222-222222222205', 'Performing Arts', 'performing-arts', 'music', '#6D28D9', 1),
  ('22222222-2222-2222-2222-222222222206', 'Community Service', 'community-service', 'heart-handshake', '#065F46', 1);
