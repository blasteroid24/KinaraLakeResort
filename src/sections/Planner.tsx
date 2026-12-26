import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";
import { LazyStayPlanner } from "@/components/ui/LazyStayPlanner";

export function Planner() {
  const s = site.sections.planner;
  return (
    <Section id="planner" className="flex min-h-[150svh] items-center px-4 py-32 md:px-12">
      <div className="scrim-strong mx-auto w-full max-w-6xl rounded-sm p-5 md:p-12">
        <Eyebrow className="mb-3">{s.eyebrow}</Eyebrow>
        <h2 id="planner-title" className="text-display mb-10 text-3xl md:text-5xl" data-reveal="lines">
          {s.title}
        </h2>
        <LazyStayPlanner />
      </div>
    </Section>
  );
}
