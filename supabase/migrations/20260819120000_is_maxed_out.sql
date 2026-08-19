ALTER TABLE template_exercises
  ADD COLUMN is_maxed_out BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE session_exercises
  ADD COLUMN is_maxed_out BOOLEAN NOT NULL DEFAULT false;
