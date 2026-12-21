-- ============================================================
-- Default exercise library
-- ============================================================

-- ── Chest ────────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  -- Barbell
  ('Barbell Bench Press',               'chest', ARRAY['triceps', 'shoulders'],          'barbell',       true),
  ('Incline Barbell Press',             'chest', ARRAY['triceps', 'shoulders'],          'barbell',       true),
  ('Decline Barbell Press',             'chest', ARRAY['triceps', 'shoulders'],          'barbell',       true),
  -- Dumbbell
  ('Dumbbell Bench Press',              'chest', ARRAY['triceps', 'shoulders'],          'dumbbell',      true),
  ('Incline Dumbbell Press',            'chest', ARRAY['triceps', 'shoulders'],          'dumbbell',      true),
  ('Decline Dumbbell Press',            'chest', ARRAY['triceps', 'shoulders'],          'dumbbell',      true),
  ('Dumbbell Fly',                      'chest', ARRAY['shoulders'],                     'dumbbell',      true),
  ('Incline Dumbbell Fly',              'chest', ARRAY['shoulders'],                     'dumbbell',      true),
  -- Cable
  ('Cable Fly',                         'chest', ARRAY['shoulders'],                     'cable',         true),
  ('Low Cable Fly',                     'chest', ARRAY['shoulders'],                     'cable',         true),
  ('High Cable Fly',                    'chest', ARRAY['shoulders'],                     'cable',         true),
  ('Cable Crossover Fly',               'chest', ARRAY['shoulders'],                     'cable',         true),
  -- Machine
  ('Machine Chest Press',               'chest', ARRAY['triceps', 'shoulders'],          'machine',       true),
  ('Machine Bench Press',               'chest', ARRAY['triceps', 'shoulders'],          'machine',       true),
  ('Machine Incline Chest Press',       'chest', ARRAY['triceps', 'shoulders'],          'machine',       true),
  ('Machine Decline Chest Press',       'chest', ARRAY['triceps', 'shoulders'],          'machine',       true),
  ('Machine Fly',                       'chest', ARRAY['shoulders'],                     'machine',       true),
  -- Bodyweight
  ('Push-Up',                           'chest', ARRAY['triceps', 'shoulders', 'core'],  'bodyweight',    true),
  ('Dips',                              'chest', ARRAY['triceps', 'shoulders'],          'bodyweight',    true),
  -- Smith Machine
  ('Smith Machine Bench Press',         'chest', ARRAY['triceps', 'shoulders'],          'smith_machine', true),
  ('Smith Machine Incline Bench Press', 'chest', ARRAY['triceps', 'shoulders'],          'smith_machine', true),
  ('Smith Machine Decline Bench Press', 'chest', ARRAY['triceps', 'shoulders'],          'smith_machine', true),
  -- Band
  ('Band Chest Press',                  'chest', ARRAY['triceps', 'shoulders'],          'band',          true),
  ('Band Push Up',                      'chest', ARRAY['triceps', 'shoulders'],          'band',          true);

-- ── Back ─────────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  -- Barbell
  ('Deadlift',                    'back', ARRAY['hamstrings', 'glutes', 'core'], 'barbell',       true),
  ('Barbell Row',                 'back', ARRAY['biceps', 'core'],               'barbell',       true),
  ('Pendlay Row',                 'back', ARRAY['biceps', 'core'],               'barbell',       true),
  ('T-Bar Row',                   'back', ARRAY['biceps', 'core'],               'barbell',       true),
  ('Good Morning',                'back', ARRAY['hamstrings', 'glutes'],         'barbell',       true),
  ('Rack Pull',                   'back', ARRAY['hamstrings', 'glutes', 'core'], 'barbell',       true),
  ('Trap Bar Deadlift',           'back', ARRAY['hamstrings', 'glutes', 'core'], 'barbell',       true),
  -- Bodyweight
  ('Pull-Up',                     'back', ARRAY['biceps', 'core'],               'bodyweight',    true),
  ('Chin-Up',                     'back', ARRAY['biceps', 'core'],               'bodyweight',    true),
  ('Hyperextension',              'back', ARRAY['glutes', 'hamstrings'],         'bodyweight',    true),
  ('Incline Back Extension',      'back', ARRAY['glutes', 'hamstrings'],         'bodyweight',    true),
  -- Dumbbell
  ('Single-Arm Dumbbell Row',     'back', ARRAY['biceps', 'core'],               'dumbbell',      true),
  ('Dumbbell Row',                'back', ARRAY['biceps', 'core'],               'dumbbell',      true),
  -- Cable
  ('Lat Pulldown',                'back', ARRAY['biceps'],                       'cable',         true),
  ('Wide Grip Lat Pulldown',      'back', ARRAY['biceps'],                       'cable',         true),
  ('Close-Grip Lat Pulldown',     'back', ARRAY['biceps'],                       'cable',         true),
  ('Neutral Grip Lat Pulldown',   'back', ARRAY['biceps'],                       'cable',         true),
  ('Reverse Grip Lat Pulldown',   'back', ARRAY['biceps'],                       'cable',         true),
  ('Single Arm Lat Pulldown',     'back', ARRAY['biceps', 'core'],               'cable',         true),
  ('V-Bar Pulldown',              'back', ARRAY['biceps'],                       'cable',         true),
  ('Seated Cable Row',            'back', ARRAY['biceps', 'core'],               'cable',         true),
  ('Cable Row',                   'back', ARRAY['biceps', 'core'],               'cable',         true),
  ('Single Arm Cable Row',        'back', ARRAY['biceps', 'core'],               'cable',         true),
  ('Face Pull',                   'back', ARRAY['shoulders'],                    'cable',         true),
  ('Straight-Arm Pulldown',       'back', ARRAY['core'],                         'cable',         true),
  -- Machine
  ('Machine Row',                 'back', ARRAY['biceps'],                       'machine',       true),
  ('Chest-Supported Row',         'back', ARRAY['biceps'],                       'machine',       true),
  ('Assisted Pull Up',            'back', ARRAY['biceps', 'core'],               'machine',       true),
  ('Machine Pull Over',           'back', ARRAY['chest'],                        'machine',       true),
  ('Machine Back Extension',      'back', ARRAY['glutes', 'hamstrings'],         'machine',       true),
  ('Machine High Row',            'back', ARRAY['biceps'],                       'machine',       true),
  ('Machine Iso Row',             'back', ARRAY['biceps'],                       'machine',       true),
  -- Smith Machine
  ('Smith Machine Row',           'back', ARRAY['biceps', 'core'],               'smith_machine', true),
  ('Smith Machine Bent Over Row', 'back', ARRAY['biceps', 'core'],               'smith_machine', true),
  ('Smith Machine Incline Row',   'back', ARRAY['biceps'],                       'smith_machine', true),
  -- Kettlebell
  ('Kettlebell Deadlift',         'back', ARRAY['hamstrings', 'glutes', 'core'], 'kettlebell',    true),
  ('Kettlebell Single Arm Row',   'back', ARRAY['biceps', 'core'],               'kettlebell',    true),
  -- Band
  ('Band Row',                    'back', ARRAY['biceps'],                       'band',          true),
  ('Band Deadlift',               'back', ARRAY['hamstrings', 'glutes'],         'band',          true);

-- ── Shoulders ────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  -- Barbell
  ('Overhead Press',            'shoulders', ARRAY['triceps', 'core'],         'barbell',       true),
  ('Seated Overhead Press',     'shoulders', ARRAY['triceps'],                 'barbell',       true),
  ('Upright Row',               'shoulders', ARRAY['biceps', 'traps'],         'barbell',       true),
  -- Dumbbell
  ('Dumbbell Shoulder Press',   'shoulders', ARRAY['triceps'],                 'dumbbell',      true),
  ('Arnold Press',              'shoulders', ARRAY['triceps'],                 'dumbbell',      true),
  ('Lateral Raise',             'shoulders', ARRAY[]::text[],                  'dumbbell',      true),
  ('Dumbbell Front Raise',      'shoulders', ARRAY[]::text[],                  'dumbbell',      true),
  ('Rear Delt Fly',             'shoulders', ARRAY['back'],                    'dumbbell',      true),
  -- Cable
  ('Cable Lateral Raise',       'shoulders', ARRAY[]::text[],                  'cable',         true),
  ('Cable Archer Pull',         'shoulders', ARRAY['back', 'core'],            'cable',         true),
  ('Cable Upright Row',         'shoulders', ARRAY['biceps', 'traps'],         'cable',         true),
  -- Machine
  ('Reverse Pec Deck',          'shoulders', ARRAY['back'],                    'machine',       true),
  ('Machine Shoulder Press',    'shoulders', ARRAY['triceps'],                 'machine',       true),
  ('Machine Rear Delt Fly',     'shoulders', ARRAY['back'],                    'machine',       true),
  ('Machine Lateral Raise',     'shoulders', ARRAY[]::text[],                  'machine',       true),
  -- Smith Machine
  ('Smith Machine Overhead Press', 'shoulders', ARRAY['triceps'],              'smith_machine', true),
  -- Kettlebell
  ('Kettlebell Press',          'shoulders', ARRAY['triceps', 'core'],         'kettlebell',    true),
  ('Kettlebell Arnold Press',   'shoulders', ARRAY['triceps'],                 'kettlebell',    true),
  ('Kettlebell Clean',          'shoulders', ARRAY['legs', 'back', 'core'],    'kettlebell',    true),
  ('Kettlebell Snatch',         'shoulders', ARRAY['back', 'legs', 'core'],    'kettlebell',    true),
  -- Band
  ('Band Pull Apart',           'shoulders', ARRAY['traps', 'back'],           'band',          true),
  ('Band Face Pull',            'shoulders', ARRAY['back'],                    'band',          true),
  ('Band Overhead Press',       'shoulders', ARRAY['triceps'],                 'band',          true),
  ('Band Lateral Raise',        'shoulders', ARRAY[]::text[],                  'band',          true);

-- ── Traps ─────────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  ('Barbell Shrug',              'traps', ARRAY[]::text[],              'barbell',       true),
  ('Trap Bar Shrug',             'traps', ARRAY[]::text[],              'barbell',       true),
  ('Dumbbell Shrug',             'traps', ARRAY[]::text[],              'dumbbell',      true),
  ('Cable Shrug',                'traps', ARRAY[]::text[],              'cable',         true),
  ('Machine Shrug',              'traps', ARRAY[]::text[],              'machine',       true),
  ('Smith Machine Shrug',        'traps', ARRAY[]::text[],              'smith_machine', true),
  ('Smith Machine Upright Row',  'traps', ARRAY['shoulders', 'biceps'], 'smith_machine', true),
  ('Kettlebell Shrug',           'traps', ARRAY[]::text[],              'kettlebell',    true),
  ('Band Shrug',                 'traps', ARRAY[]::text[],              'band',          true);

-- ── Biceps ───────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  -- Barbell
  ('Barbell Curl',                      'biceps', ARRAY[]::text[],   'barbell',    true),
  ('EZ-Bar Curl',                       'biceps', ARRAY[]::text[],   'barbell',    true),
  ('Barbell Pause Curl',                'biceps', ARRAY[]::text[],   'barbell',    true),
  ('Reverse Barbell Curl',              'biceps', ARRAY['forearms'], 'barbell',    true),
  ('Seated Barbell Curl',               'biceps', ARRAY[]::text[],   'barbell',    true),
  -- Dumbbell
  ('Dumbbell Curl',                     'biceps', ARRAY[]::text[],   'dumbbell',   true),
  ('Hammer Curl',                       'biceps', ARRAY['forearms'], 'dumbbell',   true),
  ('Incline Dumbbell Curl',             'biceps', ARRAY[]::text[],   'dumbbell',   true),
  ('Concentration Curl',                'biceps', ARRAY[]::text[],   'dumbbell',   true),
  ('Incline Hammer Curl',               'biceps', ARRAY['forearms'], 'dumbbell',   true),
  ('Seated Dumbbell Curl',              'biceps', ARRAY[]::text[],   'dumbbell',   true),
  ('Single Arm Preacher Curl',          'biceps', ARRAY[]::text[],   'dumbbell',   true),
  ('Cross Body Hammer Curls',           'biceps', ARRAY['forearms'], 'dumbbell',   true),
  -- Cable
  ('Cable Bicep Curl',                  'biceps', ARRAY[]::text[],   'cable',      true),
  ('Cable Rope Hammer Curls',           'biceps', ARRAY['forearms'], 'cable',      true),
  ('Behind the Back Cable Bicep Curl',  'biceps', ARRAY['forearms'], 'cable',      true),
  ('Single Arm Cable Bicep Curl',       'biceps', ARRAY[]::text[],   'cable',      true),
  ('Single Arm Cable Rope Hammer Curl', 'biceps', ARRAY['forearms'], 'cable',      true),
  -- Machine
  ('Preacher Curl',                     'biceps', ARRAY[]::text[],   'machine',    true),
  ('Machine Bicep Curl',                'biceps', ARRAY[]::text[],   'machine',    true),
  ('Single Arm Machine Curl',           'biceps', ARRAY[]::text[],   'machine',    true),
  -- Kettlebell
  ('Kettlebell Curl',                   'biceps', ARRAY[]::text[],   'kettlebell', true),
  -- Band
  ('Band Bicep Curl',                   'biceps', ARRAY[]::text[],   'band',       true),
  ('Band Hammer Curl',                  'biceps', ARRAY['forearms'], 'band',       true);

-- ── Triceps ──────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  -- Barbell
  ('Skull Crusher',                          'triceps', ARRAY[]::text[],             'barbell',       true),
  ('EZ-Bar Skull Crusher',                   'triceps', ARRAY[]::text[],             'barbell',       true),
  ('Close-Grip Bench Press',                 'triceps', ARRAY['chest', 'shoulders'], 'barbell',       true),
  -- Dumbbell
  ('Dumbbell Overhead Extension',            'triceps', ARRAY[]::text[],             'dumbbell',      true),
  ('Tricep Kickback',                        'triceps', ARRAY[]::text[],             'dumbbell',      true),
  ('Dumbbell Skullcrusher',                  'triceps', ARRAY[]::text[],             'dumbbell',      true),
  ('Single Arm Dumbbell Tricep Extension',   'triceps', ARRAY[]::text[],             'dumbbell',      true),
  -- Cable
  ('Cable Tricep Pushdown',                  'triceps', ARRAY[]::text[],             'cable',         true),
  ('Cable Rope Tricep Extension',            'triceps', ARRAY[]::text[],             'cable',         true),
  ('Overhead Tricep Extension',              'triceps', ARRAY[]::text[],             'cable',         true),
  ('Cable Crossbody Tricep Extension',       'triceps', ARRAY[]::text[],             'cable',         true),
  ('Lateral Cable Tricep Extension',         'triceps', ARRAY[]::text[],             'cable',         true),
  ('Single Arm High Cable Tricep Extension', 'triceps', ARRAY[]::text[],             'cable',         true),
  -- Machine
  ('Machine Tricep Press',                   'triceps', ARRAY[]::text[],             'machine',       true),
  ('Machine Tricep Dip',                     'triceps', ARRAY['chest', 'shoulders'], 'machine',       true),
  ('Machine Tricep Extension',               'triceps', ARRAY[]::text[],             'machine',       true),
  ('Assisted Dip',                           'triceps', ARRAY['chest', 'shoulders'], 'machine',       true),
  -- Bodyweight
  ('Bench Dip',                              'triceps', ARRAY['chest', 'shoulders'], 'bodyweight',    true),
  -- Smith Machine
  ('Smith Machine Close Grip Bench',         'triceps', ARRAY['chest', 'shoulders'], 'smith_machine', true),
  -- Band
  ('Band Tricep Pushdown',                   'triceps', ARRAY[]::text[],             'band',          true),
  ('Band Overhead Tricep Extension',         'triceps', ARRAY[]::text[],             'band',          true);

-- ── Legs ─────────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  -- Barbell
  ('Barbell Squat',                 'legs', ARRAY['glutes', 'core'],               'barbell',       true),
  ('Front Squat',                   'legs', ARRAY['glutes', 'core'],               'barbell',       true),
  ('Low Bar Squat',                 'legs', ARRAY['glutes', 'hamstrings', 'core'], 'barbell',       true),
  ('Barbell Lunge',                 'legs', ARRAY['glutes', 'core'],               'barbell',       true),
  ('Box Squat',                     'legs', ARRAY['glutes', 'core'],               'barbell',       true),
  -- Dumbbell
  ('Goblet Squat',                  'legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  ('Bulgarian Split Squat',         'legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  ('Dumbbell Lunge',                'legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  ('Walking Lunge',                 'legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  ('Step-Up',                       'legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  ('Dumbbell Bulgarian Split Squat','legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  ('Dumbbell Squat',                'legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  ('Dumbbell Sumo Squat',           'legs', ARRAY['glutes', 'core'],               'dumbbell',      true),
  -- Machine
  ('Leg Press',                     'legs', ARRAY['glutes'],                       'machine',       true),
  ('Leg Extension',                 'legs', ARRAY[]::text[],                       'machine',       true),
  ('Hack Squat',                    'legs', ARRAY['glutes'],                       'machine',       true),
  ('Machine Hip Adductor',          'legs', ARRAY[]::text[],                       'machine',       true),
  ('Machine Squat',                 'legs', ARRAY['glutes', 'core'],               'machine',       true),
  ('Pendulum Machine Squat',        'legs', ARRAY['glutes', 'core'],               'machine',       true),
  ('Single Leg Leg Extension',      'legs', ARRAY[]::text[],                       'machine',       true),
  -- Bodyweight
  ('Pistol Squat',                  'legs', ARRAY['glutes', 'core'],               'bodyweight',    true),
  ('Air Squats',                    'legs', ARRAY['glutes', 'core'],               'bodyweight',    true),
  ('Lunge',                         'legs', ARRAY['glutes', 'core'],               'bodyweight',    true),
  ('Reverse Lunge',                 'legs', ARRAY['glutes', 'core'],               'bodyweight',    true),
  ('Sumo Squat',                    'legs', ARRAY['glutes'],                       'bodyweight',    true),
  -- Smith Machine
  ('Smith Machine Squat',           'legs', ARRAY['glutes', 'core'],               'smith_machine', true),
  ('Smith Machine Lunge',           'legs', ARRAY['glutes', 'core'],               'smith_machine', true),
  ('Smith Machine Split Squat',     'legs', ARRAY['glutes', 'core'],               'smith_machine', true),
  ('Smith Machine Front Squat',     'legs', ARRAY['glutes', 'core'],               'smith_machine', true),
  -- Kettlebell
  ('Kettlebell Goblet Squat',       'legs', ARRAY['glutes', 'core'],               'kettlebell',    true),
  ('Kettlebell Front Squat',        'legs', ARRAY['glutes', 'core'],               'kettlebell',    true),
  ('Kettlebell Lunge',              'legs', ARRAY['glutes', 'core'],               'kettlebell',    true),
  ('Kettlebell Sumo Squat',         'legs', ARRAY['glutes', 'core'],               'kettlebell',    true),
  -- Band
  ('Band Squat',                    'legs', ARRAY['glutes', 'core'],               'band',          true);

-- ── Hamstrings ───────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  -- Barbell
  ('Romanian Deadlift',              'hamstrings', ARRAY['glutes', 'back'], 'barbell',       true),
  ('Sumo Deadlift',                  'hamstrings', ARRAY['glutes', 'back'], 'barbell',       true),
  -- Dumbbell
  ('Dumbbell Romanian Deadlift',     'hamstrings', ARRAY['glutes', 'back'], 'dumbbell',      true),
  ('Single-Leg Romanian Deadlift',   'hamstrings', ARRAY['glutes', 'core'], 'dumbbell',      true),
  -- Machine
  ('Leg Curl',                       'hamstrings', ARRAY[]::text[],         'machine',       true),
  ('Seated Leg Curl',                'hamstrings', ARRAY[]::text[],         'machine',       true),
  ('Lying Hamstring Curl',           'hamstrings', ARRAY[]::text[],         'machine',       true),
  ('Glute-Ham Raise',                'hamstrings', ARRAY['glutes'],         'machine',       true),
  -- Bodyweight
  ('Nordic Hamstring Curl',          'hamstrings', ARRAY[]::text[],         'bodyweight',    true),
  -- Smith Machine
  ('Smith Machine Romanian Deadlift','hamstrings', ARRAY['glutes', 'back'], 'smith_machine', true),
  ('Smith Machine Good Morning',     'hamstrings', ARRAY['glutes', 'back'], 'smith_machine', true),
  -- Kettlebell
  ('Kettlebell Romanian Deadlift',   'hamstrings', ARRAY['glutes', 'back'], 'kettlebell',    true),
  -- Band
  ('Band Good Morning',              'hamstrings', ARRAY['glutes', 'back'], 'band',          true),
  ('Band Leg Curl',                  'hamstrings', ARRAY[]::text[],         'band',          true);

-- ── Glutes ───────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  ('Hip Thrust',               'glutes', ARRAY['hamstrings', 'core'],         'barbell',       true),
  ('Dumbbell Hip Thrust',      'glutes', ARRAY['hamstrings'],                 'dumbbell',      true),
  ('Glute Bridge',             'glutes', ARRAY['hamstrings'],                 'bodyweight',    true),
  ('Cable Kickback',           'glutes', ARRAY['hamstrings'],                 'cable',         true),
  ('Machine Hip Abductor',     'glutes', ARRAY[]::text[],                     'machine',       true),
  ('Smith Machine Hip Thrust', 'glutes', ARRAY['hamstrings', 'core'],         'smith_machine', true),
  ('Kettlebell Swing',         'glutes', ARRAY['hamstrings', 'back', 'core'], 'kettlebell',    true),
  ('Kettlebell Hip Thrust',    'glutes', ARRAY['hamstrings'],                 'kettlebell',    true),
  ('Band Lateral Walk',        'glutes', ARRAY['legs'],                       'band',          true),
  ('Band Hip Abduction',       'glutes', ARRAY[]::text[],                     'band',          true),
  ('Band Hip Thrust',          'glutes', ARRAY['hamstrings'],                 'band',          true);

-- ── Calves ───────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  ('Standing Calf Raise',          'calves', ARRAY[]::text[], 'machine',       true),
  ('Seated Calf Raise',            'calves', ARRAY[]::text[], 'machine',       true),
  ('Donkey Calf Raise',            'calves', ARRAY[]::text[], 'machine',       true),
  ('Standing Dumbbell Calf Raise', 'calves', ARRAY[]::text[], 'dumbbell',      true),
  ('Smith Machine Calf Raise',     'calves', ARRAY[]::text[], 'smith_machine', true);

-- ── Core ─────────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, tracking_type, is_default) VALUES
  -- Duration
  ('Plank',                    'core', ARRAY['shoulders'],              'bodyweight', 'duration',    true),
  ('Side Plank',               'core', ARRAY['shoulders'],              'bodyweight', 'duration',    true),
  ('Hollow Hold',              'core', ARRAY[]::text[],                 'bodyweight', 'duration',    true),
  ('Flutter Kicks',            'core', ARRAY['hip_flexors'],            'bodyweight', 'duration',    true),
  ('Band Plank',               'core', ARRAY['shoulders'],              'band',       'duration',    true),
  -- Weight & Reps
  ('Cable Crunch',             'core', ARRAY[]::text[],                 'cable',      'weight_reps', true),
  ('Pallof Press',             'core', ARRAY[]::text[],                 'cable',      'weight_reps', true),
  ('Cable Torso Rotation',     'core', ARRAY[]::text[],                 'cable',      'weight_reps', true),
  ('Hanging Leg Raise',        'core', ARRAY['hip_flexors'],            'bodyweight', 'weight_reps', true),
  ('Toes-to-Bar',              'core', ARRAY['hip_flexors'],            'bodyweight', 'weight_reps', true),
  ('Leg Raise',                'core', ARRAY['hip_flexors'],            'bodyweight', 'weight_reps', true),
  ('Vertical Leg Raise',       'core', ARRAY['hip_flexors'],            'bodyweight', 'weight_reps', true),
  ('Vertical Knee Raise',      'core', ARRAY['hip_flexors'],            'bodyweight', 'weight_reps', true),
  ('Ab Wheel Rollout',         'core', ARRAY['shoulders', 'back'],      'other',      'weight_reps', true),
  ('Crunch',                   'core', ARRAY[]::text[],                 'bodyweight', 'weight_reps', true),
  ('Bicycle Crunch',           'core', ARRAY[]::text[],                 'bodyweight', 'weight_reps', true),
  ('Alternating Heel Touch',   'core', ARRAY[]::text[],                 'bodyweight', 'weight_reps', true),
  ('Scissor Kick',             'core', ARRAY['hip_flexors'],            'bodyweight', 'weight_reps', true),
  ('Dead Bug',                 'core', ARRAY[]::text[],                 'bodyweight', 'weight_reps', true),
  ('Russian Twist',            'core', ARRAY[]::text[],                 'bodyweight', 'weight_reps', true),
  ('Landmine Rotation',        'core', ARRAY['shoulders'],              'barbell',    'weight_reps', true),
  ('Decline Crunch',           'core', ARRAY[]::text[],                 'machine',    'weight_reps', true),
  ('Ab Crunch Machine',        'core', ARRAY[]::text[],                 'machine',    'weight_reps', true),
  ('Torso Rotation',           'core', ARRAY[]::text[],                 'machine',    'weight_reps', true),
  ('Kettlebell Turkish Get-Up','core', ARRAY['shoulders', 'glutes'],    'kettlebell', 'weight_reps', true),
  ('Kettlebell Windmill',      'core', ARRAY['shoulders', 'hamstrings'],'kettlebell', 'weight_reps', true);

-- ── Forearms ─────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, is_default) VALUES
  ('Barbell Wrist Curl',               'forearms', ARRAY[]::text[],       'barbell',    true),
  ('Barbell Reverse Curl',             'forearms', ARRAY['biceps'],       'barbell',    true),
  ('Dumbbell Wrist Curl',              'forearms', ARRAY[]::text[],       'dumbbell',   true),
  ('Dumbbell Reverse Curl',            'forearms', ARRAY['biceps'],       'dumbbell',   true),
  ('Farmer''s Carry',                  'forearms', ARRAY['traps', 'core'],'dumbbell',   true),
  ('Cable Wrist Curl',                 'forearms', ARRAY[]::text[],       'cable',      true),
  ('Cable Reverse Curl',               'forearms', ARRAY['biceps'],       'cable',      true),
  ('Overhand Cable Wrist Curl',        'forearms', ARRAY[]::text[],       'cable',      true),
  ('Overhand Single Cable Wrist Curl', 'forearms', ARRAY[]::text[],       'cable',      true),
  ('Hammer Curl Behind Back',          'forearms', ARRAY['biceps'],       'cable',      true),
  ('Wrist Roller',                     'forearms', ARRAY[]::text[],       'other',      true),
  ('Plate Pinch',                      'forearms', ARRAY[]::text[],       'other',      true),
  ('Kettlebell Farmer''s Carry',       'forearms', ARRAY['traps', 'core'],'kettlebell', true);

-- ── Cardio ───────────────────────────────────────────────────
INSERT INTO exercises (name, muscle_group, secondary_muscles, equipment, tracking_type, is_default) VALUES
  ('Walking - Treadmill',       'cardio', ARRAY[]::text[],         'machine', 'cardio',   true),
  ('Running - Treadmill',       'cardio', ARRAY[]::text[],         'machine', 'cardio',   true),
  ('Cycling - Stationary Bike', 'cardio', ARRAY['legs'],           'machine', 'cardio',   true),
  ('Rowing Machine',            'cardio', ARRAY['back', 'legs'],   'machine', 'cardio',   true),
  ('Stair Climber',             'cardio', ARRAY['glutes', 'legs'], 'machine', 'cardio',   true),
  ('Stair Stepper',             'cardio', ARRAY['legs'],           'machine', 'cardio',   true),
  ('Elliptical',                'cardio', ARRAY['legs'],           'machine', 'cardio',   true),
  ('Jump Rope',                 'cardio', ARRAY['calves'],         'other',   'duration', true);

