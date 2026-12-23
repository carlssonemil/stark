import { PageTitle } from "@/components/stark/page-title";
import { Contact, List, Section, Text, TextLink } from "../text";

export const metadata = { title: "Terms | Stark" };

export default function TermsPage() {
  return (
    <>
      <PageTitle back={{ href: "/", label: "Stark" }} detail="Updated 23 December 2026">
        Terms
      </PageTitle>

      <Section title="What Stark is">
        <Text>
          Stark is a free app for logging workouts and following your progress. It&apos;s run by Emil Carlsson, a private person
          in Sweden. By using it, you agree to these terms.
        </Text>
      </Section>

      <Section title="Your account">
        <Text>
          You need a Google account to log in, and to be at least 16 years old. You can delete your Stark account in Settings
          whenever you like.
        </Text>
      </Section>

      <Section title="Train safely">
        <Text>
          The weights, reps and recovery times Stark shows are worked out from what you&apos;ve logged. They aren&apos;t medical
          or professional advice. You decide what&apos;s safe for you to lift. Talk to a doctor first if you&apos;re injured, ill
          or unsure.
        </Text>
      </Section>

      <Section title="Your data">
        <Text>
          What you log is yours. Stark only uses it to run the app for you. The{" "}
          <TextLink href="/privacy">privacy page</TextLink> says what is saved and who handles it.
        </Text>
      </Section>

      <Section title="What's not allowed">
        <List>
          <li>Trying to reach other people&apos;s data</li>
          <li>Disturbing or overloading the service</li>
          <li>Using Stark for anything illegal</li>
        </List>
        <Text>Accounts that do this can be closed.</Text>
      </Section>

      <Section title="No guarantees">
        <Text>
          Stark is offered as it is. It can have faults, be unavailable or lose data, so export a copy now and then if your
          history matters to you. As far as the law allows, Emil Carlsson isn&apos;t responsible for losses or injuries from
          using Stark. Nothing here limits the rights you have by law as a consumer.
        </Text>
      </Section>

      <Section title="Changes">
        <Text>
          Stark can change or close. If it closes, you&apos;ll be told in the app in good time, so you can export your data. If
          these terms change in a way that matters to you, you&apos;ll be told before it applies.
        </Text>
      </Section>

      <Section title="Law and contact">
        <Text>
          Swedish law applies. If you live in another country, you keep the protection its consumer laws give you. Questions? Write
          to <Contact />.
        </Text>
      </Section>
    </>
  );
}
