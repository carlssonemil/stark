"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { NewExerciseForm } from "@/components/exercises/new-exercise-form";
import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton, MainLink } from "@/components/stark/main-button";
import { PageColumn } from "@/components/stark/page-columns";
import { BackLink } from "@/components/stark/page-title";
import { ExercisePicker, Tick } from "@/components/workout/exercise-picker";
import {
  importWorkouts,
  matchExercises,
  parseFitbodCSV,
  prepareImport,
  trackingOf,
  type FitbodFile,
  type KnownExercise,
  type NewWorkout,
} from "@/lib/fitbod-import";
import { exerciseName } from "@/lib/format";

type Chosen = KnownExercise & { isNew?: boolean };
type Check = {
  file: FitbodFile;
  workouts: NewWorkout[];
  matched: Record<string, string>;
  /** Names it matched to an exercise with another name. */
  renamed: { from: string; to: string }[];
  unmatched: { name: string; guess: KnownExercise | null }[];
};
type Step = "choose" | "reading" | "check" | "importing" | "stopped" | "done";

const count = (n: number, word: string) => `${n}\u00a0${word}${n === 1 ? "" : "s"}`;

async function read(file: FitbodFile): Promise<Check> {
  const { known, workouts } = await prepareImport(file);
  // Only what's in the new workouts matters
  const names = [...new Set(workouts.flatMap((w) => w.exercises.map((e) => e.name)))];
  const { matched, unmatched } = matchExercises(names, known);
  const byId = new Map(known.map((e) => [e.id, e]));
  return {
    file,
    workouts,
    matched,
    renamed: Object.entries(matched).flatMap(([from, id]) => {
      const to = byId.get(id)?.name ?? from;
      return to === from ? [] : [{ from, to }];
    }),
    unmatched: unmatched.map(({ name, guess }) => ({ name, guess: (guess && byId.get(guess)) || null })),
  };
}

export function FitbodImport() {
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("choose");
  const [problem, setProblem] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  /** By the name in the file. */
  const [chosen, setChosen] = useState<Record<string, Chosen>>({});
  const [saved, setSaved] = useState(0);
  const [showMatched, setShowMatched] = useState(false);
  const [name, setName] = useState("");
  const [sheet, setSheet] = useState<"pick" | "create" | null>(null);

  useEffect(() => {
    if (step !== "importing") return;
    const onClose = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onClose);
    return () => window.removeEventListener("beforeunload", onClose);
  }, [step]);

  const open = async (picked: File) => {
    setProblem(null);
    setStep("reading");
    let file: FitbodFile;
    try {
      file = parseFitbodCSV(await picked.text());
    } catch {
      setProblem("That isn't an export from Fitbod. Choose the CSV file it sent you.");
      return setStep("choose");
    }
    try {
      const next = await read(file);
      setCheck(next);
      setChosen(Object.fromEntries(next.unmatched.flatMap((u) => (u.guess ? [[u.name, u.guess]] : []))));
      setSaved(0);
      setStep("check");
    } catch {
      setProblem("Couldn't compare it with your workouts. Check your connection and try again.");
      setStep("choose");
    }
  };

  const run = async () => {
    if (!check) return;
    setStep("importing");
    try {
      await importWorkouts({
        workouts: check.workouts,
        exerciseIds: { ...check.matched, ...Object.fromEntries(Object.entries(chosen).map(([from, e]) => [from, e.id])) },
        from: saved,
        onSaved: setSaved,
      });
      setStep("done");
    } catch {
      setStep("stopped");
    }
  };

  if (step === "choose" || step === "reading")
    return (
      <Screen
        title="Import from Fitbod"
        footer={
          <>
            {problem && (
              <p role="alert" className="px-1 pb-3 text-destructive">
                {problem}
              </p>
            )}
            <input
              ref={input}
              type="file"
              accept=".csv,text/csv"
              aria-label="Fitbod file"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                // So the same file can be chosen again
                e.target.value = "";
                if (picked) void open(picked);
              }}
            />
            <MainButton pending={step === "reading"} onClick={() => input.current?.click()}>
              Choose file
            </MainButton>
          </>
        }
      >
        <p className="mx-1 text-[17px] leading-[1.45]">
          In Fitbod, open Settings and export your data. Then choose the file here. You can check it before anything is saved.
        </p>
      </Screen>
    );

  if (!check) return null;
  const total = check.workouts.length;

  if (step === "importing" || step === "stopped") {
    const stopped = step === "stopped";
    return (
      <Screen
        big
        back={stopped}
        title={stopped ? `Stopped after ${saved} of ${total}` : `${saved} of ${count(total, "workout")}`}
        footer={stopped && <MainButton onClick={run}>Continue</MainButton>}
      >
        <div
          role="progressbar"
          aria-label="Import"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={saved}
          className="mx-1 mt-1 mb-4 h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <div
            className="h-full origin-left bg-primary transition-transform duration-300 motion-reduce:transition-none"
            style={{ transform: `scaleX(${saved / total})` }}
          />
        </div>
        <p role={stopped ? "alert" : undefined} className="mx-1 text-[17px] leading-[1.45]">
          {!stopped
            ? "Keep Stark open until it's done."
            : saved === 0
              ? "Nothing was imported. Check your connection, then continue."
              : `The ${total - saved} newest aren't imported yet. Check your connection, then continue where it stopped.`}
        </p>
      </Screen>
    );
  }

  if (step === "done" || total === 0) {
    const since = new Date(check.workouts[0]?.startedAt ?? 0).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    return (
      <Screen
        big
        title={total === 0 ? "Nothing new to import" : `${count(total, "workout")} ${total === 1 ? "is" : "are"} in`}
        footer={<MainLink href="/history">See history</MainLink>}
      >
        <p className="mx-1 text-[17px] leading-[1.45]">
          {total === 0
            ? "Every workout in the file is already in Stark."
            : `You'll find ${total === 1 ? "it" : "them"} in History now, and Progress goes back to ${since}.`}
        </p>
      </Screen>
    );
  }

  const { unmatched, matched, renamed, file } = check;
  const matches = Object.keys(matched).length;
  const skipped = file.workouts.length - total;
  const undecided = unmatched.filter((u) => !chosen[u.name]).length;
  const choose = (from: string, exercise: Chosen) => setChosen((now) => ({ ...now, [from]: exercise }));
  const show = (which: "pick" | "create", from: string) => {
    setName(from);
    setSheet(which);
  };

  return (
    <Screen
      title={unmatched.length > 0 ? `Check ${count(unmatched.length, "exercise")}` : "Ready to import"}
      footer={
        <>
          {undecided > 0 && (
            <p className="px-1 pb-3 text-center text-muted-foreground">{count(undecided, "exercise")} left to choose</p>
          )}
          <MainButton disabled={undecided > 0} onClick={run}>
            Import {count(total, "workout")}
          </MainButton>
        </>
      }
    >
      <p className="mx-1 text-muted-foreground">
        {matches > 0 &&
          (unmatched.length > 0 ? `${matches === 1 ? "One other" : `The other ${matches}`} matched by name.` : "Every exercise matched by name.")}
        {skipped > 0 && ` ${count(skipped, "workout")} already in Stark will be left out.`}
      </p>

      {unmatched.map(({ name: from, guess }) => {
        const current = chosen[from];
        const other = current && current.id !== guess?.id ? current : null;
        return (
          <section key={from}>
            <h2 className="mx-1 mt-6 mb-2.5 text-[19px] font-semibold tracking-[-0.02em]">{from}</h2>
            <Group>
              {guess && (
                <Row
                  label={exerciseName(guess.name)}
                  detail="Closest match"
                  pressed={current?.id === guess.id}
                  trailing={<Tick on={current?.id === guess.id} />}
                  onClick={() => choose(from, guess)}
                />
              )}
              {other && <Row label={exerciseName(other.name)} detail={other.isNew ? "New exercise" : "Your choice"} trailing={<Tick on />} />}
              <Row label={current ? "Choose another" : "Choose an exercise"} onClick={() => show("pick", from)} />
              <Row label="Create it as new" onClick={() => show("create", from)} />
            </Group>
          </section>
        );
      })}

      {renamed.length > 0 && (
        <Group className="mt-6">
          <Row
            label={`${count(renamed.length, "name")} ${renamed.length === 1 ? "is" : "are"} different in Stark`}
            expanded={showMatched}
            onClick={() => setShowMatched(!showMatched)}
          />
          {showMatched &&
            renamed.map(({ from, to }) => <Row key={from} label={exerciseName(to)} detail={`${from} in Fitbod`} />)}
        </Group>
      )}

      <ExercisePicker
        open={sheet === "pick"}
        onOpenChange={() => setSheet(null)}
        inWorkout={[]}
        single={`What is ${from(name)}?`}
        onPick={async ([exercise]) => choose(name, exercise)}
      />
      <BottomSheet full open={sheet === "create"} onOpenChange={() => setSheet(null)} title="New exercise">
        <NewExerciseForm
          initialName={name}
          initialTracking={trackingOf(name, file)}
          onSaved={(exercise) => {
            choose(name, { ...exercise, isNew: true });
            setSheet(null);
          }}
        />
      </BottomSheet>
    </Screen>
  );
}

const from = (name: string) => exerciseName(name).replace(/^./, (c) => c.toLowerCase());

type ScreenProps = { title: string; big?: boolean; back?: boolean; footer: ReactNode; children: ReactNode };

const Screen = ({ title, big, back = !big, footer, children }: ScreenProps) => (
  <div className="list-page flex flex-1 flex-col bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] lg:pt-7">
    <PageColumn width={640} className="flex flex-1 flex-col">
      {back && (
        <div className="px-1">
          <BackLink href="/profile/settings" label="Settings" />
        </div>
      )}
      {big ? (
        <>
          <div className="flex-1" />
          <h1 className="mx-1 mb-3.5 text-[min(46px,12vw)] font-semibold tracking-[-0.05em] leading-[1.05]">{title}</h1>
        </>
      ) : (
        <h1 className="mx-1 mb-1.5 text-[32px] font-semibold tracking-[-0.045em] leading-[1.12]">{title}</h1>
      )}
      {children}
      <div className="flex-1" />
      <div className="sticky bottom-0 -mx-4 bg-background px-4 pt-3 pb-[22px]">{footer}</div>
    </PageColumn>
  </div>
);
