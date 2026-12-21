-- Row counts and totals, for comparing two databases. Leaves out the push
-- tables, which aren't moved: devices subscribe again by themselves.
SELECT name, value FROM (
  SELECT 'profiles' AS name, count(*)::text AS value FROM profiles
  UNION ALL SELECT 'body_weight_logs', count(*)::text FROM body_weight_logs
  UNION ALL SELECT 'exercises', count(*)::text FROM exercises
  UNION ALL SELECT 'workout_templates', count(*)::text FROM workout_templates
  UNION ALL SELECT 'template_exercises', count(*)::text FROM template_exercises
  UNION ALL SELECT 'weekly_schedule', count(*)::text FROM weekly_schedule
  UNION ALL SELECT 'workout_sessions', count(*)::text FROM workout_sessions
  UNION ALL SELECT 'session_exercises', count(*)::text FROM session_exercises
  UNION ALL SELECT 'sets', count(*)::text FROM sets
  UNION ALL SELECT 'personal_records', count(*)::text FROM personal_records
  UNION ALL SELECT 'sum: set volume', trim_scale(sum(weight * reps))::text FROM sets
  UNION ALL SELECT 'sum: session volume', trim_scale(sum(total_volume))::text FROM workout_sessions
  UNION ALL SELECT 'first workout', (min(started_at) AT TIME ZONE 'UTC')::text FROM workout_sessions
  UNION ALL SELECT 'last workout', (max(started_at) AT TIME ZONE 'UTC')::text FROM workout_sessions
) AS totals
ORDER BY name;
