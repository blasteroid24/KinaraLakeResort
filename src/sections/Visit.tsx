import { site } from "@/data/site";
import { Eyebrow, Section } from "@/components/ui/Section";

export function Visit() {
  const s = site.sections.visit;
  const c = site.contact;
  return (
    <Section id="visit" className="min-h-[160svh] px-4 py-32 md:px-12">
      <div className="mx-auto max-w-6xl">
        <div className="scrim mb-10 inline-block rounded-sm px-6 py-5">
          <Eyebrow className="mb-3">{s.eyebrow}</Eyebrow>
          <h2 id="visit-title" className="text-display text-3xl md:text-5xl" data-reveal="lines">
            {s.title}
          </h2>
        </div>
        <ul className="grid gap-6 md:grid-cols-3">
          {site.reviews.map((r) => (
            <li key={r.name} className="scrim-strong rounded-sm p-6 md:p-8">
              <figure>
                <blockquote className="text-display text-xl leading-snug">“{r.quote}”</blockquote>
                <figcaption className="label-caps text-muted mt-6">
                  {r.name} · {r.from}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
        <div className="scrim-strong mt-10 grid gap-8 rounded-sm p-6 md:grid-cols-4 md:p-10">
          <h3 className="text-display text-3xl">{s.visitTitle}</h3>
          <address className="not-italic">
            <p className="label-caps text-muted mb-2">Address</p>
            <p>{c.address}</p>
          </address>
          <div>
            <p className="label-caps text-muted mb-2">Check-in / out</p>
            <p>
              In from {c.checkIn}
              <br />
              Out by {c.checkOut}
            </p>
          </div>
          <div>
            <p className="label-caps text-muted mb-2">Reach us</p>
            <p>
              <a className="underline-offset-4 hover:underline" href={c.phoneHref}>
                {c.phone}
              </a>
              <br />
              <a className="underline-offset-4 hover:underline" href={`mailto:${c.email}`}>
                {c.email}
              </a>
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
}
