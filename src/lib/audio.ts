import { atmo } from "@/lib/atmosphere";
import { experienceStore, frame } from "@/store/experience";

/**
 * Procedural Web Audio spatial soundscape for Kinara Lake Resort.
 * Zero downloaded audio assets: synthesizes stereo alpine wind, shoreline lapping water,
 * monsoon rain on water/cedar, dusk crickets, distant lakeside birdsong, and a faint warm
 * stillness drone — all smoothly cross-fading by altitude, season, and time of day.
 */
class KinaraAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private waterFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainRoofGain: GainNode | null = null;
  private cricketGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private birdSend: GainNode | null = null;
  private raf = 0;
  private birdTimer = 0;
  private running = false;
  private enabled = false;
  private hidden = false;
  private disposed = false;

  private buildNoiseBuffer(ctx: AudioContext, seconds: number, kind: "pink" | "brown"): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === "pink") {
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
          b6 = w * 0.115926;
        } else {
          last = (last + 0.02 * w) / 1.02;
          out[i] = last * 1.9;
        }
      }
      // Seamless 0.25s cosine crossfade across the loop seam so zero click occurs
      const fade = Math.min(Math.floor(ctx.sampleRate * 0.25), Math.floor(len * 0.1));
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const a = Math.cos(t * Math.PI * 0.5);
        const b = Math.sin(t * Math.PI * 0.5);
        out[i] = out[i] * b + out[len - fade + i] * a;
      }
    }
    return buf;
  }

  private loopNoise(ctx: AudioContext, buf: AudioBuffer, offset = 0): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.start(0, offset);
    return src;
  }

  private init(): boolean {
    if (this.ctx) return true;
    if (typeof window === "undefined") return false;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Gentle master bus: soft lowpass warmth + safety dynamics compressor
    const master = ctx.createGain();
    master.gain.value = 0;
    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.value = 6800;
    warmth.Q.value = 0.4;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    master.connect(warmth);
    warmth.connect(comp);
    comp.connect(ctx.destination);
    this.master = master;

    const pink = this.buildNoiseBuffer(ctx, 8, "pink");
    const brown = this.buildNoiseBuffer(ctx, 8, "brown");

    // 1. High-altitude alpine wind (sweeps faster & brighter above the cloud deck)
    const windSrc = this.loopNoise(ctx, pink, 0.2);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 320;
    windFilter.Q.value = 0.85;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.09;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 130;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();
    const windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    this.windFilter = windFilter;
    this.windGain = windGain;

    // 2. Lake shoreline lapping water (organic wave swell LFO)
    const waterSrc = this.loopNoise(ctx, brown, 1.4);
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = "bandpass";
    waterFilter.frequency.value = 390;
    waterFilter.Q.value = 0.55;
    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.0;
    const swellGain = ctx.createGain();
    swellGain.gain.value = 0.68;
    const swellLfo = ctx.createOscillator();
    swellLfo.frequency.value = 0.145; // ~6.9s calm shoreline lap
    const swellAmt = ctx.createGain();
    swellAmt.gain.value = 0.3;
    swellLfo.connect(swellAmt);
    swellAmt.connect(swellGain.gain);
    swellLfo.start();
    waterSrc.connect(waterFilter);
    waterFilter.connect(swellGain);
    swellGain.connect(waterGain);
    waterGain.connect(master);
    this.waterFilter = waterFilter;
    this.waterGain = waterGain;

    // 3. Monsoon rain (crisp curtain + warm cedar-roof resonance)
    const rainSrc = this.loopNoise(ctx, pink, 3.1);
    const rainHigh = ctx.createBiquadFilter();
    rainHigh.type = "bandpass";
    rainHigh.frequency.value = 2200;
    rainHigh.Q.value = 0.45;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainHigh);
    rainHigh.connect(rainGain);
    rainGain.connect(master);
    this.rainGain = rainGain;

    const roofSrc = this.loopNoise(ctx, brown, 4.7);
    const roofLow = ctx.createBiquadFilter();
    roofLow.type = "lowpass";
    roofLow.frequency.value = 480;
    const rainRoofGain = ctx.createGain();
    rainRoofGain.gain.value = 0;
    roofSrc.connect(roofLow);
    roofLow.connect(rainRoofGain);
    rainRoofGain.connect(master);
    this.rainRoofGain = rainRoofGain;

    // 4. Dusk / night Himalayan crickets (two softly panned pulsing voices)
    const cricketGain = ctx.createGain();
    cricketGain.gain.value = 0;
    [
      { freq: 3920, pulse: 4.1, pan: -0.45, amp: 0.011 },
      { freq: 4460, pulse: 3.3, pan: 0.45, amp: 0.008 },
    ].forEach(({ freq, pulse, pan, amp }) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const am = ctx.createGain();
      am.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = pulse;
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.value = 0.5;
      lfo.connect(lfoAmt);
      lfoAmt.connect(am.gain);
      const slow = ctx.createGain();
      slow.gain.value = amp;
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      osc.connect(am);
      am.connect(slow);
      slow.connect(panner);
      panner.connect(cricketGain);
      osc.start();
      lfo.start();
    });
    cricketGain.connect(master);
    this.cricketGain = cricketGain;

    // 5. Barely-there warm stillness drone (peaceful Dmaj9 harmonic undertone)
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 420;
    [
      { f: 146.83, g: 0.032 }, // D3
      { f: 220.0, g: 0.018 },  // A3
      { f: 293.66, g: 0.011 }, // D4
    ].forEach(({ f, g }, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f + (i === 1 ? 0.18 : i === 2 ? -0.12 : 0);
      const gn = ctx.createGain();
      gn.gain.value = g;
      osc.connect(gn);
      gn.connect(droneFilter);
      osc.start();
    });
    droneFilter.connect(droneGain);
    droneGain.connect(master);
    this.droneGain = droneGain;

    // 6. Distant lakeside birdsong bus with soft valley slapback echo
    const birdSend = ctx.createGain();
    birdSend.gain.value = 0;
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.34;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = "lowpass";
    echoLp.frequency.value = 2100;
    birdSend.connect(master);
    birdSend.connect(delay);
    delay.connect(echoLp);
    echoLp.connect(fb);
    fb.connect(delay);
    echoLp.connect(master);
    this.birdSend = birdSend;

    this.onVisibility = this.onVisibility.bind(this);
    document.addEventListener("visibilitychange", this.onVisibility);
    return true;
  }

  private onVisibility() {
    this.hidden = document.hidden;
    if (!this.ctx || !this.master) return;
    if (this.hidden) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    } else if (this.enabled) {
      this.ctx.resume().catch(() => undefined);
      this.master.gain.setTargetAtTime(0.65, this.ctx.currentTime, 0.45);
    }
  }

  private chirp() {
    const ctx = this.ctx;
    const bus = this.birdSend;
    if (!ctx || !bus || !this.enabled || this.hidden) return;
    const now = ctx.currentTime;
    const notes = Math.random() > 0.4 ? 2 : 3;
    const base = 1750 + Math.random() * 900;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 1.4;
    pan.connect(bus);

    let t = now;
    for (let i = 0; i < notes; i++) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const dur = 0.14 + Math.random() * 0.14;
      const startF = base * (1 + (Math.random() - 0.35) * 0.18);
      const endF = startF * (Math.random() > 0.5 ? 1.24 : 0.84);
      osc.frequency.setValueAtTime(startF, t);
      osc.frequency.exponentialRampToValueAtTime(endF, t + dur);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.022 + Math.random() * 0.014, t + dur * 0.28);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(env);
      env.connect(pan);
      osc.start(t);
      osc.stop(t + dur + 0.04);
      t += dur + 0.08 + Math.random() * 0.12;
    }
  }

  private tick = () => {
    if (!this.running || !this.ctx || this.disposed) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const alt = Math.min(1, Math.max(0, (frame.camY - 12) / 210)); // 0 near lake · 1 above clouds
    const valley = 1 - alt;
    const rain = atmo.rain;
    const night = Math.min(1, Math.max(0, Math.max(frame.night, atmo.glow * 0.85)));
    const dayClear = (1 - rain) * (1 - night) * valley;

    // Cross-fade every layer organically
    this.windGain?.gain.setTargetAtTime(0.14 + alt * 0.44 + rain * 0.14, now, 0.25);
    this.windFilter?.frequency.setTargetAtTime(260 + alt * 340 + rain * 160, now, 0.35);

    this.waterGain?.gain.setTargetAtTime(valley * (0.34 - rain * 0.1), now, 0.3);
    this.waterFilter?.frequency.setTargetAtTime(340 + valley * 180, now, 0.35);

    this.rainGain?.gain.setTargetAtTime(rain * 0.32 * (0.65 + valley * 0.35), now, 0.25);
    this.rainRoofGain?.gain.setTargetAtTime(rain * 0.22 * valley, now, 0.25);

    const cricketLevel = night * (1 - rain * 0.8) * (0.35 + valley * 0.65) * atmo.fireflies;
    this.cricketGain?.gain.setTargetAtTime(cricketLevel, now, 0.4);

    // Warm undertone subtly deepens during stillness / dusk
    this.droneGain?.gain.setTargetAtTime(0.18 + night * 0.16 + alt * 0.08, now, 0.6);

    // Clear-day birdsong near the valley
    this.birdSend?.gain.setTargetAtTime(dayClear * 0.9, now, 0.4);
    if (this.enabled && !this.hidden && dayClear > 0.35 && now > this.birdTimer) {
      this.chirp();
      this.birdTimer = now + 5.5 + Math.random() * 6.5;
    }

    this.raf = window.requestAnimationFrame(this.tick);
  };

  setEnabled(on: boolean) {
    this.enabled = on;
    if (on) {
      this.disposed = false;
      if (!this.init() || !this.ctx || !this.master) {
        experienceStore.getState().setSound(false);
        return;
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => undefined);
      this.birdTimer = this.ctx.currentTime + 1.8;
      this.master.gain.setTargetAtTime(this.hidden ? 0 : 0.65, this.ctx.currentTime, 0.55);
      if (!this.running) {
        this.running = true;
        this.tick();
      }
    } else if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.32);
    }
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    window.cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.windGain = this.waterGain = this.rainGain = this.rainRoofGain = this.cricketGain = this.droneGain = this.birdSend = null;
    this.windFilter = this.waterFilter = null;
    this.master = null;
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}

export const kinaraAudio = new KinaraAudio();
