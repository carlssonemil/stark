const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 80;
const ROOM = WIDTH - 2 * MARGIN;
/** Between the number and what it counts. */
const GAP = 60;

/** The arm from `public/icon.svg`, drawn in a 24 by 24 square. */
const ARM =
  "M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-.4 0-.74-.06-1.036-.175C8.5 8 9.2 11 8.9 13.3Q10.5 12.5 12.409 13.017Z";
const ARM_LINE = "M15.4 14.3a5 5 0 0 0-7.3 2.2";

type ShareImage = {
  /** "New achievement", or when it was earned. */
  label: string;
  /** "400" */
  number: string;
  /** "workouts" */
  unit: string;
};

/** Without a trailing slash or "https://". */
const address = () => new URL(process.env.NEXT_PUBLIC_APP_URL || window.location.origin).host;

/** Breaks text into lines that fit. Exported for its test. */
export function wrapLines(text: string, fits: (line: string) => boolean): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && fits(`${last} ${word}`)) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The achievement as a picture. Takes its font and colours from `element`. */
async function drawAchievement({ label, number, unit }: ShareImage, element: Element): Promise<File> {
  const style = getComputedStyle(element);
  const font = (size: number, weight = 600) => `${weight} ${size}px ${style.fontFamily}`;
  await Promise.all([document.fonts.load(font(100)), document.fonts.load(font(100, 400))]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn't draw the image");
  const red = style.getPropertyValue("--primary");
  const white = style.getPropertyValue("--primary-foreground");

  // Not every browser can set the space between letters, so they're placed one by one. `tight` is part of the size.
  const widthOf = (text: string, size: number, tight: number) => context.measureText(text).width - text.length * size * tight;
  const write = (text: string, x: number, y: number, size: number, tight: number) =>
    [...text].forEach((letter, i) => context.fillText(letter, x + widthOf(text.slice(0, i), size, tight), y));

  context.fillStyle = red;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = white;

  context.font = font(60);
  write(label, MARGIN, 136, 60, 0.02);

  let big = 450;
  context.font = font(big);
  big = Math.min(big, (big * ROOM) / widthOf(number, big, 0.07));
  let small = 112;
  let lines: string[] = [];
  // Long names get smaller until they fit on three lines.
  for (; small > 50; small -= 8) {
    context.font = font(small);
    const fits = (line: string) => widthOf(line, small, 0.045) <= ROOM;
    lines = wrapLines(unit, fits);
    if (lines.length <= 3 && lines.every(fits)) break;
  }
  const lineHeight = small * 1.1;
  // A number is about 0.73 of its font size high.
  const height = big * 0.73 + GAP + lines.length * lineHeight;
  const top = (180 + HEIGHT - 190 - height) / 2;
  context.font = font(big);
  write(number, MARGIN - big * 0.05, top + big * 0.73, big, 0.07);
  context.font = font(small);
  lines.forEach((line, i) => write(line, MARGIN, top + big * 0.73 + GAP + small * 0.85 + i * lineHeight, small, 0.045));

  const baseline = HEIGHT - 86;
  context.save();
  context.translate(MARGIN - 6, baseline - 68);
  context.scale(3.7, 3.7);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = white;
  context.lineWidth = 1.3;
  context.fill(new Path2D(ARM));
  context.stroke(new Path2D(ARM));
  context.strokeStyle = red;
  context.lineWidth = 1.5;
  context.stroke(new Path2D(ARM_LINE));
  context.restore();
  context.font = font(68);
  write("Stark", MARGIN + 104, baseline, 68, 0.04);
  context.font = font(50, 400);
  const link = address();
  write(link, WIDTH - MARGIN - widthOf(link, 50, 0.01), baseline, 50, 0.01);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't save the image");
  return new File([blob], "stark-achievement.png", { type: "image/png" });
}

/** Opens the share menu with a picture, or downloads it where that isn't possible. Rejects when it can't be made. */
export async function shareAchievement(image: ShareImage, element: Element): Promise<void> {
  const file = await drawAchievement(image, element);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      // Closing the menu isn't a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
