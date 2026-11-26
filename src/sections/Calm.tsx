import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";

export function Calm() {
  const s = site.sections.calm;
  return (
    <Section id="calm" className="h-[170svh]">
      <div className="sticky top-0 flex h-svh items-center justify-end px-6 md:px-12">
        <div className="scrim max-w-xl rounded-sm p-8 md:p-10">
          <Eyebrow className="mb-6">{s.eyebrow}</Eyebrow>
          <h2 id="calm-title" className="sr-only">
            {s.eyebrow}
          </h2>
          <p className="text-display text-3xl leading-[1.2] md:text-[2.6rem]" data-reveal="words">
            {s.statement}
          </p>
          <p className="label-caps text-muted mt-8">{site.meaning}</p>
        </div>
      </div>
    </Section>
  );
}
