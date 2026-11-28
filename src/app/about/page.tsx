import { Figure, type FigureName } from "@/components/world/piece";
import { Mascot } from "@/components/mascot";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/button";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getOptionalUser } from "@/lib/data";

const story: { figure: FigureName; title: string; body: string; alt: string }[] = [
  { figure: "story-dream", title: "It starts with an idea", body: "A picture of what could be built. On its own, an idea isn't a company yet.", alt: "The Damdle builder with a hand on their chin, thinking about what to build" },
  { figure: "story-gather", title: "Gather the pieces", body: "Different materials from different builders: skills, tools, knowledge and capital.", alt: "The builder pulling a log from a pile while a meerkat looks on" },
  { figure: "story-build", title: "Build together", body: "Pieces fit together and the structure takes shape, one log at a time.", alt: "The builder setting a log onto a wooden frame while a rhino looks on" },
  { figure: "story-thrive", title: "Something greater grows", body: "A dam that supports life around it: an environment where startups can grow.", alt: "The builder cheering with a hornbill and a tortoise" },
];

export const metadata: Metadata = {
  title: "About",
  description: "Why Damdle exists, the story behind the name, and what we believe about building together.",
};

// Content from master doc sections 2 (story), 3 (philosophy), 4 (vision), 9 (values) and Appendix A.
const beaver: [string, string][] = [
  ["Gathers wood and other materials", "Helps people discover useful startup resources"],
  ["Arranges materials into a structure", "Helps founders assemble teams and capabilities"],
  ["Builds with persistence", "Encourages execution and continuous improvement"],
  ["Works within an environment", "Connects people within a wider ecosystem"],
  ["Creates structures that support life", "Helps establish an environment where startups can grow"],
];

const values: [string, string][] = [
  ["Resourcefulness", "Limitations should encourage creativity rather than prevent progress. We celebrate people who find ways to make things work."],
  ["Collaboration", "Great companies are rarely built by isolated individuals. We encourage meaningful relationships, complementary capabilities and shared ambition."],
  ["Curiosity", "We believe in asking questions, exploring possibilities and experimenting with new approaches."],
  ["Practicality", "Ideas matter, but execution matters more. We prioritise actionable resources, useful connections and tangible progress."],
  ["Inclusivity", "Talent and ambition exist everywhere. Access to opportunity should not depend entirely on geography, background or existing networks."],
  ["Continuous building", "Building is an ongoing process. We value learning, iteration, experimentation and improvement."],
  ["Trust", "Useful ecosystems depend on reliable information and credible relationships. We aim to create an environment where people can connect with confidence."],
];

const manifesto = [
  "We believe every great idea deserves a chance to become something real.",
  "But ideas alone do not build companies.",
  "It takes people who believe in the vision. People who can design, develop, market, organise and execute.",
  "It takes tools that make the work easier. Knowledge that helps us make better decisions. Mentors who have walked the road before us. Opportunities that open new doors.",
  "And a community that reminds us we do not have to build alone.",
  "The problem is that these pieces are scattered. We believe they should be closer together.",
  "We believe talent exists everywhere. We believe resourcefulness can overcome limitations. We believe collaboration creates possibilities that individuals cannot achieve alone. We believe building should be more accessible.",
  "So we are bringing the pieces together.",
  "For the curious. For the ambitious. For the problem-solvers. For the first-time founders. For the people who are already building. For everyone who wants to turn an idea into something meaningful.",
];

export default async function AboutPage() {
  const user = await getOptionalUser();
  return (
    <>
      <div className="bg-forest text-white">
        <SiteHeader dark signedIn={Boolean(user)} />
        <section aria-labelledby="about-title" className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="text-sm font-boldst text-lime">About Damdle</p>
            <h1 id="about-title" className="mt-3 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">Building is better together.</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">
              Damdle is a connected startup ecosystem that helps founders and builders discover the people, tools,
              knowledge and opportunities they need to create and grow companies.
            </p>
          </div>
          <Mascot
            pose="helping"
            alt="The Damdle builder carrying a log and offering a hand"
            sizes="320px"
            className="mx-auto h-auto w-full max-w-xs"
          />
        </section>
      </div>

      <main>
        <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
          <h2 className="text-3xl font-extrabold tracking-tight text-ink">The story behind the name</h2>
          <div className="mt-4 space-y-4 text-lg leading-relaxed text-charcoal/80">
            <p>
              Damdle is an invented name inspired by the word &ldquo;dam&rdquo;. Its idea comes from the beaver, a
              builder known for gathering materials and arranging them into something useful.
            </p>
            <p>
              A dam is never made from a single piece of wood. It comes together through the collection, arrangement and
              connection of many different pieces. Startups are the same: an idea alone is not a company. It takes people,
              capabilities, resources and opportunities working together.
            </p>
          </div>
          <div className="mt-8 overflow-hidden rounded-[var(--radius-card)] border border-line/10 bg-surface">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">How the beaver&rsquo;s behaviour maps to Damdle</caption>
              <thead className="bg-sand/60 text-xs uppercase tracking-wide text-charcoal/70">
                <tr>
                  <th scope="col" className="px-5 py-3">The beaver</th>
                  <th scope="col" className="px-5 py-3">Damdle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/10">
                {beaver.map(([b, d]) => (
                  <tr key={b}>
                    <td className="px-5 py-3 text-charcoal/80">{b}</td>
                    <td className="px-5 py-3 font-semibold text-ink">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-8 text-lg leading-relaxed text-charcoal/80">
            A founder may have the idea but not the technical skills. A developer may have the skills but not a promising
            project. A mentor may have experience but no founders to guide. An investor may have capital but need better
            ways to discover ventures. Damdle is where these pieces find one another.
          </p>
        </section>

        {/* Section 2: the story in four scenes, from an idea to a river that thrives. */}
        <section aria-labelledby="story-title" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <h2 id="story-title" className="sr-only">How a build comes together</h2>
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {story.map(({ figure, title, body, alt }, i) => (
              <li key={figure} className="flex flex-col">
                <div className="flex h-44 items-end justify-center sm:h-48">
                  <Figure name={figure} alt={alt} sizes="200px" className="max-h-full w-auto" />
                </div>
                <p className="mt-3 text-sm font-boldst text-leaf">{i + 1} of 4</p>
                <h3 className="mt-1 text-lg font-bold text-ink">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-charcoal/75">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-sand/60">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 sm:py-16 md:grid-cols-3">
            {[
              ["Vision", "To become the world's most useful ecosystem for people building the next generation of companies."],
              ["Mission", "To connect founders with the people, tools, knowledge and opportunities they need to build and grow successful ventures."],
              ["Purpose", "To make building a company less lonely, less fragmented and more accessible."],
            ].map(([t, b]) => (
              <div key={t} className="rounded-[var(--radius-card)] bg-surface p-4 sm:p-6">
                <h2 className="text-sm font-boldst text-leaf">{t}</h2>
                <p className="mt-2 text-lg font-semibold leading-snug text-ink">{b}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
          <h2 className="text-3xl font-extrabold tracking-tight text-ink">What we value</h2>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {values.map(([t, b]) => (
              <li key={t} className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-6">
                <h3 className="text-lg font-bold text-ink">{t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-charcoal/75">{b}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="px-4 pb-20 sm:px-6">
          <div className="mx-auto max-w-3xl rounded-[2rem] bg-forest px-6 py-10 sm:py-14 text-white sm:px-12">
            <h2 className="text-sm font-boldst text-lime">Our manifesto</h2>
            <div className="mt-6 space-y-4 text-lg leading-relaxed text-white/90">
              {manifesto.map((line) => (
                <p key={line}>{line}</p>
              ))}
              <p className="pt-2 text-2xl font-extrabold text-white">We are Damdle.</p>
              <p className="text-xl font-bold text-lime">Find the pieces. Build the future.</p>
            </div>
            <div className="mt-8">
              <ButtonLink href="/signup">Start Building</ButtonLink>
            </div>
          </div>
          <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-charcoal/70">
            Built for builders everywhere.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
