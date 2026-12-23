# Redesign every view in Stark

Status: approved by Emil on 2026-12-22. The logo was added to the same rebuild that day.

The clickable mockups in [2026-12-22-redesign-mockups](2026-12-22-redesign-mockups/) show how each screen looks. This document says why, what must hold, and what the mockups can't show. **Where they disagree, this document wins.**

## Why

Emil isn't satisfied with how the app looks. It works, but it reads as a set of cards, badges and colours that all compete for attention. In the gym you glance at your phone between sets and need one answer: what do I lift now?

## Goals

- Each screen has one obvious thing on it, readable at arm's length.
- During a workout, the exercises are a set to pick from, not a fixed order. If a machine is taken, switching takes two taps or one swipe.
- One look across the whole app, minimal in the way Apple, Vercel and Supabase are, still in Inter.
- It works well on a laptop too, above all for looking at progress and history. The phone comes first.
- Everything you can do today still works, except what "Removed" lists.

## Non-goals

- New training features beyond what the screens below need.
- Changes to login, the database provider, or how rest notifications are delivered.

**It has failed if** logging a set takes more taps than today, a set or rest timer is lost, or old workouts can't be opened and edited.

## Approaches

| Direction | Trade-off |
|---|---|
| **"One thing"** (chosen) | One huge element per screen. Fastest to read, but poor for long lists. |
| **"Native"** (borrowed for lists) | Grouped lists like iOS Settings. Clear and familiar, but plain on its own. |
| Three other directions | Shown in the first round and not chosen. |

Emil chose "One thing" with the "Plate red" palette, and "Native" for pages that are mostly lists. For Settings, sentences, tiles, a live example and no page at all were tried and rejected in favour of the grouped list.

## Look

### Colour

| | Dark | Light |
|---|---|---|
| Background | `#0C0C0C` | `#FCFCFC` |
| Background of list pages | `#0C0C0C` | `#F1F1F1`, with white groups |
| Surface | `#1A1A1A` | `#F1F1F1` |
| Raised | `#2A2A2A` | `#E3E3E3` |
| Text | `#F7F7F7` | `#141414` |
| Muted text | `#A3A3A3` | `#636363` |
| Line | `#2B2B2B` | `#E4E4E4` |
| Red | `#DB2636` | `#CE1B2B` |
| Red text | `#FF6B74` | `#CE1B2B` |

Dark sheets are one step lighter: `#141414`, groups `#202020`, raised `#343434`, lines `#303030`.

- **Solid red means the next step, or work you've done:** the main button, progress, workout days, rating bars, charts, tired muscles.
- **Red text means deleting or an error.** Deleting always asks first.
- The main button is grey when nothing needs doing, such as on a rest day.
- Selected choices use the text colour as background, not red. A small round tick in a list may be red.
- No other colours, except Google's logo. No emojis and no coloured muscle labels.
- Text has a contrast of at least 4.5:1 in both modes.

### Type and shape

- Inter. Headlines are large, weight 600, letter-spacing -0.045 to -0.06em. Numbers use equal-width digits.
- Text is at least 13px, except 11px in the bottom navigation. No small capitals.
- **No single word on its own row**, unless the text can't fit any other way. Use `text-wrap: balance`, non-breaking spaces between numbers and units, or shorter copy. Long exercise names are the accepted exception. Check this at 320, 375 and 430px, on the earlier mockups' screens too: they predate the rule.
- Main button: one per screen, 64px high, fully rounded, at the bottom.
- Groups have 20–22px corners, sheets 28px. Sheets slide up in 0.32s with `cubic-bezier(.32,.72,0,1)`.
- Values you can change sit in a raised grey control. Plain muted text is never the only sign that something can be edited.
- Tap targets are at least 44px. Reduced motion is respected.
- Copy is short, plain and in sentence case.

### Navigation

Home, History, Plan, **Progress** (today's Stats) and Me. Shown on every page except workouts, login and setup.

### Laptop

Mockup: `progress-laptop.html`

From 1024px wide, as today, the navigation is a side menu instead of a bottom bar. Below that, the phone layout is centred. The content uses the space, up to 1200px wide:

| Page | Layout |
|---|---|
| Progress | Top three lifts side by side instead of swiping. Then your training next to other exercises. |
| Exercise | Chart on the left, bests and recent workouts on the right |
| History | Calendar on the left, workouts on the right |
| Plan | Week on the left, templates on the right |
| Me | Recovery on the left, body weight on the right |
| Home, settings, forms | One centred column, at most 640px |
| Workout, rating, summary, login, setup | One centred column, at most 480px, without the menu |

- Sheets open as centred dialogs, at most 480px wide.
- Everything works with mouse and keyboard: swiping has arrow buttons and arrow keys, charts show values on hover, and rows react to hover.

## Screens

### Home

Mockup: `home-and-picker.html`

- Week dots, the date, today's workout name very large, the first exercises, and "Start workout".
- "Do something else" opens a sheet with an empty workout and all templates, with when each was last done.
- Other states: workout in progress (only "Continue"), done today, rest day, nothing planned. Someone with no templates goes straight to the picker.

### Exercise picker

Mockup: `home-and-picker.html`

- Used for adding, swapping, pairing supersets and editing templates.
- Pick several at once: "Add 2 exercises". Your most-used come first. Search isn't focused automatically.
- No match offers to create the exercise with that name filled in.
- Swapping shows the same muscle first and takes one tap. Pairing only shows exercises in the current workout.

### Workout

Mockup: `workout.html`

- One exercise at a time: its name, "Set 3 of 4", and large weight and reps with − and +. Tapping a number lets you type it.
- The segment bar and name at the top open a list of all exercises. Swiping sideways also moves between them. There is no drag to reorder.
- "Set 3 of 4" opens the exercise sheet: edit, add or delete sets, warm-ups, rest length, how much weight goes up by, history, superset, swap, remove.
- **Supersets are one row in the same list as everything else**, with names joined by "&". There is no rest until the round is finished.
- Timed exercises have a stopwatch that saves the actual time. Cardio shows time large, with distance and incline smaller.
- After an exercise's last set: "What's free?", with a suggestion on the button.
- Ending shows time, sets and weight, with "Keep going" and "Discard". Discarding asks again.

**Rest**

- Rest fills the screen, with ±30 seconds, an optional "How many more reps could you do?" (0–5), and undo.
- **Rest belongs to the exercise that started it. Browsing other exercises never clears or pauses it.** Elsewhere, a small "Rest 1:24" takes you back, and the exercise list marks it.
- If it runs out while you're elsewhere, a message says "Rest over. Bench press is ready."
- Finishing a set in another exercise starts that exercise's rest instead. Starting a timed exercise ends the rest.
- Reopening the app mid-rest shows the right time and exercise.

### Rating and summary

Mockup: `rating-and-summary.html`

- Right after ending: "How did it feel?" with five rising bars, an optional note, and Skip. The bars never move when tapped.
- The summary's headline is the best thing that happened, such as "Heaviest bench press yet". Then time, weight lifted, sets, new bests and exercises.
- New bests are grey cards with the new number large. Only how much better it is, such as "+2.5 kg", is red. Right after the workout they pop in and count up from the old best.
- If the workout differs from its template, you can update it, save a new one, or ignore it. Ignoring changes nothing.
- A first workout says so and lists no records.
- If ending fails: "Couldn't end the workout", with "Try again" and "Back to workout". Nothing is lost.

### Progress and exercise pages

Mockup: `progress-and-exercise.html`

- One period control (4 weeks, 12 weeks, 6 months, all time) applies to the whole page.
- Your three most-trained lifts are large, swipeable and have a chart. Other exercises are a list.
- Below: your training per week (per month past 30 weeks), sets per muscle, and latest bests.
- "All exercises" replaces today's Exercises page, with search and filters.
- Every exercise opens the same page: headline, a chart you can drag along, bests, recent workouts, and about. Timed exercises get a chart too.

### History

Mockup: `history-plan-me-setup.html`, as for the rest of this section

- One page: your streak as a sentence, a month calendar, and that month's workouts. Tapping a day shows only that day.
- A workout uses the summary's layout, plus edit and delete. Editing covers sets, exercises, the date and the duration. The mockup doesn't show the last two.

### Plan

- Seven rows, one per weekday, each with a template or "Rest". Tapping one changes it.
- The day sheet says when a muscle may still be tired.
- Templates below, then "New template" and today's ready-made plans.
- The template editor has the name, exercises with sets, shuffle order, and delete.

### Me

- Recovery as a sentence, with a front and back body map. The stronger the red, the more tired.
- Body weight with a chart, "Log weight", and all entries to edit or remove.

### Settings

- **Training:** rest between sets, add weight after, and alert when rest is over. Rows are 62px high and each value sits in a raised control. One line below explains: "Reach 8 reps on your last set and the weight goes up next time."
- **App:** weight, distance and look (Dark, Light, Auto).
- **Data and account:** import from Fitbod, name, Google account, sign out.
- If alerts are blocked or not supported, the row says so and how to fix it instead of showing a switch.
- Import is three steps: choose the file, check what didn't match, done. It shows progress, and an error says what was and wasn't imported.

### Login, setup and errors

- **Login:** "Stark", one sentence, and "Continue with Google". An error appears above the button. A faint figure from the body map fills the space above, and the muscles of a push day slowly light up once. Added on 2026-12-23, chosen by Emil from 24 mockups.
- **Setup:** one question per screen: units, optional body weight, then Home Screen or alerts. The name comes from Google, and the app starts dark. Both can be changed in Settings.
- **Error page:** says you're still signed in and offers to try again.

**The Home Screen step depends on the browser:**

| Where | What it shows |
|---|---|
| iPhone or iPad: Safari, Chrome, Firefox, Edge | Steps for that browser. Safari has one version for iOS 26 and one for older. |
| Android, when the browser offers installing | An "Install" button |
| Android, otherwise | Steps for that browser's menu |
| Unknown browser on a phone | General steps |
| Computer, or already installed | Skipped. It goes straight to alerts. |

- iPads can identify as Macs, so the check must allow for that.
- The steps show Stark's real icon.
- Only the Safari and iPhone Chrome steps have been checked against sources. Check every version on a real device before release.

## Bugs to fix along the way

- Records are only saved if you open the summary. Save them when the workout ends.
- New records disappear when the summary is reloaded.
- Timed and cardio exercises show no best and have no chart.
- The summary and stats always say kg, even if you chose lbs.
- Choosing "System" as appearance always gives light mode.
- Changes to a finished set, such as reps left, aren't saved.
- Sets that were never finished can count as records.
- Undoing a set does nothing while it's still being saved.
- A workout that can't be loaded looks empty.
- "Today" follows the server's clock, so it's wrong just after midnight.
- Notifications point at an icon that doesn't exist.

## Removed

- **Stats:** radar chart, top-exercises chart, total reps, average exercises, average days between workouts, longest gap.
- **History:** favourite training day, muscle labels, endless scrolling.
- **Plan:** the Exercises tab, which moves to Progress.
- **Setup:** the name and theme questions.
- **Workout:** drag to reorder.
- **Home:** the greeting.

## Must not change

- All existing workouts, templates, schedules, records and settings keep working, with no data converted or lost.
- Sets are still saved as you go, and changing a set's weight or reps still carries over to later unfinished sets.
- The rule for when weight goes up.
- Rest alerts on a locked iPhone.
- An outage is never shown as being logged out.

## Decided when planning

- Order of work, and how to split it into reviewable pull requests. The app should work after each one.
- Component and file structure, and which shadcn/ui components to keep.
- How Home gets its extra data (week, last done) without opening slower than today.
- Whether anything needs a database change. None is expected.

## Logo

The flexed arm from today's icon, redrawn as a solid white shape on red: [icon.svg](2026-12-22-redesign-mockups/icon.svg). "Stark" means strong, so it fits the name. Stacked bars, plates, a kettlebell, a dumbbell and a plain S were considered and not chosen.

- A new icon in red replaces today's blue one everywhere: Home Screen, Android's cropped icon, browser tab, notifications, and the Home Screen guide. The theme colour changes with it.
- The mark must be recognisable at 16px and stay inside the area Android never crops.
- "Stark" on the login page stays plain text in Inter.
- People who already installed the app may keep the old icon until they add it again.

## How we'll know it works

- Existing tests, lint, type check and build pass. New tests cover rest across exercises, records saved at the end, browser detection, and units.
- Every screen is compared with its mockup in dark and light, at 320, 375 and 430px. The laptop layouts are checked at 1024, 1280 and 1440px.
- A full workout on a real iPhone: superset, timed exercise, browsing during rest, locked-screen alert, and ending offline.
