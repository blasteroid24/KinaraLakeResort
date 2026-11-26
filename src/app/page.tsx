import { SceneRoot } from "@/components/three/SceneRoot";
import { Cursor } from "@/components/ui/Cursor";
import { Loader } from "@/components/ui/Loader";
import { Nav } from "@/components/ui/Nav";
import { Reveals } from "@/components/ui/Reveals";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { resortJsonLd } from "@/lib/jsonld";
import { Calm } from "@/sections/Calm";
import { Dining } from "@/sections/Dining";
import { Estate } from "@/sections/Estate";
import { Experiences } from "@/sections/Experiences";
import { Finale } from "@/sections/Finale";
import { GettingHere } from "@/sections/GettingHere";
import { Hero } from "@/sections/Hero";
import { Planner } from "@/sections/Planner";
import { Rooms } from "@/sections/Rooms";
import { Seasons } from "@/sections/Seasons";
import { Visit } from "@/sections/Visit";

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(resortJsonLd()) }}
      />
      <SceneRoot />
      <SmoothScroll />
      <Nav />
      <main id="main" className="relative z-10">
        <Hero />
        <Calm />
        <Estate />
        <Seasons />
        <Rooms />
        <Planner />
        <Experiences />
        <Dining />
        <GettingHere />
        <Visit />
        <Finale />
      </main>
      <div className="grain" aria-hidden />
      <Reveals />
      <Loader />
      <Cursor />
    </>
  );
}
