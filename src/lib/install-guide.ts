export type InstallGuide =
  | "skip" | "prompt"
  | "ios-safari" | "ios-safari-old" | "ios-chrome" | "ios-firefox" | "ios-edge"
  | "android-chrome" | "android-firefox" | "android-samsung" | "android-edge"
  | "generic";

type Environment = {
  userAgent: string;
  maxTouchPoints: number;
  /** Already opened from the Home Screen. */
  standalone: boolean;
  /** The browser can show an install question of its own. */
  canPrompt: boolean;
};

/** Which steps put Stark on the Home Screen in this browser. */
export function installGuide({ userAgent, maxTouchPoints, standalone, canPrompt }: Environment): InstallGuide {
  if (standalone) return "skip";
  const is = (pattern: RegExp) => pattern.test(userAgent);

  // iPads say they're Macs, but no Mac has a touch screen.
  if (is(/iPhone|iPad|iPod/) || (is(/Macintosh/) && maxTouchPoints > 1)) {
    if (is(/CriOS/)) return "ios-chrome";
    if (is(/FxiOS/)) return "ios-firefox";
    if (is(/EdgiOS/)) return "ios-edge";
    // Browsers inside other apps leave out one of these, other browsers add their name.
    const safari = userAgent.match(/Version\/(\d+)[\d.]* (?:Mobile\/\w+ )?Safari\/[\d.]+$/);
    if (!safari) return "generic";
    return Number(safari[1]) >= 26 ? "ios-safari" : "ios-safari-old";
  }
  if (is(/Android/)) {
    if (canPrompt) return "prompt";
    if (is(/Firefox/)) return "android-firefox";
    if (is(/SamsungBrowser/)) return "android-samsung";
    if (is(/EdgA/)) return "android-edge";
    return is(/Chrome\/[\d.]+ (?:Mobile )?Safari\/[\d.]+$/) && !is(/; wv\)/) ? "android-chrome" : "generic";
  }
  return "skip";
}
