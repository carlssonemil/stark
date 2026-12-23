"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { LegalLink } from "@/components/legal-link";
import { Choices } from "@/components/stark/choices";
import { MainButton } from "@/components/stark/main-button";
import { NumberStepper } from "@/components/stark/number-stepper";
import { checkSession } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { useNotificationPermission } from "@/lib/use-notification-permission";
import type { DistanceUnit, WeightUnit } from "@/lib/utils";
import { InstallStep, useInstallGuide } from "./install-step";
import { SecondButton, Step } from "./step";

const MAX_WEIGHT = 999;

/** The name from Google, or one made of the email address. */
export function defaultName({ name, email }: { name: string; email: string }): string {
  return (
    name.trim() ||
    email
      .split("@")[0]
      .replace(/[._-]+/g, " ")
      .trim()
      .replace(/(^| )\w/g, (c) => c.toUpperCase())
  );
}

export function Setup() {
  const router = useRouter();
  const guide = useInstallGuide();
  const { permission, ask } = useNotificationPermission();
  const [step, setStep] = useState<"units" | "weight" | "install" | "alerts">("units");
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("kg");
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>("km");
  const [typed, setTyped] = useState<number | null>(null);
  const weight = typed ?? (weightUnit === "kg" ? 75 : 165);
  const [saving, setSaving] = useState<"weight" | "skip" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const finish = () => router.replace("/");
  const afterInstall = () => (permission === "default" ? setStep("alerts") : finish());

  const save = async (withWeight: boolean) => {
    setSaving(withWeight ? "weight" : "skip");
    setProblem(null);
    const check = await checkSession();
    // Only a real logout may lead to login, never an outage
    if (check.status === "signed-out") return router.replace("/auth/login");
    try {
      if (check.status !== "signed-in") throw new Error("Couldn't check the login");
      const { user } = check;
      const db = createClient();
      await db
        .from("profiles")
        .upsert({
          id: user.id,
          display_name: defaultName(user),
          preferred_unit: weightUnit,
          preferred_distance_unit: distanceUnit,
          onboarded: true,
        })
        .throwOnError();
      if (withWeight) await db.from("body_weight_logs").insert({ user_id: user.id, weight }).throwOnError();
      if (guide === "skip") afterInstall();
      else setStep("install");
    } catch {
      setProblem("Couldn't save your answers. Check your connection and try again.");
    }
    setSaving(null);
  };

  if (step === "units")
    return (
      <Step
        number={1}
        title="What do you lift in?"
        footer={
          <>
            {/* Has to come before anything is saved */}
            <p className="px-1 pb-4 text-[14px] leading-[1.45] text-muted-foreground">
              By continuing, you agree to the <LegalLink href="/terms">terms</LegalLink> and let Stark save your training and
              body weight. See the <LegalLink href="/privacy">privacy policy</LegalLink>.
            </p>
            <MainButton onClick={() => setStep("weight")}>Continue</MainButton>
          </>
        }
      >
        <div className="flex flex-col gap-[9px]">
          <Choices
            layout="grid"
            label="Weight"
            options={[{ value: "kg", label: "kg" }, { value: "lbs", label: "lbs" }]}
            value={weightUnit}
            onChange={setWeightUnit}
          />
          <Choices
            layout="grid"
            label="Distance"
            options={[{ value: "km", label: "km" }, { value: "mi", label: "mi" }]}
            value={distanceUnit}
            onChange={setDistanceUnit}
          />
        </div>
      </Step>
    );

  if (step === "weight")
    return (
      <Step
        number={2}
        title="What do you weigh?"
        text="It's only for your own chart."
        onBack={() => setStep("units")}
        footer={
          <>
            {(problem || weight > MAX_WEIGHT) && (
              <p role="alert" className="px-1 pb-3 text-destructive">
                {weight > MAX_WEIGHT ? `${MAX_WEIGHT} is the most it can be.` : problem}
              </p>
            )}
            <MainButton
              pending={saving === "weight"}
              disabled={saving !== null || weight > MAX_WEIGHT}
              onClick={() => save(true)}
            >
              Continue
            </MainButton>
            <SecondButton disabled={saving !== null} onClick={() => save(false)}>
              Skip
            </SecondButton>
          </>
        }
      >
        <NumberStepper value={weight} step={0.1} min={0.1} label="body weight" unit={weightUnit} onChange={setTyped} />
      </Step>
    );

  if (step === "install") return <InstallStep guide={guide} onDone={afterInstall} />;

  return (
    <Step
      number={3}
      title="Know when rest is over"
      text="Stark can alert you even with the phone locked."
      footer={
        <>
          <MainButton
            onClick={async () => {
              // Whatever you answer, setup is done
              await ask().catch(() => false);
              finish();
            }}
          >
            Turn on alerts
          </MainButton>
          <SecondButton onClick={finish}>Not now</SecondButton>
        </>
      }
    />
  );
}
