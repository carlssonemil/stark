# Streak, beat last time and lifetime total

The first round of making training more motivating. Milestones and achievements come next, each with its own design.

## Goal

Give a little more reason to train, without making the app busier. Nothing here adds a screen, a card, a colour, an icon, a notification or a setting. A line only shows when it has something good to say, and never says that you did less or lost something.

## What changes

**Streak, on Home.** After the first workout of the week, for the rest of that day, the sentence under "Done" ends with the streak:

> You lifted 6,240 kg and kept your streak going. 8 weeks with a workout.

> You lifted 6,240 kg, set a new best on bench press and kept your streak going. 8 weeks with a workout.

- One workout a week keeps it going. It shows from 2 weeks.
- Home before training stays as it is. So does the streak in History.

**Beat last time, on the set screen.** When the set would be a new best, or is one or two reps from it, the note's second line says so instead of "Up 2.5 kg today":

> Last time 80 kg for 8
> **One more rep for a new best**

- It changes with the numbers. Once they're enough, it says "This would be a new best".
- A best means the same as in the summary (`findBests`): heaviest, most reps, strongest or biggest set. Sets finished earlier in the workout count too.
- In a superset it replaces "Last time", so the note is never more than two lines.
- Not for warm-ups, timed exercises, cardio or exercises you've never done before.
- Earlier sets load in the background. Without them, the note looks as it did before.

**Lifetime total, in Progress.** With "Lifted" and "All" selected, a line under the total compares it with something heavy, from 10 tonnes:

> More than a blue whale weighs

It's hidden while a single week or month is selected.

## Approaches considered

- **Streak:** under the week's dots, in the sentence before training, or as a big number. All three add noise before you train. After the workout it's a reward instead.
- **Beat last time:** next to the reps, or a line that always shows your best. Both are there even when a best is far off.
- **Lifetime total:** as the summary's headline on the day you pass a big number. Saved for achievements.

## Left for later

- A weekly goal and weeks off for the streak. The app only keeps your current plan, so past weeks can't be judged by it.
