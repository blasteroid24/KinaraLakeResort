import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";

export function Calm() {
  const s = site.sections.calm;
  return (
    <Section id="calm" className="h-[190svh]">
      <div className="sticky top-0 flex h-svh items-end justify-end px-4 pb-8 md:items-center md:px-12 md:pb-0">
        <div className="scrim max-w-xl rounded-sm p-6 md:p-10">
          <Eyebrow className="mb-4 md:mb-6">{s.eyebrow}</Eyebrow>
          <h2 id="calm-title" className="sr-only">
            {s.eyebrow}
          </h2>
          <p className="text-display text-[1.6rem] leading-[1.22] md:text-[2.6rem] md:leading-[1.2]" data-reveal="words">
            {s.statement}
          </p>
          <p className="label-caps text-muted mt-6 md:mt-8" data-reveal="fade">
            {site.meaning}
          </p>
        </div>
      </div>
    </Section>
  );
}
