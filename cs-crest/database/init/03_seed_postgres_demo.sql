INSERT INTO academic_years (id, label, start_date, end_date, is_current)
VALUES
  ('11111111-1111-4111-8111-111111111101', '2026-27', '2026-06-01', '2027-05-31', true);

INSERT INTO achievement_categories (id, name, slug, icon_key, accent_color, is_active)
VALUES
  ('22222222-2222-4222-8222-222222222201', 'Science & Math', 'science-math', 'flask', '#1E3A8A', true),
  ('22222222-2222-4222-8222-222222222202', 'Debate & MUN', 'debate-mun', 'message-square', '#7C2D12', true),
  ('22222222-2222-4222-8222-222222222203', 'Robotics & Tech', 'robotics-tech', 'cpu', '#991B1B', true),
  ('22222222-2222-4222-8222-222222222204', 'Athletics & Sports', 'athletics-sports', 'trophy', '#B45309', true),
  ('22222222-2222-4222-8222-222222222205', 'Performing Arts', 'performing-arts', 'music', '#6D28D9', true),
  ('22222222-2222-4222-8222-222222222206', 'Community Service', 'community-service', 'heart-handshake', '#065F46', true);

INSERT INTO users (id, institutional_id, email, full_name, role, portfolio_theme, can_review_queue, is_active, mfa_enabled)
VALUES
  ('33333333-3333-4333-8333-333333333301', 'STU-2026-014', 'aanya.sharma@cscrest.institutional.edu', 'Aanya Sharma', 'STUDENT', 'executive-obsidian', false, true, false),
  ('33333333-3333-4333-8333-333333333302', 'STU-2026-021', 'arjun.mehta@cscrest.institutional.edu', 'Arjun Mehta', 'STUDENT', 'executive-obsidian', false, true, false),
  ('33333333-3333-4333-8333-333333333303', 'FAC-2021-008', 'marcus.reid@cscrest.institutional.edu', 'Dr. Marcus Reid', 'TEACHER', 'executive-obsidian', true, true, true),
  ('33333333-3333-4333-8333-333333333304', 'ADM-2019-001', 'elena.vance@cscrest.institutional.edu', 'Dr. Elena Vance', 'ADMIN', 'executive-obsidian', true, true, true);

INSERT INTO student_profiles (user_id, roll_number, grade, section, house, academic_focus, portrait_url, portfolio_bio, share_token, share_enabled, enrollment_year)
VALUES
  ('33333333-3333-4333-8333-333333333301', 'CS-11A-014', 'Grade 11', 'A', 'Orion House', 'Robotics, Physics & AI Research', '/src/assets/images/portrait_scholar_aanya_1796489797880.jpg', 'Competitive robotics lead and physics olympiad scholar building low-cost embedded sensing systems.', 'demo_aanya_share_token_2026', true, 2024),
  ('33333333-3333-4333-8333-333333333302', 'CS-12B-021', 'Grade 12', 'B', 'Vega House', 'Pure Mathematics, MUN & Debate', '/src/assets/images/portrait_scholar_rohan_1796489800126.jpg', 'Model UN secretary-general and national math finalist interested in public policy and game theory.', 'demo_arjun_share_token_2026', true, 2023);

INSERT INTO category_routing_matrix (id, category_id, verifier_id, is_primary, department_label)
VALUES
  ('44444444-4444-4444-8444-444444444401', '22222222-2222-4222-8222-222222222201', '33333333-3333-4333-8333-333333333303', true, 'Dept. of Science & Mathematics'),
  ('44444444-4444-4444-8444-444444444402', '22222222-2222-4222-8222-222222222202', '33333333-3333-4333-8333-333333333304', true, 'Dept. of Humanities & Debate'),
  ('44444444-4444-4444-8444-444444444403', '22222222-2222-4222-8222-222222222203', '33333333-3333-4333-8333-333333333303', true, 'Dept. of Robotics & Engineering'),
  ('44444444-4444-4444-8444-444444444404', '22222222-2222-4222-8222-222222222204', '33333333-3333-4333-8333-333333333303', true, 'Dept. of Physical Education'),
  ('44444444-4444-4444-8444-444444444405', '22222222-2222-4222-8222-222222222205', '33333333-3333-4333-8333-333333333304', true, 'Dept. of Performing Arts'),
  ('44444444-4444-4444-8444-444444444406', '22222222-2222-4222-8222-222222222206', '33333333-3333-4333-8333-333333333304', true, 'Office of Civic Leadership');

INSERT INTO od_requests (
  id, od_code, coordinator_id, academic_year_id, category_id,
  event_title, event_type, start_date, end_date, venue, organizing_body,
  escorting_teachers, status, post_event_outcome, prompt_sent_at, confirmed_at, sla_escalated
)
VALUES
  ('55555555-5555-4555-8555-555555555501', 'OD #1049', '33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', 'National Robotics Invitational Finals', 'COMPETITION', '2026-10-12', '2026-10-14', 'IIT Madras Research Park', 'National STEM Federation', 'Dr. Marcus Reid', 'CONFIRMED', 'School team placed 1st Runner-Up in Autonomous Navigation.', NOW() - INTERVAL '10 days', NOW() - INTERVAL '9 days', false),
  ('55555555-5555-4555-8555-555555555502', 'OD #1050', '33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'Inter-State Youth Model UN', 'MUN', '2026-12-10', '2026-12-12', 'Civic Convention Center', 'Global Youth Forum', 'Dr. Elena Vance', 'AWAITING_CONFIRMATION', NULL, NOW() - INTERVAL '3 days', NULL, true);

INSERT INTO od_roster_students (id, od_request_id, student_id, attendance_status, individual_outcome)
VALUES
  ('66666666-6666-4666-8666-666666666601', '55555555-5555-4555-8555-555555555501', '33333333-3333-4333-8333-333333333301', 'CONFIRMED', 'Best Embedded Design Award'),
  ('66666666-6666-4666-8666-666666666602', '55555555-5555-4555-8555-555555555502', '33333333-3333-4333-8333-333333333302', 'STAGED', NULL);

INSERT INTO external_achievements (
  id, student_id, academic_year_id, category_id, assigned_verifier_id,
  title, organizing_body, achievement_date, achievement_level, award_position,
  description, evidence_external_url, status, verifier_remarks, submitted_at, reviewed_at
)
VALUES
  ('77777777-7777-4777-8777-777777777701', '33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', '33333333-3333-4333-8333-333333333303', 'Regional Mathematics Olympiad Gold Distinction', 'National Board for Higher Mathematics', '2026-09-18', 'REGIONAL', 'Gold Medal (Top 1%)', 'Ranked 3rd overall across 420 regional qualifiers.', NULL, 'VERIFIED', 'Official merit list confirmed.', NOW() - INTERVAL '14 days', NOW() - INTERVAL '12 days'),
  ('77777777-7777-4777-8777-777777777702', '33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222204', '33333333-3333-4333-8333-333333333303', 'State Inter-School Athletics 400m Finals', 'State Athletics Association', '2026-11-28', 'STATE', 'Silver Medal', 'Clocked 51.4s in the senior boys 400m final heat.', NULL, 'PENDING_VERIFICATION', NULL, NOW() - INTERVAL '2 days', NULL);

INSERT INTO portfolio_entries (
  id, student_id, academic_year_id, category_id, source_type,
  od_request_id, external_achievement_id, title, achievement_level,
  outcome_summary, event_date, verifier_id, provenance_label, gallery_urls, is_revoked
)
VALUES
  ('88888888-8888-4888-8888-888888888801', '33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', 'SCHOOL_OD', '55555555-5555-4555-8555-555555555501', NULL, 'National Robotics Invitational Finals', 'NATIONAL', 'Best Embedded Design Award. School team placed 1st Runner-Up in Autonomous Navigation.', '2026-10-14', '33333333-3333-4333-8333-333333333303', 'School Official (OD #1049)', '["/src/assets/images/ach_robotics_tech_1796532174708.jpg"]'::jsonb, false),
  ('88888888-8888-4888-8888-888888888802', '33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'EXTERNAL_VERIFIED', NULL, '77777777-7777-4777-8777-777777777701', 'Regional Mathematics Olympiad Gold Distinction', 'REGIONAL', 'Gold Medal (Top 1%). Ranked 3rd overall across 420 regional qualifiers.', '2026-09-18', '33333333-3333-4333-8333-333333333303', 'Verified External • Dept. of Science & Mathematics', '["/src/assets/images/ach_science_math_1796532174019.jpg"]'::jsonb, false),
  ('88888888-8888-4888-8888-888888888803', '33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'EXTERNAL_VERIFIED', NULL, NULL, 'Southern Inter-University Debate Open', 'NATIONAL', 'Best Speaker Citation in Parliamentary Finals.', '2026-08-22', '33333333-3333-4333-8333-333333333304', 'Verified External • Dept. of Humanities & Debate', '["/src/assets/images/ach_leadership_civic_1796532176427.jpg"]'::jsonb, false);
