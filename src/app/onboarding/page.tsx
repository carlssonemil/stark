"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Bell, BellOff, CheckCircle2, Loader, Monitor, Moon, Share, Sun } from "lucide-react";
import { checkSession, getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { subscribeToPush } from "@/lib/push-subscription";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const onboardingSchema = z.object({
  displayName: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(50, "Name is too long"),
  preferredUnit: z.enum(["kg", "lbs"]),
  preferredDistanceUnit: z.enum(["km", "mi"]),
  bodyWeight: z.string().optional(),
});

type OnboardingValues = z.infer<typeof onboardingSchema>;

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark",  label: "Dark",  icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"profile" | "notifications">("profile");
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("default");
  const [requestingPermission, setRequestingPermission] = useState(false);

  const { register, handleSubmit, watch, setValue, formState: { errors } } =
    useForm<OnboardingValues>({
      resolver: zodResolver(onboardingSchema),
      defaultValues: { preferredUnit: "kg", preferredDistanceUnit: "km" },
    });

  const unit = watch("preferredUnit");
  const distanceUnit = watch("preferredDistanceUnit");

  // Prefill display name from email
  useEffect(() => {
    if (typeof Notification !== "undefined") {
      setNotifPermission(Notification.permission);
    } else {
      setNotifPermission("unsupported");
    }
  }, []);

  // Prefill display name from email
  useEffect(() => {
    async function prefill() {
      const user = await getCurrentUser();
      if (!user?.email) return;
      const local = user.email.split("@")[0];
      // Capitalise first letter, replace dots/underscores/hyphens with spaces
      const pretty = local
        .replace(/[._\-]/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
        .trim();
      setValue("displayName", pretty);
    }
    prefill();
  }, [setValue]);

  async function onSubmit(values: OnboardingValues) {
    setLoading(true);
    const check = await checkSession();
    if (check.status === "signed-out") {
      router.push("/auth/login");
      return;
    }
    if (check.status === "unavailable") {
      toast.error("Couldn't reach Stark. Check your connection and try again.");
      setLoading(false);
      return;
    }

    const { user } = check;
    const supabase = createClient();
    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      display_name: values.displayName,
      preferred_unit: values.preferredUnit,
      preferred_distance_unit: values.preferredDistanceUnit,
      onboarded: true,
    });

    if (error) {
      toast.error("Failed to save profile. Please try again.");
      setLoading(false);
      return;
    }

    // Optionally log starting body weight
    const bw = parseFloat(values.bodyWeight ?? "");
    if (bw > 0 && bw <= 500) {
      await supabase
        .from("body_weight_logs")
        .insert({ user_id: user.id, weight: bw });
    }

    setStep("notifications");
    setLoading(false);
  }

  async function handleRequestPermission() {
    if (typeof Notification === "undefined") return;
    setRequestingPermission(true);
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === "granted") {
        await subscribeToPush();
        toast.success("Notifications enabled!");
      }
    } finally {
      setRequestingPermission(false);
    }
  }

  if (step === "notifications") {
    return (
      <div className="flex min-h-dvh items-center justify-center p-4">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-2 text-center">
            <p className="text-3xl font-bold text-primary">Stark</p>
            <h1 className="text-xl font-semibold">Get the best experience</h1>
            <p className="text-sm text-muted-foreground">
              Two quick steps to unlock everything
            </p>
          </div>

          <div className="space-y-4">
            {/* Add to home screen */}
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Share className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-sm">Add to Home Screen</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    In Safari, tap the <strong>Share</strong> button then{" "}
                    <strong>Add to Home Screen</strong>. This enables background
                    notifications and a full-screen experience.
                  </p>
                </div>
              </div>
            </div>

            {/* Notifications */}
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  {notifPermission === "granted" ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : notifPermission === "denied" ? (
                    <BellOff className="h-4 w-4" />
                  ) : (
                    <Bell className="h-4 w-4" />
                  )}
                </span>
                <div className="flex-1">
                  <p className="font-semibold text-sm">Rest timer notifications</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {notifPermission === "granted"
                      ? "Notifications are enabled. You'll be alerted when your rest timer finishes."
                      : notifPermission === "denied"
                      ? "Notifications are blocked. Enable them in Settings → Stark → Notifications."
                      : notifPermission === "unsupported"
                      ? "Notifications require the app to be added to your home screen first."
                      : "Allow notifications so the rest timer can alert you even when the screen is off."}
                  </p>
                  {notifPermission !== "granted" && notifPermission !== "denied" && notifPermission !== "unsupported" && (
                    <Button
                      size="sm"
                      className="mt-3 w-full"
                      onClick={handleRequestPermission}
                      disabled={requestingPermission}
                    >
                      {requestingPermission ? <Loader className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Enable notifications
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <Button
            className="w-full"
            size="lg"
            onClick={() => { router.push("/"); router.refresh(); }}
          >
            {notifPermission === "granted" ? "Let's go!" : "Skip for now"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-2 text-center">
          <p className="text-3xl font-bold text-primary">Stark</p>
          <h1 className="text-xl font-semibold">Set up your profile</h1>
          <p className="text-sm text-muted-foreground">
            Just a couple of things to get you started
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* Display name */}
          <div className="space-y-1.5">
            <Label htmlFor="displayName">Your name</Label>
            <Input
              id="displayName"
              type="text"
              placeholder="Alex"
              autoComplete="name"
              {...register("displayName")}
            />
            {errors.displayName && (
              <p className="text-xs text-destructive">{errors.displayName.message}</p>
            )}
          </div>

          {/* Weight unit */}
          <div className="space-y-2">
            <Label>Preferred weight unit</Label>
            <RadioGroup
              value={unit}
              onValueChange={(v) => setValue("preferredUnit", v as "kg" | "lbs")}
            >
              {([
                { value: "kg", label: "Kilogram", abbr: "(kg)" },
                { value: "lbs", label: "Pounds", abbr: "(lbs)" },
              ] as const).map(({ value, label, abbr }) => (
                <FieldLabel key={value} htmlFor={`onb-weight-${value}`}>
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>
                        {label}{" "}
                        <span className="font-normal text-muted-foreground">{abbr}</span>
                      </FieldTitle>
                    </FieldContent>
                    <RadioGroupItem value={value} id={`onb-weight-${value}`} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </div>

          {/* Distance unit */}
          <div className="space-y-2">
            <Label>Preferred distance unit</Label>
            <RadioGroup
              value={distanceUnit}
              onValueChange={(v) => setValue("preferredDistanceUnit", v as "km" | "mi")}
            >
              {([
                { value: "km", label: "Kilometers", abbr: "(km)" },
                { value: "mi", label: "Miles", abbr: "(mi)" },
              ] as const).map(({ value, label, abbr }) => (
                <FieldLabel key={value} htmlFor={`onb-distance-${value}`}>
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>
                        {label}{" "}
                        <span className="font-normal text-muted-foreground">{abbr}</span>
                      </FieldTitle>
                    </FieldContent>
                    <RadioGroupItem value={value} id={`onb-distance-${value}`} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </div>

          {/* Theme */}
          <div className="space-y-2">
            <Label>Appearance</Label>
            <RadioGroup value={theme} onValueChange={setTheme}>
              {THEMES.map(({ value, label, icon: Icon }) => (
                <FieldLabel key={value} htmlFor={`onb-theme-${value}`}>
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>
                        <Icon className="h-4 w-4" />
                        {label}
                      </FieldTitle>
                    </FieldContent>
                    <RadioGroupItem value={value} id={`onb-theme-${value}`} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </div>

          {/* Body weight (optional) */}
          <div className="space-y-1.5">
            <Label htmlFor="bodyWeight">
              Starting body weight{" "}
              <span className="text-xs text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="bodyWeight"
              type="number"
              step="0.1"
              min="1"
              max="500"
              placeholder={`e.g. 75 ${unit}`}
              {...register("bodyWeight")}
            />
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? <Loader className="mr-2 h-5 w-5 animate-spin" /> : null}
            {loading ? "Saving…" : "Get started"}
          </Button>
        </form>
      </div>
    </div>
  );
}
