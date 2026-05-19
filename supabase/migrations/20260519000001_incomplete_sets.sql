-- Allow sets.completed_at to be NULL.
-- NULL means the set has been saved to DB but not yet completed by the user.
-- Existing rows keep their completed_at timestamp and remain "completed".
ALTER TABLE sets
  ALTER COLUMN completed_at DROP NOT NULL;

-- Index to keep completed-set queries fast after the constraint change.
CREATE INDEX idx_sets_session_exercise_completed
  ON sets(session_exercise_id, completed_at)
  WHERE completed_at IS NOT NULL;
