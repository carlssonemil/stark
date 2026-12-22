"use client";

import { useState } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { useTemplateStore } from "@/stores/template-store";
import { Tick } from "./exercise-picker";
import { SECTION_TITLE } from "./workout-details";

type TemplateQuestionProps = {
  templateId: string;
  templateName: string;
  sessionId: string;
  /** What was different, in a sentence. */
  change: string;
  /** The template's exercises that weren't done but should stay. */
  skipped: string[];
};

/** Asks what to do with the template after a workout with other exercises. */
export function TemplateQuestion({ templateId, templateName, sessionId, change, skipped }: TemplateQuestionProps) {
  const { syncFromSession, createFromSession } = useTemplateStore();
  const [answer, setAnswer] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const settle = (text: string) => {
    setAnswer(text);
    // So it isn't asked again after a reload
    window.history.replaceState(null, "", window.location.pathname);
  };

  const run = async (save: () => Promise<unknown>, done: string) => {
    setPending(true);
    try {
      await save();
      setNaming(false);
      settle(done);
    } catch {
      toast.error("Couldn't save the template. Check your connection and try again.");
    }
    setPending(false);
  };

  const update = () => run(() => syncFromSession(templateId, sessionId, skipped), `${templateName} is updated`);
  const create = () =>
    run(async () => {
      if (!(await createFromSession(name.trim(), sessionId))) throw new Error("Couldn't create the template");
    }, `Saved as ${name.trim()}`);

  if (answer)
    return (
      <Group className="mt-7">
        <Row label={<span role="status">{answer}</span>} trailing={<Tick on />} />
      </Group>
    );

  return (
    <>
      <h2 className={`${SECTION_TITLE} mb-0.5`}>Change your {templateName} template too?</h2>
      <p className="mx-1 mb-2.5 text-muted-foreground">{change}</p>
      <Group>
        <Row label={`Update ${templateName}`} disabled={pending} onClick={update} />
        <Row label="Save as a new template" disabled={pending} onClick={() => setNaming(true)} />
        <Row
          label="Only this time"
          disabled={pending}
          onClick={() => settle(`${templateName} stays as it was`)}
        />
      </Group>
      <BottomSheet open={naming} onOpenChange={(open) => !pending && setNaming(open)} title="Name the template">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !pending) void create();
          }}
        >
          <input
            type="text"
            aria-label="Template name"
            placeholder={`${templateName} 2`}
            maxLength={60}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mb-4 h-[54px] w-full rounded-[16px] bg-card px-4 text-[17px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
          <MainButton type="submit" pending={pending} disabled={!name.trim()}>
            Save template
          </MainButton>
        </form>
      </BottomSheet>
    </>
  );
}
