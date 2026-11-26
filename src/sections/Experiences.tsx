import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { ExperienceTrack } from "@/components/ui/ExperienceTrack";

export function Experiences() {
  const s = site.sections.experiences;
  return (
    <Section id="experiences" className="md:h-[420svh]">
      <div className="md:sticky md:top-0 md:flex md:h-svh md:flex-col md:justify-center md:overflow-hidden">
        <div className="px-6 pt-24 pb-10 md:px-12 md:pt-0">
          <Eyebrow className="mb-3">{s.eyebrow}</Eyebrow>
          <h2 id="experiences-title" className="text-display text-3xl md:text-5xl" data-reveal="lines">
            {s.title}
          </h2>
        </div>
        <ExperienceTrack />
      </div>
    </Section>
  );
}
