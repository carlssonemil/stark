import { PageTitle } from "@/components/stark/page-title";
import { Contact, List, Section, Text, TextLink } from "../text";

export const metadata = { title: "Privacy | Stark" };

export default function PrivacyPage() {
  return (
    <>
      <PageTitle back={{ href: "/", label: "Stark" }} detail="Updated 26 December 2026">
        Privacy
      </PageTitle>

      <Section title="The short version">
        <Text>
          Stark saves what you log so it can show it back to you. It has no ads and no tracking, and your data is never sold.
          You can export it or delete it in Settings at any time.
        </Text>
      </Section>

      <Section title="Who is responsible">
        <Text>
          Stark is run by Emil Carlsson, a private person in Sweden. Write to <Contact /> about anything on this page.
        </Text>
      </Section>

      <Section title="What Stark saves">
        <List>
          <li>
            <b>From Google, when you log in:</b> your name, your email address, the address of your profile picture, and the
            keys Google gives Stark for the login. Stark can&apos;t see your password or anything else in your Google account.
          </li>
          <li>
            <b>What you log:</b> workouts, sets, ratings, notes, templates, your week, your own exercises, bests and, if you add
            it, your body weight.
          </li>
          <li>
            <b>Your settings:</b> such as units and rest times.
          </li>
          <li>
            <b>For each login:</b> when it was made, your IP address, and which browser you use. IP addresses are also used to
            stop too many login attempts.
          </li>
          <li>
            <b>If you turn on alerts:</b> the address your browser gives Stark for sending them, and when your rest is over.
          </li>
        </List>
      </Section>

      <Section title="Why">
        <Text>
          Your Google details are used to log you in and to show your name, and for nothing else. What you log is used to show
          your training, work out your bests and suggest weights. Stark needs both to give you the service you asked for.
        </Text>
        <Text>
          Your training and body weight can say something about your health. Stark saves them because you agree to it when you
          set up your account and choose to enter them. You can change your mind at any time by deleting them or your account.
        </Text>
        <Text>
          IP addresses, browser details and reports of what broke are kept to protect accounts and keep Stark working, which is a legitimate interest under EU
          rules.
        </Text>
      </Section>

      <Section title="Who handles it">
        <Text>Stark uses these companies to run:</Text>
        <List>
          <li>
            <b>Neon</b> stores the database, in Germany.
          </li>
          <li>
            <b>Vercel</b> runs the app, in Germany. It keeps short technical logs, which can include IP addresses.
          </li>
          <li>
            <b>Upstash</b> times the alerts, in Germany. It gets your user number and the alert&apos;s text, such as your next
            exercise.
          </li>
          <li>
            <b>Sentry</b> gets a report when something breaks, in Germany. It holds what went wrong, on which page, your
            browser, country and user number, but not your name, your email address, your IP address or what you&apos;ve logged.
          </li>
          <li>
            <b>GitHub</b> keeps the nightly backups. They are encrypted before they get there, and GitHub doesn&apos;t have the
            key. It also gets what you write under &ldquo;Report a problem&rdquo;, which is public.
          </li>
        </List>
        <Text>
          <b>Google</b> handles the login. Alerts are delivered by the company behind your browser or phone, such as Apple or
          Google, and are encrypted on the way. These companies follow their own privacy policies.
        </Text>
        <Text>
          Most of these companies are American, so some data may be handled outside the EU. They then rely on the EU&apos;s
          standard contract terms or its data privacy agreement with the US.
        </Text>
      </Section>

      <Section title="Problems you report">
        <Text>
          What you write under &ldquo;Report a problem&rdquo; is published on GitHub, where anyone can read it, so leave out
          personal details. Your browser and user number are published with it, but not your name or email address. The number
          is random and doesn&apos;t say who you are, but it&apos;s the same in all your reports, so others can see that they
          come from the same person.
        </Text>
        <Text>
          You won&apos;t get an answer in the app. If you want one, or would rather not write in public, write
          to <Contact /> instead.
        </Text>
      </Section>

      <Section title="How long it's kept">
        <Text>
          Your data is kept until you delete it. When you delete your account, everything in it is removed from
          the app right away. The database&apos;s restore history can hold it for up to 6 more hours, and encrypted backups for
          up to 30 days. They are only used to get data back after something goes wrong.
        </Text>
        <Text>
          Problems you report are kept even if you delete your account, so they can be fixed. Write to <Contact /> to have yours
          deleted. Others may have copied them while they were public.
        </Text>
        <Text>
          Details of a login are removed when you sign out, and are never part of a backup. Reports of what broke are kept for
          30 days. The companies above may keep technical logs for a few days.
        </Text>
      </Section>

      <Section title="Cookies">
        <Text>
          Stark only uses cookies it needs: one set to keep you logged in, and one that remembers your time zone. Your browser
          also stores a running rest timer and whether you use dark or light mode. None of it follows you to other websites.
        </Text>
      </Section>

      <Section title="Your rights">
        <Text>
          You can see, correct, export and delete your data in the app. You can also write to <Contact /> to ask for any of
          that, or to object to how your data is used or have it limited.
        </Text>
        <Text>
          If you think Stark handles your data wrongly, you can complain to the Swedish privacy authority,{" "}
          <TextLink href="https://www.imy.se/en/">IMY</TextLink>, or the one in your own country.
        </Text>
      </Section>

      <Section title="Changes">
        <Text>
          When this page changes, so does the date at the top. If a change matters to you, Stark will tell you before it
          applies. See also the <TextLink href="/terms">terms</TextLink>.
        </Text>
      </Section>
    </>
  );
}
