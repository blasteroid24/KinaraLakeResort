import { site } from "@/data/site";
import { Section } from "@/components/ui/Section";
import { MagneticButton } from "@/components/ui/MagneticButton";

export function Finale() {
  const s = site.sections.finale;
  return (
    <Section id="finale" className="h-[230svh]">
      <div className="sticky top-0 flex h-svh flex-col justify-between px-6 pt-28 pb-8 md:px-12">
        <div className="text-[var(--page-fg)]">
          <p className="label-caps mb-6 opacity-80">{s.eyebrow}</p>
          <h2 id="finale-title" className="text-display max-w-[12ch] text-[12vw] md:text-[6.5vw]" data-reveal="lines">
            {s.headline.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </h2>
          <MagneticButton to="planner" className="mt-10">
            {s.cta}
          </MagneticButton>
        </div>
        <footer className="hairline flex flex-col gap-4 border-t pt-6 text-sm md:flex-row md:items-center md:justify-between">
          <p className="text-display text-lg tracking-[0.3em]">{site.name}</p>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-6">
              {site.footer.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="label-caps text-muted hover:text-[var(--page-fg)]">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <p className="text-muted max-w-sm text-xs">{site.footer.note}</p>
        </footer>
      </div>
    </Section>
  );
}
