-- App tables, access rules and functions.
--
-- Needs 0000_better_auth.sql (user accounts) and the Neon Data API, which
-- creates auth.uid() and the authenticated role.

-- ============================================
-- ENUMS
-- ============================================

CREATE TYPE unit_preference AS ENUM ('kg', 'lbs');
CREATE TYPE session_status AS ENUM ('active', 'completed', 'cancelled');
CREATE TYPE equipment_type AS ENUM ('barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'smith_machine', 'other');
CREATE TYPE record_type AS ENUM ('max_weight', 'max_reps', 'max_volume', 'max_e1rm');

-- ============================================
-- TABLES
-- ============================================

-- Profiles (extends better_auth."user"). Created by the app during onboarding.
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES better_auth."user"(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  preferred_unit unit_preference NOT NULL DEFAULT 'kg',
  preferred_distance_unit TEXT NOT NULL DEFAULT 'km'
    CHECK (preferred_distance_unit IN ('km', 'mi')),
  onboarded BOOLEAN NOT NULL DEFAULT FALSE,
  preferences JSONB NOT NULL DEFAULT '{
    "default_rest_seconds": 120,
    "theme": "dark",
    "equipment_available": []
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Body weight logs
CREATE TABLE body_weight_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  weight NUMERIC NOT NULL CHECK (weight > 0),
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT
);

-- Exercise library
CREATE TABLE exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  secondary_muscles TEXT[] NOT NULL DEFAULT '{}',
  equipment equipment_type NOT NULL DEFAULT 'other',
  tracking_type TEXT NOT NULL DEFAULT 'weight_reps'
    CHECK (tracking_type IN ('weight_reps', 'duration', 'cardio')),
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT custom_exercise_has_creator CHECK (
    is_default = true OR created_by IS NOT NULL
  )
);

-- Workout templates
CREATE TABLE workout_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  randomize_order BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Exercises within a template
CREATE TABLE template_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  "order" INT NOT NULL,
  superset_group INT,
  target_sets INT NOT NULL DEFAULT 3,
  target_reps TEXT NOT NULL DEFAULT '8-12',
  rest_seconds INT NOT NULL DEFAULT 120,
  progression_increment NUMERIC NOT NULL DEFAULT 2.5,
  is_maxed_out BOOLEAN NOT NULL DEFAULT false,
  notes TEXT
);

-- Weekly schedule
CREATE TABLE weekly_schedule (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  template_id UUID NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
  UNIQUE (user_id, day_of_week)
);

-- Workout sessions
CREATE TABLE workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  template_id UUID REFERENCES workout_templates(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  total_volume NUMERIC,
  rating INT CHECK (rating BETWEEN 1 AND 5),
  rating_comment TEXT,
  notes TEXT,
  status session_status NOT NULL DEFAULT 'active'
);

-- Exercises within a session
CREATE TABLE session_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  "order" INT NOT NULL,
  superset_group INT,
  rest_seconds INT NOT NULL DEFAULT 120,
  progression_increment NUMERIC NOT NULL DEFAULT 2.5,
  is_maxed_out BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- Individual sets. A NULL completed_at means saved but not yet completed.
CREATE TABLE sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_exercise_id UUID NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE,
  set_number INT NOT NULL,
  weight NUMERIC NOT NULL DEFAULT 0,
  reps INT NOT NULL DEFAULT 0,
  rir INT CHECK (rir >= 0),
  is_warmup BOOLEAN NOT NULL DEFAULT false,
  duration_seconds INT CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  distance NUMERIC CHECK (distance IS NULL OR distance >= 0),
  incline NUMERIC,
  completed_at TIMESTAMPTZ DEFAULT now(),
  notes TEXT
);

-- Personal records
CREATE TABLE personal_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  record_type record_type NOT NULL,
  value NUMERIC NOT NULL,
  set_id UUID REFERENCES sets(id) ON DELETE SET NULL,
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, exercise_id, record_type)
);

-- Web Push subscriptions
CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per user. ON CONFLICT (user_id) DO UPDATE replaces stale schedules atomically.
-- Old QStash jobs become no-ops because their notification_id no longer matches.
CREATE TABLE push_notification_schedule (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  notification_id UUID NOT NULL DEFAULT gen_random_uuid(),
  ends_at TIMESTAMPTZ NOT NULL,
  cancelled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_sets_session_exercise ON sets(session_exercise_id, set_number);
CREATE INDEX idx_sets_session_exercise_completed
  ON sets(session_exercise_id, completed_at)
  WHERE completed_at IS NOT NULL;
CREATE INDEX idx_session_exercises_exercise ON session_exercises(exercise_id);
CREATE INDEX idx_workout_sessions_user_date ON workout_sessions(user_id, started_at DESC);
CREATE INDEX idx_body_weight_user_date ON body_weight_logs(user_id, logged_at DESC);
CREATE INDEX idx_exercises_name_search ON exercises USING GIN (to_tsvector('english', name));
CREATE INDEX idx_exercises_muscle_group ON exercises(muscle_group);
CREATE INDEX idx_template_exercises_template ON template_exercises(template_id, "order");
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id);

-- ============================================
-- ROW-LEVEL SECURITY
-- ============================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE body_weight_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE personal_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_notification_schedule ENABLE ROW LEVEL SECURITY;

-- Profiles: users can read/update their own
CREATE POLICY "Users read own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Body weight: users own their data
CREATE POLICY "Users manage own body weight" ON body_weight_logs
  FOR ALL USING (auth.uid() = user_id);

-- Exercises: everyone reads defaults; users read/manage their own custom
CREATE POLICY "Anyone reads default exercises" ON exercises
  FOR SELECT USING (is_default = true);
CREATE POLICY "Users read own exercises" ON exercises
  FOR SELECT USING (auth.uid() = created_by);
CREATE POLICY "Users insert own exercises" ON exercises
  FOR INSERT WITH CHECK (auth.uid() = created_by AND is_default = false);
CREATE POLICY "Users update own exercises" ON exercises
  FOR UPDATE USING (auth.uid() = created_by AND is_default = false);
CREATE POLICY "Users delete own exercises" ON exercises
  FOR DELETE USING (auth.uid() = created_by AND is_default = false);

-- Templates: users own their data
CREATE POLICY "Users manage own templates" ON workout_templates
  FOR ALL USING (auth.uid() = user_id);

-- Template exercises: access through template ownership
CREATE POLICY "Users manage own template exercises" ON template_exercises
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM workout_templates
      WHERE workout_templates.id = template_exercises.template_id
      AND workout_templates.user_id = auth.uid()
    )
  );

-- Weekly schedule: users own their data
CREATE POLICY "Users manage own schedule" ON weekly_schedule
  FOR ALL USING (auth.uid() = user_id);

-- Workout sessions: users own their data
CREATE POLICY "Users manage own sessions" ON workout_sessions
  FOR ALL USING (auth.uid() = user_id);

-- Session exercises: access through session ownership
CREATE POLICY "Users manage own session exercises" ON session_exercises
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM workout_sessions
      WHERE workout_sessions.id = session_exercises.session_id
      AND workout_sessions.user_id = auth.uid()
    )
  );

-- Sets: access through session exercise → session ownership
CREATE POLICY "Users manage own sets" ON sets
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM session_exercises
      JOIN workout_sessions ON workout_sessions.id = session_exercises.session_id
      WHERE session_exercises.id = sets.session_exercise_id
      AND workout_sessions.user_id = auth.uid()
    )
  );

-- Personal records: users own their data
CREATE POLICY "Users manage own records" ON personal_records
  FOR ALL USING (auth.uid() = user_id);

-- Push: users own their data
CREATE POLICY "Users manage own push subscriptions" ON push_subscriptions
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own push schedule" ON push_notification_schedule
  FOR ALL USING (auth.uid() = user_id);

-- ============================================
-- FUNCTIONS & TRIGGERS
-- ============================================

-- Auto-update updated_at timestamps
CREATE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at_profiles
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER set_updated_at_templates
  BEFORE UPDATE ON workout_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Session count per exercise for the current user
CREATE FUNCTION get_exercise_session_counts()
RETURNS TABLE(exercise_id uuid, session_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT se.exercise_id, COUNT(*) AS session_count
  FROM session_exercises se
  JOIN workout_sessions ws ON ws.id = se.session_id
  WHERE ws.user_id = auth.uid()
    AND ws.status = 'completed'
  GROUP BY se.exercise_id;
$$;

-- Merge a single key into profiles.preferences without overwriting other keys.
-- BEGIN ATOMIC looks up auth.uid() now, as the owner. In a quoted body it would
-- be looked up as the caller, and Neon gives them no access to the auth schema.
CREATE FUNCTION set_profile_preference(p_key TEXT, p_value JSONB)
RETURNS void LANGUAGE sql SECURITY INVOKER
BEGIN ATOMIC
  UPDATE profiles
  SET preferences = jsonb_set(preferences, ARRAY[p_key], p_value)
  WHERE id = auth.uid();
END;

-- ============================================
-- GRANTS
-- ============================================

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_exercise_session_counts() TO authenticated;
GRANT EXECUTE ON FUNCTION set_profile_preference(TEXT, JSONB) TO authenticated;
REVOKE ALL ON SCHEMA better_auth FROM PUBLIC;
