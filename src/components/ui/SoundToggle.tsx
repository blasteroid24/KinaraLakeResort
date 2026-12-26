"use client";

import { useEffect } from "react";
import { kinaraAudio } from "@/lib/audio";
import { useExperience } from "@/store/experience";

/**
 * Minimal ambient soundscape toggle tucked cleanly inside the top navigation bar.
 * Off by default (browser autoplay friendly); clicking starts the procedural Web Audio
 * engine reactive to altitude, season, and time of day.
 */
export function SoundToggle() {
  const sound = useExperience((s) => s.sound);
  const toggleSound = useExperience((s) => s.toggleSound);

  useEffect(() => {
    kinaraAudio.setEnabled(sound);
  }, [sound]);

  useEffect(() => () => kinaraAudio.dispose(), []);

  return (
    <button
      type="button"
      onClick={toggleSound}
      aria-pressed={sound}
      aria-label={sound ? "Mute ambient sound" : "Enable ambient sound"}
      title={sound ? "Mute ambient sound" : "Enable ambient sound"}
      className="label-caps group flex cursor-pointer items-center gap-2 rounded-full border border-[var(--page-line)] px-3 py-2 whitespace-nowrap transition-colors hover:border-current"
    >
      <span className="sound-bars" data-active={sound} aria-hidden>
        <span />
        <span />
        <span />
      </span>
      <span className="hidden sm:inline">{sound ? "Sound" : "Sound off"}</span>
    </button>
  );
}
