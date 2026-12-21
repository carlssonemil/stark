"use client";

import { useRef, useState } from "react";
import { Check, ChevronDown, Loader, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";

// ─── CSV parsing ──────────────────────────────────────────────────────────────

function parseCSVRow(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      fields.push(field.trim());
      field = "";
    } else {
      field += ch;
    }
  }
  fields.push(field.trim());
  return fields;
}

type ExerciseSet = {
  weight: number;
  reps: number;
  isWarmup: boolean;
  duration: number; // seconds, from Duration(s) column
  distance: number; // from Distance column (raw FitBod unit)
  incline: number; // from Incline column (%)
};

type ExerciseGroup = {
  name: string;
  sets: ExerciseSet[];
};

type WorkoutGroup = {
  dateKey: string;
  startedAt: string;
  totalDurationSeconds: number;
  exercises: ExerciseGroup[];
  totalVolume: number;
};

type ParsedData = {
  workouts: WorkoutGroup[];
  uniqueExerciseNames: string[];
  totalSets: number;
};

function normalizeExerciseName(name: string): string {
  if (name.toLowerCase().startsWith("hammerstrength ")) {
    return "Machine " + name.slice("hammerstrength ".length);
  }
  return name;
}

// ─── Fuzzy name matching ──────────────────────────────────────────────────────

// Expand known compound/merged gym terms so both sides tokenize identically.
// Applied to BOTH the import name and the db name before scoring.
const COMPOUND_SPLITS: Record<string, string> = {
  pulldown: "pull down",
  pullup: "pull up",
  pullover: "pull over",
  pushdown: "push down",
  pushup: "push up",
  chinup: "chin up",
  situp: "sit up",
  skullcrusher: "skull crusher",
  deadlift: "dead lift",
};

function tokenize(name: string): string[] {
  const raw = name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  // Expand any known compound tokens
  const expanded: string[] = [];
  for (const w of raw) {
    const split = COMPOUND_SPLITS[w];
    if (split) expanded.push(...split.split(" "));
    else expanded.push(w);
  }

  // Basic depluralize: strip trailing 's' unless it's 'ss' (e.g. "press")
  return expanded.map((w) =>
    w.endsWith("s") && !w.endsWith("ss") && w.length > 3 ? w.slice(0, -1) : w
  );
}

function jaccardSimilarity(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const t of setA) if (setB.has(t)) intersection++;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

/** Returns the best-matching db exercise id, or null if nothing scores >= threshold. */
function fuzzyMatchExercise(
  importName: string,
  dbExercises: { id: string; name: string }[],
  threshold = 0.6
): string | null {
  const importTokens = tokenize(importName);
  let bestId: string | null = null;
  let bestScore = threshold;
  for (const ex of dbExercises) {
    const score = jaccardSimilarity(importTokens, tokenize(ex.name));
    if (score > bestScore) {
      bestScore = score;
      bestId = ex.id;
    }
  }
  return bestId;
}

function parseFitbodCSV(text: string): ParsedData {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error("File appears to be empty");

  const header = parseCSVRow(lines[0]);
  if (!header[0].toLowerCase().includes("date")) {
    throw new Error("Not a valid FitBod CSV export — expected 'Date' as first column");
  }

  // Group rows by calendar date, preserving exercise order within each day
  const dateOrder: string[] = [];
  const dateMap = new Map<string, {
    startedAt: string;
    firstTsMs: number;
    lastTsMs: number;
    sumDurationSeconds: number;
    exOrder: string[];
    exMap: Map<string, ExerciseSet[]>;
  }>();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVRow(lines[i]);
    if (cols.length < 9) continue;

    const rawDate = cols[0];
    const exerciseName = normalizeExerciseName(cols[1]);
    const reps = parseInt(cols[2]) || 0;
    const weight = parseFloat(cols[3]) || 0;
    const duration = parseFloat(cols[4]) || 0;
    const distance = parseFloat(cols[5]) || 0;
    const incline = parseFloat(cols[6]) || 0;
    const isWarmup = cols[8].toLowerCase() === "true";

    if (!exerciseName || !rawDate) continue;

    // "2026-03-09 10:32:02 +0000" → ISO 8601
    const startedAt = rawDate.replace(" +0000", "Z").replace(" ", "T");
    const tsMs = new Date(startedAt).getTime();
    const dateKey = rawDate.slice(0, 10);

    if (!dateMap.has(dateKey)) {
      dateOrder.push(dateKey);
      dateMap.set(dateKey, { startedAt, firstTsMs: tsMs, lastTsMs: tsMs, sumDurationSeconds: 0, exOrder: [], exMap: new Map() });
    }

    const group = dateMap.get(dateKey)!;
    if (tsMs < group.firstTsMs) { group.firstTsMs = tsMs; group.startedAt = startedAt; }
    if (tsMs > group.lastTsMs) group.lastTsMs = tsMs;
    group.sumDurationSeconds += duration;
    if (!group.exMap.has(exerciseName)) {
      group.exOrder.push(exerciseName);
      group.exMap.set(exerciseName, []);
    }
    group.exMap.get(exerciseName)!.push({ weight, reps, isWarmup, duration, distance, incline });
  }

  const allExerciseNames = new Set<string>();
  let totalSets = 0;

  const workouts: WorkoutGroup[] = dateOrder.map((dateKey) => {
    const { startedAt, firstTsMs, lastTsMs, sumDurationSeconds, exOrder, exMap } = dateMap.get(dateKey)!;

    const exercises: ExerciseGroup[] = exOrder.map((name) => {
      allExerciseNames.add(name);
      const sets = exMap.get(name)!;
      totalSets += sets.length;
      return { name, sets };
    });

    const totalVolume = exercises
      .flatMap((ex) => ex.sets)
      .filter((s) => !s.isWarmup && s.reps > 0)
      .reduce((sum, s) => sum + s.weight * s.reps, 0);

    // Prefer timestamp span (when sets have distinct timestamps); fall back to summed Duration(s)
    const timestampSpanSeconds = (lastTsMs - firstTsMs) / 1000;
    const totalDurationSeconds = timestampSpanSeconds > 0 ? timestampSpanSeconds : sumDurationSeconds;

    return { dateKey, startedAt, totalDurationSeconds, exercises, totalVolume };
  });

  return { workouts, uniqueExerciseNames: [...allExerciseNames], totalSets };
}

// ─── Constants ───────────────────────────────────────────────────────────────

const MUSCLE_GROUPS = [
  "back", "biceps", "calves", "cardio", "chest", "core",
  "forearms", "glutes", "hamstrings", "legs", "shoulders", "traps", "triceps",
];

const EQUIPMENT_TYPES = [
  "barbell", "dumbbell", "cable", "machine", "smith_machine",
  "bodyweight", "kettlebell", "band", "other",
];

const TRACKING_TYPES = [
  { value: "weight_reps", label: "Weight & Reps" },
  { value: "duration",    label: "Duration" },
  { value: "cardio",      label: "Cardio (Duration + Distance)" },
];

// ─── ExercisePicker ──────────────────────────────────────────────────────────

function ExercisePicker({
  exercises,
  value,
  onChange,
}: {
  exercises: { id: string; name: string }[];
  value: string | "create";
  onChange: (v: string | "create") => void;
}) {
  const [open, setOpen] = useState(false);

  const selectedEx = value !== "create" ? exercises.find((ex) => ex.id === value) : null;
  const label = selectedEx?.name ?? "Create new exercise";
  const isMapped = value !== "create";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${
            isMapped
              ? "border-primary/40 bg-primary/10 text-primary"
              : "border-dashed border-border text-muted-foreground hover:border-primary/30 hover:text-foreground"
          }`}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className={`h-3 w-3 shrink-0 opacity-50 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search exercises…" />
          <CommandList>
            <CommandEmpty>No exercises found.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="__create__"
                onSelect={() => { onChange("create"); setOpen(false); }}
              >
                <Check className={`mr-2 h-3 w-3 shrink-0 ${!isMapped ? "opacity-100" : "opacity-0"}`} />
                Create new exercise
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup>
              {exercises.map((ex) => (
                <CommandItem
                  key={ex.id}
                  value={ex.name}
                  onSelect={() => { onChange(ex.id); setOpen(false); }}
                >
                  <Check className={`mr-2 h-3 w-3 shrink-0 ${value === ex.id ? "opacity-100" : "opacity-0"}`} />
                  {ex.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

type Step = "idle" | "matching" | "review" | "categorize" | "importing" | "done";

type NewExerciseMeta = {
  muscle_group: string;
  equipment: string;
  tracking_type: "weight_reps" | "duration" | "cardio";
};

export function FitbodImport() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedData | null>(null);
  const [step, setStep] = useState<Step>("idle");
  const [progress, setProgress] = useState(0);

  // Matching state
  const [dbExercises, setDbExercises] = useState<{ id: string; name: string }[]>([]);
  const [autoMatches, setAutoMatches] = useState<Map<string, string>>(new Map());
  const [unmatchedNames, setUnmatchedNames] = useState<string[]>([]);
  const [decisions, setDecisions] = useState<Record<string, string | "create">>({});
  const [showAutoMatched, setShowAutoMatched] = useState(false);

  // Categorize state: importName → meta for exercises marked "create"
  const [newExerciseMeta, setNewExerciseMeta] = useState<Record<string, NewExerciseMeta>>({});

  // Derived: names that will be created
  const namesToCreate = unmatchedNames.filter((n) => decisions[n] === "create");

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = parseFitbodCSV(ev.target?.result as string);
        setParsed(data);
        setStep("idle");
        setProgress(0);
        setDecisions({});
        setUnmatchedNames([]);
        setAutoMatches(new Map());
        setDbExercises([]);
        setShowAutoMatched(false);
        setNewExerciseMeta({});
      } catch (err: any) {
        toast.error(err.message ?? "Failed to parse file");
      }
    };
    reader.readAsText(file);
  }

  async function handleContinue() {
    if (!parsed) return;
    setStep("matching");

    const supabase = createClient();
    const { data: allExercises, error } = await supabase.from("exercises").select("id, name");
    if (error) {
      toast.error("Failed to fetch exercises");
      setStep("idle");
      return;
    }

    const exercises = allExercises ?? [];
    setDbExercises(exercises);

    const matches = new Map<string, string>();
    for (const ex of exercises) {
      if (parsed.uniqueExerciseNames.includes(ex.name)) matches.set(ex.name, ex.id);
    }
    for (const importName of parsed.uniqueExerciseNames) {
      if (!matches.has(importName)) {
        const id = fuzzyMatchExercise(importName, exercises);
        if (id) matches.set(importName, id);
      }
    }
    setAutoMatches(matches);

    const unmatched = parsed.uniqueExerciseNames.filter((n) => !matches.has(n));
    setUnmatchedNames(unmatched);
    const initialDecisions: Record<string, string | "create"> = {};
    for (const name of unmatched) initialDecisions[name] = "create";
    setDecisions(initialDecisions);

    setStep("review");
  }

  function handleGoToCategorize() {
    if (!parsed) return;
    // Detect inferred tracking type per exercise name
    const exerciseTrackingTypes = new Map<string, "weight_reps" | "duration" | "cardio">();
    const typeRank: Record<"weight_reps" | "duration" | "cardio", number> = { weight_reps: 0, duration: 1, cardio: 2 };
    for (const workout of parsed.workouts) {
      for (const ex of workout.exercises) {
        const hasDuration = ex.sets.some((s) => s.duration > 0);
        const hasDistanceOrIncline = ex.sets.some((s) => s.distance > 0 || s.incline > 0);
        let type: "weight_reps" | "duration" | "cardio";
        if (hasDuration && hasDistanceOrIncline) type = "cardio";
        else if (hasDuration) type = "duration";
        else type = "weight_reps";
        const prev = exerciseTrackingTypes.get(ex.name);
        if (!prev || typeRank[type] > typeRank[prev]) exerciseTrackingTypes.set(ex.name, type);
      }
    }

    // Pre-populate meta for each name that will be created
    const meta: Record<string, NewExerciseMeta> = {};
    for (const name of namesToCreate) {
      meta[name] = {
        muscle_group: "legs",
        equipment: "other",
        tracking_type: exerciseTrackingTypes.get(name) ?? "weight_reps",
      };
    }
    setNewExerciseMeta(meta);

    if (namesToCreate.length === 0) {
      // Nothing to categorize, go straight to import
      handleImport({});
    } else {
      setStep("categorize");
    }
  }

  async function handleImport(metaOverride?: Record<string, NewExerciseMeta>) {
    const meta = metaOverride ?? newExerciseMeta;
    if (!parsed) return;
    setStep("importing");
    setProgress(0);

    const supabase = createClient();
    const user = await getCurrentUser();
    if (!user) {
      toast.error("Not signed in");
      setStep("review");
      return;
    }

    try {
      // Build final exercise map from auto-matches + manual decisions
      const exerciseMap = new Map<string, string>(autoMatches);
      for (const [importName, decision] of Object.entries(decisions)) {
        if (decision !== "create") exerciseMap.set(importName, decision);
      }

      // Detect tracking type per exercise
      const exerciseTrackingTypes = new Map<string, "weight_reps" | "duration" | "cardio">();
      const typeRank: Record<"weight_reps" | "duration" | "cardio", number> = { weight_reps: 0, duration: 1, cardio: 2 };
      for (const workout of parsed.workouts) {
        for (const ex of workout.exercises) {
          const hasDuration = ex.sets.some((s) => s.duration > 0);
          const hasDistanceOrIncline = ex.sets.some((s) => s.distance > 0 || s.incline > 0);
          let type: "weight_reps" | "duration" | "cardio";
          if (hasDuration && hasDistanceOrIncline) type = "cardio";
          else if (hasDuration) type = "duration";
          else type = "weight_reps";
          const prev = exerciseTrackingTypes.get(ex.name);
          if (!prev || typeRank[type] > typeRank[prev]) exerciseTrackingTypes.set(ex.name, type);
        }
      }

      // Create exercises marked "create"
      if (namesToCreate.length > 0) {
        const { data: created, error: createError } = await supabase
          .from("exercises")
          .insert(
            namesToCreate.map((name) => ({
              name,
              muscle_group: meta[name]?.muscle_group ?? "other",
              equipment: meta[name]?.equipment ?? "other",
              tracking_type: meta[name]?.tracking_type ?? exerciseTrackingTypes.get(name) ?? "weight_reps",
              is_default: false,
              created_by: user.id,
            }))
          )
          .select("id, name");
        if (createError) throw createError;
        for (const ex of created ?? []) exerciseMap.set(ex.name, ex.id);
      }

      // Import each workout — sort oldest→newest so PRs are attributed to the
      // first time a value was achieved, not the most recent re-occurrence.
      const sortedWorkouts = [...parsed.workouts].sort(
        (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
      );
      const total = sortedWorkouts.length;
      type PREntry = { value: number };

      // Pre-seed prMap from existing DB records so we never overwrite a
      // better all-time PR and so equal values are never re-flagged.
      const { data: existingPRRows } = await supabase
        .from("personal_records")
        .select("exercise_id, record_type, value")
        .eq("user_id", user.id);

      const prMap = new Map<string, Map<string, PREntry>>();
      for (const pr of existingPRRows ?? []) {
        if (!prMap.has(pr.exercise_id)) prMap.set(pr.exercise_id, new Map());
        prMap.get(pr.exercise_id)!.set(pr.record_type, { value: Number(pr.value) });
      }

      for (let i = 0; i < total; i++) {
        const workout = sortedWorkouts[i];
        setProgress(Math.round((i / total) * 100));

        const endedAt = new Date(
          new Date(workout.startedAt).getTime() + workout.totalDurationSeconds * 1000
        ).toISOString();

        const { data: session, error: sessionError } = await supabase
          .from("workout_sessions")
          .insert({
            user_id: user.id,
            started_at: workout.startedAt,
            ended_at: endedAt,
            total_volume: workout.totalVolume,
            status: "completed",
          })
          .select("id")
          .single();
        if (sessionError || !session) throw sessionError ?? new Error("Failed to create session");

        const sePayload = workout.exercises
          .map((ex, exIdx) => {
            const exerciseId = exerciseMap.get(ex.name);
            if (!exerciseId) return null;
            return { session_id: session.id, exercise_id: exerciseId, order: exIdx };
          })
          .filter(Boolean) as { session_id: string; exercise_id: string; order: number }[];

        if (sePayload.length === 0) continue;

        const { data: ses, error: seError } = await supabase
          .from("session_exercises")
          .insert(sePayload)
          .select("id, order");
        if (seError || !ses) throw seError ?? new Error("Failed to create session exercises");

        ses.sort((a, b) => a.order - b.order);

        const setsPayload = ses.flatMap((se) => {
          const ex = workout.exercises[se.order];
          if (!ex) return [];
          return ex.sets.map((s, setIdx) => ({
            session_exercise_id: se.id,
            set_number: setIdx + 1,
            weight: s.weight,
            reps: s.reps,
            is_warmup: s.isWarmup,
            duration_seconds: s.duration > 0 ? Math.round(s.duration) : null,
            distance: s.distance > 0 ? s.distance : null,
            incline: s.incline > 0 ? s.incline : null,
          }));
        });

        if (setsPayload.length > 0) {
          const { data: insertedSets, error: setsError } = await supabase
            .from("sets")
            .insert(setsPayload)
            .select("id, session_exercise_id, weight, reps, is_warmup");
          if (setsError) throw setsError;

          const seToExId = new Map<string, string>();
          for (const se of ses) {
            const ex = workout.exercises[se.order];
            if (ex) {
              const exerciseId = exerciseMap.get(ex.name);
              if (exerciseId) seToExId.set(se.id, exerciseId);
            }
          }

          type WorkoutPRCandidate = { value: number; setId: string };
          const workoutBests = new Map<string, Map<string, WorkoutPRCandidate>>();

          for (const s of insertedSets ?? []) {
            if (s.is_warmup || s.reps <= 0) continue;
            const exerciseId = seToExId.get(s.session_exercise_id);
            if (!exerciseId) continue;

            const volume = s.weight * s.reps;
            const e1rm = s.weight > 0 ? s.weight * (1 + s.reps / 30) : 0;

            if (!workoutBests.has(exerciseId)) workoutBests.set(exerciseId, new Map());
            const inner = workoutBests.get(exerciseId)!;

            const candidates: [string, number][] = [
              ["max_weight", s.weight],
              ["max_reps", s.reps],
              ["max_volume", volume],
              ["max_e1rm", e1rm],
            ];
            for (const [rt, val] of candidates) {
              if (val <= 0) continue;
              const cur = inner.get(rt);
              if (!cur || val > cur.value) inner.set(rt, { value: val, setId: s.id });
            }
          }

          const prUpserts: {
            user_id: string; exercise_id: string; record_type: string;
            value: number; set_id: string; achieved_at: string;
          }[] = [];

          for (const [exerciseId, inner] of workoutBests) {
            if (!prMap.has(exerciseId)) prMap.set(exerciseId, new Map());
            const running = prMap.get(exerciseId)!;
            for (const [rt, candidate] of inner) {
              const runningBest = running.get(rt);
              if (!runningBest || candidate.value > runningBest.value) {
                running.set(rt, { value: candidate.value });
                prUpserts.push({
                  user_id: user.id,
                  exercise_id: exerciseId,
                  record_type: rt,
                  value: candidate.value,
                  set_id: candidate.setId,
                  achieved_at: workout.startedAt,
                });
              }
            }
          }

          if (prUpserts.length > 0) {
            const { error: prError } = await supabase
              .from("personal_records")
              .upsert(prUpserts, { onConflict: "user_id, exercise_id, record_type" });
            if (prError) throw prError;
          }
        }
      }

      setProgress(100);
      setStep("done");
      toast.success(`Imported ${total} workouts from FitBod!`);
    } catch (err: any) {
      console.error("Import error:", err);
      toast.error(err.message ?? "Import failed");
      setStep("categorize");
    }
  }

  const autoMatchedNames = parsed
    ? parsed.uniqueExerciseNames.filter((n) => autoMatches.has(n))
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Import FitBod Data</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Import your FitBod workout history from a CSV export (
          <span className="font-medium text-foreground">Settings → Export Data</span> in FitBod).
          Workouts on the same date are grouped into one session.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleFileChange}
        />

        {step !== "done" && (
          <Button
            variant="outline"
            className="w-full"
            onClick={() => fileRef.current?.click()}
            disabled={step === "importing" || step === "matching"}
          >
            <Upload className="mr-2 h-4 w-4" />
            {parsed ? "Choose a different file" : "Choose CSV file"}
          </Button>
        )}

        {/* ── idle: preview + continue ── */}
        {parsed && step === "idle" && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-3 text-center">
              <div>
                <p className="text-xl font-bold">{parsed.workouts.length}</p>
                <p className="text-xs text-muted-foreground">Workouts</p>
              </div>
              <div>
                <p className="text-xl font-bold">{parsed.uniqueExerciseNames.length}</p>
                <p className="text-xs text-muted-foreground">Exercises</p>
              </div>
              <div>
                <p className="text-xl font-bold">{parsed.totalSets}</p>
                <p className="text-xs text-muted-foreground">Sets</p>
              </div>
            </div>
            <Button className="w-full" onClick={handleContinue}>
              Continue
            </Button>
          </div>
        )}

        {/* ── matching: spinner ── */}
        {step === "matching" && (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader className="h-4 w-4 animate-spin" />
            Matching exercises…
          </div>
        )}

        {/* ── review: mapping UI ── */}
        {parsed && step === "review" && (
          <div className="space-y-4">
            {/* Auto-matched summary */}
            {autoMatchedNames.length > 0 && (
              <div className="rounded-lg border border-border/60 bg-muted/20 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAutoMatched((v) => !v)}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-xs"
                >
                  <span className="flex items-center gap-1.5 font-medium text-green-400">
                    <Check className="h-3.5 w-3.5" />
                    {autoMatchedNames.length} exercise{autoMatchedNames.length !== 1 ? "s" : ""} auto-matched
                  </span>
                  <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${showAutoMatched ? "rotate-180" : ""}`} />
                </button>
                {showAutoMatched && (
                  <div className="border-t border-border/60 px-3 pb-2 pt-1 space-y-1">
                    {autoMatchedNames.map((importName) => {
                      const dbEx = dbExercises.find((e) => e.id === autoMatches.get(importName));
                      const same = dbEx?.name === importName;
                      return same ? (
                        <div key={importName} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Check className="h-3 w-3 shrink-0 text-green-500" />
                          <span className="truncate">{importName}</span>
                        </div>
                      ) : (
                        <div key={importName} className="text-xs text-muted-foreground">
                          <span className="block truncate">{importName}</span>
                          <span className="block truncate pl-4 text-foreground before:content-['→_']">{dbEx?.name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Unmatched exercises needing manual mapping */}
            {unmatchedNames.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {unmatchedNames.length} exercise{unmatchedNames.length !== 1 ? "s" : ""}
                  </span>{" "}
                  couldn't be matched. Map each to an existing exercise, or leave as "Create new exercise".
                </p>
                <div className="divide-y divide-border/60 rounded-lg border border-border/60">
                  {unmatchedNames.map((importName) => (
                    <div key={importName} className="flex flex-col gap-1.5 p-3">
                      <p className="text-xs font-medium">{importName}</p>
                      <ExercisePicker
                        exercises={dbExercises}
                        value={decisions[importName] ?? "create"}
                        onChange={(v) => setDecisions((prev) => ({ ...prev, [importName]: v }))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">All exercises matched — ready to import.</p>
            )}

            <Button className="w-full" onClick={handleGoToCategorize}>
              {namesToCreate.length > 0
                ? `Continue — categorise ${namesToCreate.length} new exercise${namesToCreate.length !== 1 ? "s" : ""}`
                : `Import ${parsed.workouts.length} workouts`}
            </Button>
          </div>
        )}

        {/* ── categorize: fill in muscle/equipment for new exercises ── */}
        {parsed && step === "categorize" && (
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Set the muscle group, equipment, and tracking type for each new exercise before importing.
            </p>
            <div className="divide-y divide-border/60 rounded-lg border border-border/60">
              {namesToCreate.map((name) => {
                const m = newExerciseMeta[name];
                if (!m) return null;
                function update(patch: Partial<NewExerciseMeta>) {
                  setNewExerciseMeta((prev) => ({ ...prev, [name]: { ...prev[name], ...patch } }));
                }
                return (
                  <div key={name} className="space-y-2 p-3">
                    <p className="text-xs font-semibold">{name}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Muscle</p>
                        <Select value={m.muscle_group} onValueChange={(v) => update({ muscle_group: v })}>
                          <SelectTrigger className="w-full capitalize">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {MUSCLE_GROUPS.map((g) => (
                              <SelectItem key={g} value={g} className="capitalize">
                                {g.replace(/_/g, " ")}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Equipment</p>
                        <Select value={m.equipment} onValueChange={(v) => update({ equipment: v })}>
                          <SelectTrigger className="w-full capitalize">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {EQUIPMENT_TYPES.map((eq) => (
                              <SelectItem key={eq} value={eq} className="capitalize">
                                {eq.replace(/_/g, " ")}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Tracking type</p>
                      <Select
                        value={m.tracking_type}
                        onValueChange={(v) => update({ tracking_type: v as NewExerciseMeta["tracking_type"] })}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TRACKING_TYPES.map((t) => (
                            <SelectItem key={t.value} value={t.value}>
                              {t.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </div>
            <Button className="w-full" onClick={() => handleImport()}>
              Import {parsed.workouts.length} workouts
            </Button>
          </div>
        )}

        {/* ── importing: progress bar ── */}
        {step === "importing" && (
          <div className="space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-center text-xs text-muted-foreground">
              Importing… {progress}%
            </p>
          </div>
        )}

        {/* ── done ── */}
        {step === "done" && parsed && (
          <div className="rounded-lg bg-primary/10 p-3 text-center text-sm text-primary">
            ✓ {parsed.workouts.length} workouts imported successfully.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
