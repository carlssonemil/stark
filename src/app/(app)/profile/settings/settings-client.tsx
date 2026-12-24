"use client";

import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Choices } from "@/components/stark/choices";
import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { PageColumn } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { SwitchRow } from "@/components/stark/switch-row";
import { ValueControl } from "@/components/stark/value-control";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { clearBrowserSession } from "@/lib/auth/browser-session";
import { authClient } from "@/lib/auth/client";
import { formatClock } from "@/lib/format";
import type { Preferences } from "@/lib/preferences";
import { unsubscribeFromPush, unsubscribeOtherDevices } from "@/lib/push-subscription";
import { savePreference, saveProfile } from "@/lib/save-preference";
import { useNotificationPermission } from "@/lib/use-notification-permission";
import { useTimerStore } from "@/stores/timer-store";
import { ExportFiles } from "./export-sheet";
import { ReportForm } from "./report-form";

const REST = [45, 60, 90, 120, 180, 300].map((s) => ({ value: String(s), label: formatClock(s) }));
const REPS = [5, 6, 8, 10, 12, 15].map((n) => ({ value: String(n), label: `${n} reps` }));
const WEIGHT = [{ value: "kg", label: "kg" }, { value: "lbs", label: "lbs" }] as const;
const DISTANCE = [{ value: "km", label: "km" }, { value: "mi", label: "mi" }] as const;
const LOOK = [{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "Auto" }] as const;

const TITLE = "mx-1 mt-6 mb-2.5 text-[19px] font-semibold tracking-[-0.02em]";
const NOTE = "mx-1 mt-2.5 text-[14px] text-muted-foreground";
const never = () => () => {};

export function SettingsClient({ name: savedName, email }: { name: string; email: string }) {
  const router = useRouter();
  const saved = useUserPreferences();
  const [changes, setChanges] = useState<Partial<Preferences>>({});
  const prefs = { ...saved, ...changes };
  const { theme, setTheme } = useTheme();
  // The server doesn't know the look
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const { permission, ask } = useNotificationPermission();
  const [name, setName] = useState(savedName);
  const [open, setOpen] = useState<"rest" | "reps" | "export" | "name" | "sign out" | "sign out others" | "report" | "delete" | null>(null);

  const change = async <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    const before = prefs[key];
    if (value === before) return;
    setChanges((c) => ({ ...c, [key]: value }));
    try {
      await savePreference(key, value);
      router.refresh();
    } catch {
      setChanges((c) => (c[key] === value ? { ...c, [key]: before } : c));
      toast.error("Couldn't save that. Check your connection and try again.");
    }
  };

  const setAlerts = async (on: boolean) => {
    if (on && permission !== "granted" && !(await ask())) return;
    await change("restAlerts", on);
  };

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7">
      <PageColumn width={640}>
        <PageTitle back={{ href: "/profile", label: "Me" }}>Settings</PageTitle>

        <h2 className={TITLE}>Training</h2>
        <Group className="[&>*]:min-h-[62px]">
          <Row
            label="Rest between sets"
            trailing={<ValueControl>{formatClock(prefs.defaultRestSeconds)}</ValueControl>}
            onClick={() => setOpen("rest")}
          />
          <Row
            label="Add weight after"
            trailing={<ValueControl>{prefs.progressionRepTarget} reps</ValueControl>}
            onClick={() => setOpen("reps")}
          />
          {permission === "denied" ? (
            <Row
              label="Alert when rest is over"
              detail="Blocked. Allow notifications for Stark in your phone's or browser's settings."
            />
          ) : permission === "unsupported" ? (
            <Row label="Alert when rest is over" detail="Put Stark on your Home Screen first. Your browser only allows alerts there." />
          ) : (
            <SwitchRow
              label="Alert when rest is over"
              checked={permission === "granted" && prefs.restAlerts}
              disabled={permission === null}
              onChange={setAlerts}
            />
          )}
        </Group>
        <p className={NOTE}>
          Reach {prefs.progressionRepTarget} reps on your last set and the weight goes up next time.
        </p>

        <h2 className={TITLE}>App</h2>
        <Group>
          <Line label="Weight">
            <Choices layout="inline" label="Weight" options={[...WEIGHT]} value={prefs.weightUnit} onChange={(v) => change("weightUnit", v)} />
          </Line>
          <Line label="Distance">
            <Choices layout="inline" label="Distance" options={[...DISTANCE]} value={prefs.distanceUnit} onChange={(v) => change("distanceUnit", v)} />
          </Line>
          <Line label="Look">
            <Choices
              layout="inline"
              label="Look"
              options={[...LOOK]}
              value={inBrowser ? (LOOK.find((l) => l.value === theme)?.value ?? null) : null}
              onChange={setTheme}
            />
          </Line>
        </Group>
        <p className={NOTE}>Weights you&apos;ve already logged keep their number when you change unit.</p>

        <h2 className={TITLE}>Data</h2>
        <Group>
          <Row label="Import from Fitbod" href="/profile/settings/import" />
          <Row label="Export your data" onClick={() => setOpen("export")} />
        </Group>

        <h2 className={TITLE}>Account</h2>
        <Group>
          <Row
            label="Name"
            trailing={<ValueControl><span className="max-w-[40vw] truncate">{name || "Add"}</span></ValueControl>}
            onClick={() => setOpen("name")}
          />
          <Row label="Google" value={<span className="max-w-[60vw] truncate lg:max-w-none">{email}</span>} />
          <Row label="Sign out" onClick={() => setOpen("sign out")} />
          <Row label="Sign out other devices" onClick={() => setOpen("sign out others")} />
          <Row label="Delete account" tone="delete" onClick={() => setOpen("delete")} />
        </Group>

        <h2 className={TITLE}>Help</h2>
        <Group>
          <Row label="Report a problem" onClick={() => setOpen("report")} />
          <Row label="Privacy" href="/privacy" />
          <Row label="Terms" href="/terms" />
        </Group>
      </PageColumn>

      <BottomSheet
        open={open === "rest"}
        onOpenChange={() => setOpen(null)}
        title="Rest between sets"
        description="You can still change it for a single exercise."
      >
        <Choices
          layout="grid"
          label="Rest between sets"
          options={REST}
          value={String(prefs.defaultRestSeconds)}
          onChange={(v) => {
            setOpen(null);
            void change("defaultRestSeconds", Number(v));
          }}
        />
      </BottomSheet>
      <BottomSheet
        open={open === "reps"}
        onOpenChange={() => setOpen(null)}
        title="Add weight after"
        description="Reach this many reps on your last set and the weight goes up next time."
      >
        <Choices
          layout="grid"
          label="Add weight after"
          options={REPS}
          value={String(prefs.progressionRepTarget)}
          onChange={(v) => {
            setOpen(null);
            void change("progressionRepTarget", Number(v));
          }}
        />
      </BottomSheet>
      <BottomSheet
        open={open === "export"}
        onOpenChange={() => setOpen(null)}
        title="Export your data"
        description="The spreadsheet has every set you've finished. The full copy also has your templates, bests, body weight and settings, in a format for other apps."
      >
        <ExportFiles />
      </BottomSheet>
      <BottomSheet open={open === "name"} onOpenChange={() => setOpen(null)} title="Your name">
        <NameForm
          name={name}
          onSaved={(next) => {
            setName(next);
            setOpen(null);
          }}
        />
      </BottomSheet>
      <BottomSheet
        open={open === "sign out"}
        onOpenChange={() => setOpen(null)}
        title="Sign out?"
        description="Your workouts are safe and will be here when you're back."
      >
        <SignOut label="Sign out" stayLabel="Stay signed in" onSignOut={signOut} onStay={() => setOpen(null)} />
      </BottomSheet>
      <BottomSheet
        open={open === "sign out others"}
        onOpenChange={() => setOpen(null)}
        title="Sign out other devices?"
        description="Use this if you forgot to sign out somewhere. You stay signed in here. It can take up to 20 minutes."
      >
        <SignOut
          label="Sign out others"
          stayLabel="Cancel"
          onSignOut={async () => {
            await signOutOthers();
            setOpen(null);
            toast("Your other devices are signed out");
          }}
          onStay={() => setOpen(null)}
        />
      </BottomSheet>
      <BottomSheet
        open={open === "report"}
        onOpenChange={() => setOpen(null)}
        title="Report a problem"
        description="It goes straight to the person who makes Stark."
      >
        <ReportForm
          onSent={() => {
            setOpen(null);
            toast("Thanks, your report is sent");
          }}
        />
      </BottomSheet>
      <ConfirmSheet
        open={open === "delete"}
        onOpenChange={() => setOpen(null)}
        title="Delete your account?"
        description="Your workouts, templates, bests and body weight are deleted right away. You can't undo this."
        keepLabel="Keep account"
        deleteLabel="Delete account"
        onConfirm={deleteAccount}
      />
    </div>
  );
}

async function deleteAccount() {
  const { ok, status } = await fetch("/api/account", { method: "DELETE" });
  // 401 means signed out, perhaps because an earlier try worked but its answer
  // got lost.
  if (!ok && status !== 401) throw new Error(`Couldn't delete the account (${status})`);
  // Otherwise a rest that's still running would send an alert.
  if (useTimerStore.getState().isRunning) useTimerStore.getState().reset();
  clearBrowserSession();
  // A full page load, as when signing out.
  window.location.assign(ok ? "/auth/login?deleted" : "/auth/login");
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="relative flex min-h-[54px] items-center justify-between gap-3 px-4 py-[7px] text-[16px] not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border">
    {label}
    {children}
  </div>
);

function NameForm({ name, onSaved }: { name: string; onSaved: (name: string) => void }) {
  const [text, setText] = useState(name);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  const save = async () => {
    setState("saving");
    try {
      await saveProfile({ display_name: text.trim() });
      onSaved(text.trim());
    } catch {
      setState("failed");
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && state !== "saving") void save();
      }}
    >
      <input
        type="text"
        aria-label="Name"
        autoComplete="name"
        enterKeyHint="done"
        maxLength={60}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="mb-4 h-[54px] w-full rounded-[16px] bg-card px-4 text-[17px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {state === "failed" && (
        <p role="alert" className="px-1 pb-3 text-destructive">
          Couldn&apos;t save your name. Check your connection and try again.
        </p>
      )}
      <MainButton type="submit" pending={state === "saving"} disabled={!text.trim()}>
        Save name
      </MainButton>
    </form>
  );
}

async function signOut() {
  const { error } = await authClient.signOut();
  if (error) throw error;
  await unsubscribeFromPush();
  clearBrowserSession();
  // A full page load, so the next person on this device can't see anything
  // still held in memory.
  window.location.assign("/auth/login");
}

async function signOutOthers() {
  const { error } = await authClient.revokeOtherSessions();
  if (error) throw error;
  await unsubscribeOtherDevices();
}

type SignOutProps = { label: string; stayLabel: string; onSignOut: () => Promise<void>; onStay: () => void };

function SignOut({ label, stayLabel, onSignOut, onStay }: SignOutProps) {
  const [state, setState] = useState<"idle" | "leaving" | "failed">("idle");

  const leave = async () => {
    setState("leaving");
    try {
      await onSignOut();
    } catch {
      setState("failed");
    }
  };

  return (
    <>
      {state === "failed" && (
        <p role="alert" className="px-1 pb-3 text-destructive">
          Couldn&apos;t sign out. Check your connection and try again.
        </p>
      )}
      <MainButton tone="grey" pending={state === "leaving"} onClick={leave}>
        {label}
      </MainButton>
      <button
        type="button"
        onClick={onStay}
        className="mt-1.5 block h-12 w-full rounded-full text-center font-medium outline-none hover:bg-raised/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {stayLabel}
      </button>
    </>
  );
}
