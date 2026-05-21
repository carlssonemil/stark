ALTER TABLE session_exercises ADD COLUMN rest_seconds INT NOT NULL DEFAULT 120;

-- Merge a single key into profiles.preferences without overwriting other keys
CREATE OR REPLACE FUNCTION set_profile_preference(p_key TEXT, p_value JSONB)
RETURNS void LANGUAGE sql SECURITY INVOKER AS $$
  UPDATE profiles
  SET preferences = jsonb_set(preferences, ARRAY[p_key], p_value)
  WHERE id = auth.uid();
$$;
