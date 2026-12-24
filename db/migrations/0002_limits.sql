-- Limits on how much one account can save, so that nobody can fill the database
-- for everyone. The browser writes straight to the tables, so only the database
-- can enforce them. Ten years of training fits.

-- ============================================
-- ROW SIZE
-- ============================================

-- Counts the whole row as text, so new columns are covered too. Without this,
-- a single name or number could take many megabytes.
ALTER TABLE profiles ADD CONSTRAINT row_size CHECK (octet_length(profiles::text) <= 4000);
ALTER TABLE body_weight_logs ADD CONSTRAINT row_size CHECK (octet_length(body_weight_logs::text) <= 500);
ALTER TABLE exercises ADD CONSTRAINT row_size CHECK (octet_length(exercises::text) <= 1000);
ALTER TABLE workout_templates ADD CONSTRAINT row_size CHECK (octet_length(workout_templates::text) <= 1000);
ALTER TABLE template_exercises ADD CONSTRAINT row_size CHECK (octet_length(template_exercises::text) <= 1000);
ALTER TABLE weekly_schedule ADD CONSTRAINT row_size CHECK (octet_length(weekly_schedule::text) <= 500);
-- Has room for the longest comment on a workout
ALTER TABLE workout_sessions ADD CONSTRAINT row_size CHECK (octet_length(workout_sessions::text) <= 3000);
ALTER TABLE session_exercises ADD CONSTRAINT row_size CHECK (octet_length(session_exercises::text) <= 500);
ALTER TABLE sets ADD CONSTRAINT row_size CHECK (octet_length(sets::text) <= 500);
ALTER TABLE personal_records ADD CONSTRAINT row_size CHECK (octet_length(personal_records::text) <= 500);
ALTER TABLE push_subscriptions ADD CONSTRAINT row_size CHECK (octet_length(push_subscriptions::text) <= 3000);
ALTER TABLE push_notification_schedule ADD CONSTRAINT row_size CHECK (octet_length(push_notification_schedule::text) <= 500);

-- ============================================
-- NUMBER OF ROWS
-- ============================================

-- For counting someone's sets. Also makes opening and deleting workouts quicker.
CREATE INDEX idx_session_exercises_session ON session_exercises(session_id);

-- Runs once per request, however many rows it adds.
CREATE FUNCTION enforce_row_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me UUID := auth.uid();
  used BIGINT;
BEGIN
  -- Not a user, but the database owner
  IF me IS NULL THEN RETURN NULL; END IF;

  -- One at a time, or requests sent together wouldn't see each other's rows
  PERFORM pg_advisory_xact_lock(hashtextextended(me::text, 0));

  CASE TG_TABLE_NAME
    WHEN 'exercises' THEN
      SELECT count(*) INTO used FROM exercises WHERE created_by = me;
    WHEN 'template_exercises' THEN
      SELECT count(*) INTO used FROM template_exercises te
      JOIN workout_templates t ON t.id = te.template_id
      WHERE t.user_id = me;
    WHEN 'session_exercises' THEN
      SELECT count(*) INTO used FROM session_exercises se
      JOIN workout_sessions ws ON ws.id = se.session_id
      WHERE ws.user_id = me;
    WHEN 'sets' THEN
      SELECT count(*) INTO used FROM sets s
      JOIN session_exercises se ON se.id = s.session_exercise_id
      JOIN workout_sessions ws ON ws.id = se.session_id
      WHERE ws.user_id = me;
    ELSE
      EXECUTE format('SELECT count(*) FROM %I WHERE user_id = $1', TG_TABLE_NAME) INTO used USING me;
  END CASE;

  IF used > TG_ARGV[0]::BIGINT THEN
    RAISE EXCEPTION 'An account can have at most % rows in %', TG_ARGV[0], TG_TABLE_NAME
      USING ERRCODE = 'program_limit_exceeded';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION enforce_row_limit() FROM PUBLIC;

-- The other tables need no limit: their unique keys allow one row per user, per
-- day of the week, or per exercise and kind of record.
CREATE TRIGGER row_limit AFTER INSERT ON body_weight_logs
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(10000);
CREATE TRIGGER row_limit AFTER INSERT ON exercises
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(500);
CREATE TRIGGER row_limit AFTER INSERT ON workout_templates
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(200);
CREATE TRIGGER row_limit AFTER INSERT ON template_exercises
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(5000);
CREATE TRIGGER row_limit AFTER INSERT ON workout_sessions
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(5000);
CREATE TRIGGER row_limit AFTER INSERT ON session_exercises
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(40000);
CREATE TRIGGER row_limit AFTER INSERT ON sets
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(100000);
CREATE TRIGGER row_limit AFTER INSERT ON push_subscriptions
  FOR EACH STATEMENT EXECUTE FUNCTION enforce_row_limit(50);
