import Image, { type StaticImageData } from "next/image";

import { FooterLinks } from "@/components/footer-links";
import { MainLink } from "@/components/stark/main-button";
import progress from "./progress.webp";
import set from "./set.webp";
import today from "./today.webp";

export const metadata = {
  title: "About | Stark",
  description: "Stark is a free workout tracker. Plan your week, log your sets and see your lifts go up.",
};

type PartProps = { title: string; text: string; image: StaticImageData; alt: string };

const TITLE = "text-[26px] leading-[1.15] font-semibold tracking-[-0.045em]";
const TEXT = "mt-2 text-[17px] leading-[1.5] text-pretty";

const Part = ({ title, text, image, alt }: PartProps) => (
  <section className="mt-14 lg:grid lg:grid-cols-[1fr_260px] lg:items-center lg:gap-12">
    <div>
      <h2 className={TITLE}>{title}</h2>
      <p className={TEXT}>{text}</p>
    </div>
    <Image
      src={image}
      alt={alt}
      sizes="260px"
      className="mx-auto mt-6 w-[260px] rounded-[32px] border-4 border-raised lg:mt-0"
    />
  </section>
);

// The homepage in Google's branding check. It has to say what Stark does and
// link to the privacy policy, and it can't redirect or need a login.
export default function AboutPage() {
  return (
    <div className="px-1">
      <h1 className="-ml-1 text-[min(96px,25vw)] leading-none font-semibold tracking-[-0.065em]">Stark</h1>
      <p className="mt-3 text-[19px] leading-[1.4] text-pretty">
        A free workout tracker for the gym. Plan your week, log your sets and see your lifts go up.
      </p>

      <Part
        title="Know what to do today"
        text="Make your own templates or start from a ready-made one, and give each day of the week a workout. Open Stark and today's is waiting."
        image={today}
        alt="Stark's home screen with today's workout, Push, and a button to start it"
      />
      <Part
        title="Log a set in one tap"
        text="Stark fills in your weight and reps from last time, and adds weight when you're ready for it. Then it times your rest and tells you when it's over."
        image={set}
        alt="A set of barbell bench press in Stark, with the weight and reps filled in"
      />
      <Part
        title="See it add up"
        text="Follow every lift over time, see your bests, and keep track of your body weight if you like."
        image={progress}
        alt="Stark's progress screen, with a chart of how much the barbell squat has gone up"
      />

      <section className="mt-14">
        <h2 className={TITLE}>Why it asks for Google</h2>
        <p className={TEXT}>
          You log in with your Google account, so there&apos;s no new password to remember. Stark gets your name, email address
          and profile picture, and uses them only for your account. It can&apos;t see anything else in Google, and has no ads
          or tracking.
        </p>
      </section>

      <div className="mt-12">
        {/* Goes to login for those who aren't logged in */}
        <MainLink href="/">Open Stark</MainLink>
        <FooterLinks pages={["/privacy", "/terms"]} />
      </div>
    </div>
  );
}
