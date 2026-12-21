"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Bell, BellOff, CheckCircle2, ChevronLeft, Loader, LogOut, Monitor, Moon, Sun, Timer, TrendingUp } from "lucide-react";
import { clearBrowserSession, getCurrentUser } from "@/lib/auth/browser-session";
import { authClient } from "@/lib/auth/client";
import { createClient } from "@/lib/db/client";
import { subscribeToPush } from "@/lib/push-subscription";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldLabel, FieldTitle } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { FitbodImport } from "./fitbod-import";

const REST_PRESETS = [
  { value: 45, label: "45s" },
  { value: 60, label: "1 min" },
  { value: 90, label: "1:30" },
  { value: 120, label: "2 min" },
  { value: 180, label: "3 min" },
  { value: 300, label: "5 min" },
] as const;

const REP_TARGET_PRESETS = [
  { value: 4, label: "4 reps" },
  { value: 5, label: "5 reps" },
  { value: 6, label: "6 reps" },
  { value: 8, label: "8 reps" },
  { value: 10, label: "10 reps" },
  { value: 12, label: "12 reps" },
] as const;

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

interface Props {
  preferredUnit: "kg" | "lbs";
  preferredDistanceUnit: "km" | "mi";
  defaultRestSeconds: number;
  progressionRepTarget: number;
}

export function SettingsClient({ preferredUnit: initialUnit, preferredDistanceUnit: initialDistanceUnit, defaultRestSeconds: initialRestSeconds, progressionRepTarget: initialRepTarget }: Props) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [unit, setUnit] = useState<"kg" | "lbs">(initialUnit);
  const [savingUnit, setSavingUnit] = useState(false);
  const [distanceUnit, setDistanceUnit] = useState<"km" | "mi">(initialDistanceUnit);
  const [savingDistanceUnit, setSavingDistanceUnit] = useState(false);
  const [restSeconds, setRestSeconds] = useState(initialRestSeconds);
  const [savingRest, setSavingRest] = useState(false);
  const [repTarget, setRepTarget] = useState(initialRepTarget);
  const [savingRepTarget, setSavingRepTarget] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("default");
  const [requestingPermission, setRequestingPermission] = useState(false);

  useEffect(() => {
    if (typeof Notification !== "undefined") {
      setNotifPermission(Notification.permission);
    } else {
      setNotifPermission("unsupported");
    }
  }, []);

  async function handleUnitChange(newUnit: "kg" | "lbs") {
    if (newUnit === unit) return;
    setUnit(newUnit);
    setSavingUnit(true);
    try {
      const supabase = createClient();
      const user = await getCurrentUser();
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("profiles")
        .update({ preferred_unit: newUnit })
        .eq("id", user.id);
      if (error) throw error;
      toast.success(`Unit changed to ${newUnit}`);
      router.refresh();
    } catch {
      toast.error("Failed to save setting");
      setUnit(initialUnit);
    } finally {
      setSavingUnit(false);
    }
  }

  async function handleDistanceUnitChange(newUnit: "km" | "mi") {
    if (newUnit === distanceUnit) return;
    setDistanceUnit(newUnit);
    setSavingDistanceUnit(true);
    try {
      const supabase = createClient();
      const user = await getCurrentUser();
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("profiles")
        .update({ preferred_distance_unit: newUnit })
        .eq("id", user.id);
      if (error) throw error;
      toast.success(`Distance unit changed to ${newUnit}`);
      router.refresh();
    } catch {
      toast.error("Failed to save setting");
      setDistanceUnit(distanceUnit);
    } finally {
      setSavingDistanceUnit(false);
    }
  }

  async function handleRestSecondsChange(newSeconds: number) {
    if (newSeconds === restSeconds) return;
    setRestSeconds(newSeconds);
    setSavingRest(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("set_profile_preference", {
        p_key: "default_rest_seconds",
        p_value: newSeconds,
      });
      if (error) throw error;
      toast.success("Rest timer updated");
      router.refresh();
    } catch {
      toast.error("Failed to save setting");
      setRestSeconds(initialRestSeconds);
    } finally {
      setSavingRest(false);
    }
  }

  async function handleRepTargetChange(newTarget: number) {
    if (newTarget === repTarget) return;
    setRepTarget(newTarget);
    setSavingRepTarget(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("set_profile_preference", {
        p_key: "progression_rep_target",
        p_value: newTarget,
      });
      if (error) throw error;
      toast.success("Progression target updated");
      router.refresh();
    } catch {
      toast.error("Failed to save setting");
      setRepTarget(initialRepTarget);
    } finally {
      setSavingRepTarget(false);
    }
  }

  async function handleRequestNotifications() {
    if (typeof Notification === "undefined") return;
    setRequestingPermission(true);
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === "granted") {
        await subscribeToPush();
        toast.success("Notifications enabled!");
      } else if (result === "denied") {
        toast.error("Notifications blocked. Enable them in Settings → Stark.");
      }
    } finally {
      setRequestingPermission(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    const signedOut = await authClient.signOut().then(
      ({ error }) => !error,
      () => false,
    );
    if (!signedOut) {
      toast.error("Couldn't sign out. Try again.");
      setSigningOut(false);
      return;
    }
    clearBrowserSession();
    // A full page load, so the next person on this device can't see templates
    // or workouts still held in memory.
    window.location.assign("/auth/login");
  }

  return (
    <div className="space-y-6 p-4 pt-6">
      <header className="flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="text-2xl font-bold">Settings</h1>
      </header>

      {/* Weight unit */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Weight Unit</CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup
            value={unit}
            onValueChange={(v) => handleUnitChange(v as "kg" | "lbs")}
            disabled={savingUnit}
          >
            {([
              { value: "kg", label: "Kilogram", abbr: "(kg)" },
              { value: "lbs", label: "Pounds", abbr: "(lbs)" },
            ] as const).map(({ value, label, abbr }) => (
              <FieldLabel key={value} htmlFor={`weight-${value}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>
                      {label}{" "}
                      <span className="font-normal text-muted-foreground">{abbr}</span>
                    </FieldTitle>
                  </FieldContent>
                  <RadioGroupItem value={value} id={`weight-${value}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Distance unit */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Distance Unit</CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup
            value={distanceUnit}
            onValueChange={(v) => handleDistanceUnitChange(v as "km" | "mi")}
            disabled={savingDistanceUnit}
          >
            {([
              { value: "km", label: "Kilometers", abbr: "(km)" },
              { value: "mi", label: "Miles", abbr: "(mi)" },
            ] as const).map(({ value, label, abbr }) => (
              <FieldLabel key={value} htmlFor={`distance-${value}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>
                      {label}{" "}
                      <span className="font-normal text-muted-foreground">{abbr}</span>
                    </FieldTitle>
                  </FieldContent>
                  <RadioGroupItem value={value} id={`distance-${value}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Rest timer */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            <Timer className="mr-2 inline-block h-4 w-4" />
            Default Rest Timer
          </CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup
            value={String(restSeconds)}
            onValueChange={(v) => handleRestSecondsChange(Number(v))}
            disabled={savingRest}
          >
            {REST_PRESETS.map(({ value, label }) => (
              <FieldLabel key={value} htmlFor={`rest-${value}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>{label}</FieldTitle>
                  </FieldContent>
                  <RadioGroupItem value={String(value)} id={`rest-${value}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Progression rep target */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            <TrendingUp className="mr-2 inline-block h-4 w-4" />
            Progression Target
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">
            Hit this many reps and the weight increases next session. Fall short and reps increase by 1 instead.
          </p>
          <RadioGroup
            value={String(repTarget)}
            onValueChange={(v) => handleRepTargetChange(Number(v))}
            disabled={savingRepTarget}
          >
            {REP_TARGET_PRESETS.map(({ value, label }) => (
              <FieldLabel key={value} htmlFor={`rep-target-${value}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>{label}</FieldTitle>
                  </FieldContent>
                  <RadioGroupItem value={String(value)} id={`rep-target-${value}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Appearance</CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup value={theme} onValueChange={setTheme}>
            {THEMES.map(({ value, label, icon: Icon }) => (
              <FieldLabel key={value} htmlFor={`theme-${value}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>
                      <Icon className="h-4 w-4" />
                      {label}
                    </FieldTitle>
                  </FieldContent>
                  <RadioGroupItem value={value} id={`theme-${value}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Notifications */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Notifications</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
                {notifPermission === "granted" ? (
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                ) : notifPermission === "denied" ? (
                  <BellOff className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Bell className="h-4 w-4 text-muted-foreground" />
                )}
              </span>
              <div>
                <p className="text-sm font-medium">Rest timer alerts</p>
                <p className="text-xs text-muted-foreground">
                  {notifPermission === "granted"
                    ? "Enabled"
                    : notifPermission === "denied"
                    ? "Blocked — enable in system Settings"
                    : notifPermission === "unsupported"
                    ? "Add app to Home Screen to enable"
                    : "Not yet enabled"}
                </p>
              </div>
            </div>
            {notifPermission !== "granted" && notifPermission !== "denied" && notifPermission !== "unsupported" && (
              <Button
                size="sm"
                onClick={handleRequestNotifications}
                disabled={requestingPermission}
              >
                {requestingPermission ? <Loader className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Enable
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Import data */}
      <FitbodImport />

      {/* Sign out */}
      <div>
        <Separator className="mb-4" />
        <Button
          variant="destructive"
          className="w-full"
          onClick={handleSignOut}
          disabled={signingOut}
        >
          <LogOut className="mr-2 h-4 w-4" />
          {signingOut ? "Signing out…" : "Sign out"}
        </Button>
      </div>
    </div>
  );
}
