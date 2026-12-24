"use client";

import { useState } from "react";

import { Group } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { SwitchRow } from "@/components/stark/switch-row";

/** What's inside the "Report a problem" sheet. */
export function ReportForm({ onSent }: { onSent: () => void }) {
  const [text, setText] = useState("");
  const [wantsReply, setWantsReply] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "failed" | "too many">("idle");

  const send = async () => {
    setState("sending");
    try {
      const { ok, status } = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, wantsReply }),
      });
      if (ok) return onSent();
      setState(status === 429 ? "too many" : "failed");
    } catch {
      setState("failed");
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && state !== "sending") void send();
      }}
    >
      <textarea
        aria-label="What went wrong?"
        placeholder="What did you do, and what happened?"
        // The same as MAX_REPORT_LENGTH on the server
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="mb-3 block h-36 w-full resize-none rounded-[20px] bg-card px-4 py-3 text-[16px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Group className="mb-4">
        <SwitchRow
          label="I'd like a reply"
          detail="Your email address is sent too."
          checked={wantsReply}
          onChange={setWantsReply}
        />
      </Group>
      {(state === "failed" || state === "too many") && (
        <p role="alert" className="px-1 pb-3 text-destructive">
          {state === "failed"
            ? "Couldn't send that. Check your connection and try again."
            : "You've sent a few today already. Try again tomorrow."}
        </p>
      )}
      <MainButton type="submit" pending={state === "sending"} disabled={!text.trim()}>
        Send report
      </MainButton>
    </form>
  );
}
