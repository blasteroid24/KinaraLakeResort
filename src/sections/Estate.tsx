import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { ScrollLink } from "@/components/ui/ScrollLink";
import { Hotspots } from "@/components/ui/Hotspots";

export function Estate() {
  const s = site.sections.estate;
  return (
    <Section id="estate" className="h-[340svh]">
      <div className="sticky top-0 h-svh">
        <div className="absolute top-24 left-6 z-10 max-w-md md:left-12">
          <div className="scrim rounded-sm p-6">
            <Eyebrow className="mb-4">{s.eyebrow}</Eyebrow>
            <h2 id="estate-title" className="text-display text-3xl md:text-4xl" data-reveal="lines">
              {s.title}
            </h2>
          </div>
        </div>
        <Hotspots />
        <ScrollLink
          to="rooms"
          className="label-caps scrim absolute right-6 bottom-8 z-10 rounded-full px-5 py-3 md:right-12"
        >
          {s.skip} →
        </ScrollLink>
      </div>
    </Section>
  );
}
