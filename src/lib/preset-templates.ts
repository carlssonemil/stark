export type PresetExercise = {
  /** Must match exercises.name exactly in the DB */
  name: string;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
};

export type PresetTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  exercises: PresetExercise[];
};

export const PRESET_CATEGORIES = [
  "Push / Pull / Legs",
  "Upper / Lower",
  "Full Body",
  "Specialisation",
] as const;

export const PRESET_TEMPLATES: PresetTemplate[] = [
  // ── Push / Pull / Legs ─────────────────────────────────────
  {
    id: "ppl-push",
    name: "Push Day",
    description: "Chest, shoulders and triceps. Compounds first, isolation to finish.",
    category: "Push / Pull / Legs",
    exercises: [
      { name: "Barbell Bench Press",       targetSets: 4, targetReps: "6-8",  restSeconds: 120 },
      { name: "Incline Dumbbell Press",    targetSets: 3, targetReps: "8-10", restSeconds: 90  },
      { name: "Overhead Press",            targetSets: 3, targetReps: "6-8",  restSeconds: 120 },
      { name: "Lateral Raise",             targetSets: 3, targetReps: "12-15",restSeconds: 60  },
      { name: "Cable Tricep Pushdown",     targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Overhead Tricep Extension", targetSets: 3, targetReps: "10-12",restSeconds: 60  },
    ],
  },
  {
    id: "ppl-pull",
    name: "Pull Day",
    description: "Back and biceps. Heavy pulls to start, curl variations to finish.",
    category: "Push / Pull / Legs",
    exercises: [
      { name: "Deadlift",              targetSets: 3, targetReps: "4-6",  restSeconds: 180 },
      { name: "Pull-Up",               targetSets: 3, targetReps: "6-10", restSeconds: 120 },
      { name: "Barbell Row",           targetSets: 3, targetReps: "6-8",  restSeconds: 90  },
      { name: "Face Pull",             targetSets: 3, targetReps: "12-15",restSeconds: 60  },
      { name: "Barbell Curl",          targetSets: 3, targetReps: "8-10", restSeconds: 60  },
      { name: "Hammer Curl",           targetSets: 3, targetReps: "10-12",restSeconds: 60  },
    ],
  },
  {
    id: "ppl-legs",
    name: "Leg Day",
    description: "Quads, hamstrings, glutes and calves. A complete lower body session.",
    category: "Push / Pull / Legs",
    exercises: [
      { name: "Barbell Squat",         targetSets: 4, targetReps: "6-8",  restSeconds: 180 },
      { name: "Romanian Deadlift",     targetSets: 3, targetReps: "8-10", restSeconds: 120 },
      { name: "Leg Press",             targetSets: 3, targetReps: "10-12",restSeconds: 90  },
      { name: "Leg Extension",         targetSets: 3, targetReps: "12-15",restSeconds: 60  },
      { name: "Leg Curl",              targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Standing Calf Raise",   targetSets: 4, targetReps: "12-15",restSeconds: 60  },
    ],
  },

  // ── Upper / Lower ──────────────────────────────────────────
  {
    id: "ul-upper-a",
    name: "Upper A",
    description: "Strength-focused upper body. Heavy pressing and rowing.",
    category: "Upper / Lower",
    exercises: [
      { name: "Barbell Bench Press",   targetSets: 4, targetReps: "4-6",  restSeconds: 180 },
      { name: "Barbell Row",           targetSets: 4, targetReps: "4-6",  restSeconds: 180 },
      { name: "Overhead Press",        targetSets: 3, targetReps: "6-8",  restSeconds: 120 },
      { name: "Pull-Up",               targetSets: 3, targetReps: "6-8",  restSeconds: 120 },
      { name: "Barbell Curl",          targetSets: 2, targetReps: "8-12", restSeconds: 60  },
      { name: "Cable Tricep Pushdown", targetSets: 2, targetReps: "8-12", restSeconds: 60  },
    ],
  },
  {
    id: "ul-upper-b",
    name: "Upper B",
    description: "Hypertrophy-focused upper body. Moderate weight, higher reps.",
    category: "Upper / Lower",
    exercises: [
      { name: "Incline Dumbbell Press",       targetSets: 4, targetReps: "8-12", restSeconds: 90 },
      { name: "Seated Cable Row",             targetSets: 4, targetReps: "8-12", restSeconds: 90 },
      { name: "Dumbbell Shoulder Press",      targetSets: 3, targetReps: "10-12",restSeconds: 90 },
      { name: "Lat Pulldown",                 targetSets: 3, targetReps: "10-12",restSeconds: 90 },
      { name: "Dumbbell Curl",                targetSets: 3, targetReps: "10-15",restSeconds: 60 },
      { name: "Cable Rope Tricep Extension",  targetSets: 3, targetReps: "10-15",restSeconds: 60 },
    ],
  },
  {
    id: "ul-lower-a",
    name: "Lower A",
    description: "Strength-focused lower body. Squat pattern with an RDL to follow.",
    category: "Upper / Lower",
    exercises: [
      { name: "Barbell Squat",       targetSets: 4, targetReps: "4-6",  restSeconds: 180 },
      { name: "Romanian Deadlift",   targetSets: 3, targetReps: "6-8",  restSeconds: 120 },
      { name: "Leg Press",           targetSets: 3, targetReps: "8-10", restSeconds: 90  },
      { name: "Leg Curl",            targetSets: 3, targetReps: "8-10", restSeconds: 60  },
      { name: "Standing Calf Raise", targetSets: 4, targetReps: "12-15",restSeconds: 60  },
    ],
  },
  {
    id: "ul-lower-b",
    name: "Lower B",
    description: "Hypertrophy-focused lower body. Hinge pattern with isolation work.",
    category: "Upper / Lower",
    exercises: [
      { name: "Deadlift",            targetSets: 3, targetReps: "4-6",  restSeconds: 180 },
      { name: "Bulgarian Split Squat",targetSets:3, targetReps: "8-10", restSeconds: 90  },
      { name: "Leg Extension",       targetSets: 3, targetReps: "12-15",restSeconds: 60  },
      { name: "Leg Curl",            targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Hip Thrust",          targetSets: 3, targetReps: "10-12",restSeconds: 90  },
      { name: "Seated Calf Raise",   targetSets: 4, targetReps: "12-15",restSeconds: 60  },
    ],
  },

  // ── Full Body ──────────────────────────────────────────────
  {
    id: "fb-a",
    name: "Full Body A",
    description: "The classic 5x5 trio. Squat, bench, row.",
    category: "Full Body",
    exercises: [
      { name: "Barbell Squat",         targetSets: 3, targetReps: "5",    restSeconds: 180 },
      { name: "Barbell Bench Press",   targetSets: 3, targetReps: "5",    restSeconds: 180 },
      { name: "Barbell Row",           targetSets: 3, targetReps: "5",    restSeconds: 180 },
    ],
  },
  {
    id: "fb-b",
    name: "Full Body B",
    description: "The classic 5x5 trio. Squat, overhead press, deadlift.",
    category: "Full Body",
    exercises: [
      { name: "Barbell Squat",   targetSets: 3, targetReps: "5",  restSeconds: 180 },
      { name: "Overhead Press", targetSets: 3,  targetReps: "5",  restSeconds: 180 },
      { name: "Deadlift",       targetSets: 1,  targetReps: "5",  restSeconds: 180 },
    ],
  },
  {
    id: "fb-dumbbell",
    name: "Full Body (Dumbbell)",
    description: "All dumbbells, no barbell needed. Works well at home or a small gym.",
    category: "Full Body",
    exercises: [
      { name: "Goblet Squat",            targetSets: 3, targetReps: "10-12",restSeconds: 90  },
      { name: "Dumbbell Bench Press",    targetSets: 3, targetReps: "10-12",restSeconds: 90  },
      { name: "Dumbbell Romanian Deadlift",targetSets:3,targetReps: "10-12",restSeconds: 90  },
      { name: "Dumbbell Row",            targetSets: 3, targetReps: "10-12",restSeconds: 90  },
      { name: "Dumbbell Shoulder Press", targetSets: 3, targetReps: "10-12",restSeconds: 90  },
    ],
  },

  // ── Specialisation ─────────────────────────────────────────
  {
    id: "spec-chest",
    name: "Chest Day",
    description: "High-volume chest session covering flat, incline, fly and dip.",
    category: "Specialisation",
    exercises: [
      { name: "Barbell Bench Press",   targetSets: 4, targetReps: "6-8",  restSeconds: 120 },
      { name: "Incline Barbell Press", targetSets: 3, targetReps: "8-10", restSeconds: 90  },
      { name: "Dumbbell Fly",          targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Cable Fly",             targetSets: 3, targetReps: "12-15",restSeconds: 60  },
      { name: "Dips",                  targetSets: 3, targetReps: "8-12", restSeconds: 90  },
    ],
  },
  {
    id: "spec-back",
    name: "Back Day",
    description: "Combines width and thickness work. Deadlift, rows, pulldowns.",
    category: "Specialisation",
    exercises: [
      { name: "Deadlift",              targetSets: 3, targetReps: "4-6",  restSeconds: 180 },
      { name: "Pull-Up",               targetSets: 3, targetReps: "6-10", restSeconds: 120 },
      { name: "Barbell Row",           targetSets: 3, targetReps: "6-8",  restSeconds: 90  },
      { name: "Lat Pulldown",          targetSets: 3, targetReps: "10-12",restSeconds: 90  },
      { name: "Seated Cable Row",      targetSets: 3, targetReps: "10-12",restSeconds: 90  },
      { name: "Face Pull",             targetSets: 3, targetReps: "12-15",restSeconds: 60  },
    ],
  },
  {
    id: "spec-shoulders",
    name: "Shoulder Day",
    description: "Hits all three heads. Two press variations, laterals, rear delts.",
    category: "Specialisation",
    exercises: [
      { name: "Overhead Press",        targetSets: 4, targetReps: "6-8",  restSeconds: 120 },
      { name: "Dumbbell Shoulder Press",targetSets:3, targetReps: "8-10", restSeconds: 90  },
      { name: "Lateral Raise",         targetSets: 4, targetReps: "12-15",restSeconds: 60  },
      { name: "Rear Delt Fly",         targetSets: 3, targetReps: "12-15",restSeconds: 60  },
      { name: "Face Pull",             targetSets: 3, targetReps: "12-15",restSeconds: 60  },
    ],
  },
  {
    id: "spec-arms",
    name: "Arm Day",
    description: "Biceps and triceps paired up. Three movements each.",
    category: "Specialisation",
    exercises: [
      { name: "Barbell Curl",                 targetSets: 4, targetReps: "8-10", restSeconds: 60  },
      { name: "Skull Crusher",                targetSets: 4, targetReps: "8-10", restSeconds: 60  },
      { name: "Hammer Curl",                  targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Cable Rope Tricep Extension",  targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Concentration Curl",           targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Overhead Tricep Extension",    targetSets: 3, targetReps: "10-12",restSeconds: 60  },
    ],
  },
  {
    id: "spec-glutes",
    name: "Glute Day",
    description: "Hip thrusts, RDLs, split squats and abduction work.",
    category: "Specialisation",
    exercises: [
      { name: "Hip Thrust",            targetSets: 4, targetReps: "8-10", restSeconds: 90  },
      { name: "Romanian Deadlift",     targetSets: 3, targetReps: "8-10", restSeconds: 90  },
      { name: "Bulgarian Split Squat", targetSets: 3, targetReps: "8-10", restSeconds: 90  },
      { name: "Leg Curl",              targetSets: 3, targetReps: "10-12",restSeconds: 60  },
      { name: "Cable Kickback",        targetSets: 3, targetReps: "12-15",restSeconds: 60  },
      { name: "Machine Hip Abductor",  targetSets: 3, targetReps: "12-15",restSeconds: 60  },
    ],
  },
];
