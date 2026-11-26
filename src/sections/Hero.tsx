import { site } from "@/data/site";
import { Section } from "@/components/ui/Section";
import { ScrollLink } from "@/components/ui/ScrollLink";

export function Hero() {
  const s = site.sections.hero;
  return (
    <Section id="hero" className="h-[210svh]">
      <div className="sticky top-0 flex h-svh flex-col justify-end px-6 pb-16 md:px-12 md:pb-20">
        {/* Soft dark wash behind the headline so white type holds contrast over bright cloud */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[75%] bg-gradient-to-t from-[rgb(8_30_32/0.62)] via-[rgb(8_30_32/0.28)] to-transparent"
        />
        <p className="label-caps relative mb-6 text-white/90" data-reveal="fade">
          {s.eyebrow}
        </p>
        <h1 id="hero-title" className="text-display relative max-w-[14ch] text-[13vw] text-white md:text-[7.5vw]" data-reveal="lines">
          <span className="sr-only">{site.fullName}. </span>
          {s.headline.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </h1>
        <div className="relative mt-10 flex items-center justify-between gap-6 text-white" data-reveal="fade">
          <ScrollLink to="planner" className="label-caps group inline-flex items-center gap-3">
            <span className="h-px w-10 bg-current transition-all duration-700 group-hover:w-16" />
            {s.cta}
          </ScrollLink>
          <p className="label-caps flex items-center gap-3 opacity-80">
            {s.scrollHint}
            <span aria-hidden className="relative block h-10 w-px overflow-hidden bg-white/30">
              <span className="absolute inset-x-0 top-0 h-1/2 animate-[scrollhint_2.4s_var(--ease-drift)_infinite] bg-white" />
            </span>
          </p>
        </div>
      </div>
    </Section>
  );
}
