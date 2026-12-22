"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Minus, Plus } from "lucide-react";

import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { Group, Row } from "@/components/stark/group";
import { useLeaveGuard } from "@/components/stark/leave-guard";
import { MainButton } from "@/components/stark/main-button";
import { PageColumn } from "@/components/stark/page-columns";
import { BackLink } from "@/components/stark/page-title";
import { SwitchRow } from "@/components/stark/switch-row";
import { ExercisePicker } from "@/components/workout/exercise-picker";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { joinNames, midSentence } from "@/lib/format";
import { uuid } from "@/lib/utils";
import { createTemplate, deleteTemplate, updateTemplate, type Template, type TemplateExercise } from "@/lib/workout/templates";

/** An exercise, or the members of a superset. */
type Item = TemplateExercise[];
type Draft = { name: string; shuffle: boolean; items: Item[] };

const PLAN = "/planner";
const MAX_SETS = 20;

function toItems(exercises: TemplateExercise[]): Item[] {
  const items = new Map<string, Item>();
  for (const e of exercises) {
    const key = e.supersetGroup === null ? e.id : `superset ${e.supersetGroup}`;
    items.set(key, [...(items.get(key) ?? []), e]);
  }
  return [...items.values()];
}

const roundsOf = (item: Item) => Math.max(...item.map((e) => e.sets));

type TemplateEditorProps = { /** Null for a new one. */ template: Template | null };

export function TemplateEditor({ template }: TemplateEditorProps) {
  const { defaultRestSeconds } = useUserPreferences();
  const [initial] = useState((): Draft => ({
    name: template?.name ?? "", shuffle: template?.shuffle ?? false, items: toItems(template?.exercises ?? []),
  }));
  const [draft, setDraft] = useState(initial);
  /** The id of the first exercise in the item that's open. */
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);
  const { sheet, goNow } = useLeaveGuard(changed, PLAN);

  const { name, shuffle, items } = draft;
  const setItems = (change: (items: Item[]) => Item[]) => setDraft((d) => ({ ...d, items: change(d.items) }));

  const save = async () => {
    if (template && !changed) return goNow(PLAN);
    setState("saving");
    const plan = { reps: "8-12", restSeconds: defaultRestSeconds };
    const after = { name: name.trim(), shuffle, exercises: items.flat() };
    try {
      if (template) await updateTemplate(template, { ...after, id: template.id }, plan);
      else await createTemplate(after, () => plan);
      goNow(PLAN);
    } catch {
      setState("failed");
    }
  };

  const setRounds = (item: Item, by: number) => {
    const sets = Math.min(MAX_SETS, Math.max(1, roundsOf(item) + by));
    setItems((all) => all.map((i) => (i === item ? i.map((e) => ({ ...e, sets })) : i)));
  };
  const move = (from: number, by: number) =>
    setItems((all) => {
      const next = [...all];
      [next[from], next[from + by]] = [next[from + by], next[from]];
      return next;
    });
  const remove = (item: Item, id: string) => {
    const rest = item.filter((e) => e.id !== id);
    // One exercise isn't a superset
    const kept = rest.length === 1 ? [{ ...rest[0], supersetGroup: null }] : rest;
    setItems((all) => all.flatMap((i) => (i !== item ? [i] : kept.length > 0 ? [kept] : [])));
    setOpen(kept[0]?.id ?? null);
  };

  return (
    <div className="list-page flex flex-1 flex-col bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] lg:pt-7">
      <PageColumn width={640} className="flex flex-1 flex-col">
        <div className="px-1">
          <BackLink href={PLAN} label="Plan" />
          <input
            type="text"
            aria-label="Template name"
            placeholder="Name"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={60}
            value={name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="-mx-2 block h-12 w-[calc(100%+16px)] rounded-[12px] bg-transparent px-2 text-[32px] font-semibold tracking-[-0.045em] outline-none placeholder:text-muted-foreground hover:bg-card focus:bg-card focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className="mt-0.5 mb-4 text-muted-foreground">
            {items.length > 0 ? "Tap an exercise to change it" : "No exercises yet"}
          </p>
        </div>

        <Group>
          {items.map((item, i) => {
            const isSuperset = item.length > 1;
            const word = isSuperset ? "round" : "set";
            const count = roundsOf(item);
            const isOpen = item[0].id === open;
            return (
              <div key={item[0].id} className="relative not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border">
                <Row
                  label={joinNames(item.map((e) => e.name))}
                  detail={isSuperset ? "Superset" : undefined}
                  value={`${count} ${word}${count === 1 ? "" : "s"}`}
                  expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : item[0].id)}
                />
                {isOpen && (
                  <div className="px-4 pb-2.5">
                    <Line label={isSuperset ? "Rounds" : "Sets"}>
                      <IconButton label={`Fewer ${word}s`} disabled={count <= 1} onClick={() => setRounds(item, -1)}>
                        <Minus aria-hidden />
                      </IconButton>
                      <b className="w-7 text-center font-semibold">{count}</b>
                      <IconButton label={`More ${word}s`} disabled={count >= MAX_SETS} onClick={() => setRounds(item, 1)}>
                        <Plus aria-hidden />
                      </IconButton>
                    </Line>
                    {items.length > 1 && !shuffle && (
                      <Line label="Order">
                        <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                          <ArrowUp aria-hidden />
                        </IconButton>
                        <b className="w-7 text-center font-semibold">{i + 1}</b>
                        <IconButton label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                          <ArrowDown aria-hidden />
                        </IconButton>
                      </Line>
                    )}
                    {item.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => remove(item, e.id)}
                        className="block min-h-11 w-full rounded-lg text-left text-destructive outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Remove {isSuperset ? midSentence(e.name) : "exercise"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <Row
            label={<span className="font-medium">Add exercises</span>}
            onClick={() => setPicking(true)}
            trailing={<Plus aria-hidden className="size-5" />}
          />
        </Group>

        <Group className="mt-3">
          <SwitchRow
            label="Shuffle the order"
            detail="Keeps the same equipment together"
            checked={shuffle}
            onChange={(on) => setDraft({ ...draft, shuffle: on })}
          />
        </Group>
        {template && (
          <Group className="mt-3">
            <Row label="Delete template" tone="delete" onClick={() => setDeleting(true)} />
          </Group>
        )}

        <div className="flex-1" />
        <div className="sticky bottom-0 -mx-4 bg-background px-4 pt-3 pb-[calc(22px+env(safe-area-inset-bottom))]">
          {state === "failed" && (
            <p role="alert" className="px-1 pb-3 text-destructive">
              Couldn&apos;t save the template. Check your connection and try again.
            </p>
          )}
          <MainButton pending={state === "saving"} disabled={!name.trim() || items.length === 0} onClick={save}>
            {template ? "Save template" : "Create template"}
          </MainButton>
        </div>
      </PageColumn>

      <ExercisePicker
        open={picking}
        onOpenChange={setPicking}
        inWorkout={items.flat().map((e) => e.exerciseId)}
        onPick={async (picked) =>
          setItems((all) => [
            ...all,
            ...picked.map((p) => [{ id: uuid(), exerciseId: p.id, name: p.name, supersetGroup: null, sets: 3 }]),
          ])
        }
      />
      {template && (
        <ConfirmSheet
          open={deleting}
          onOpenChange={setDeleting}
          title={`Delete ${template.name}?`}
          description="It also disappears from your week. Workouts you've done stay in History, but lose this name."
          keepLabel="Keep template"
          deleteLabel="Delete template"
          onConfirm={async () => {
            await deleteTemplate(template.id);
            goNow(PLAN);
          }}
        />
      )}
      {sheet}
    </div>
  );
}

const Line = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex min-h-12 items-center justify-between">
    <span className="text-muted-foreground">{label}</span>
    <span className="flex items-center gap-2">{children}</span>
  </div>
);

type IconButtonProps = { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode };

const IconButton = ({ label, disabled, onClick, children }: IconButtonProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="relative grid size-10 place-items-center rounded-full bg-raised outline-none after:absolute after:-inset-0.5 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 [&_svg]:size-5"
  >
    {children}
  </button>
);
