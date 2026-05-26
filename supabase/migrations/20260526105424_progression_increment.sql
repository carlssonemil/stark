ALTER TABLE template_exercises
  ADD COLUMN progression_increment NUMERIC NOT NULL DEFAULT 2.5;

ALTER TABLE session_exercises
  ADD COLUMN progression_increment NUMERIC NOT NULL DEFAULT 2.5;
