// Synthesised effects for the Strength Test. Low and woody rather than bleepy:
// everything sits on sine/triangle bodies with filtered noise for the knock.
import vAttract from "@/assets/striker/voice-attract.asset.json";
import vSendup from "@/assets/striker/voice-sendup.asset.json";
import vOoh from "@/assets/striker/voice-ooh.asset.json";
import vLow from "@/assets/striker/voice-low.asset.json";
import vMid from "@/assets/striker/voice-mid.asset.json";
import vClose from "@/assets/striker/voice-close.asset.json";
import vLeader from "@/assets/striker/voice-leader.asset.json";
import vFastest from "@/assets/striker/voice-fastest.asset.json";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let noiseBuf: AudioBuffer | null = null;

const ensure = (): AudioContext | null => {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.95;
  master.connect(comp);
  comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
};

/** Browsers only allow sound after a click or key press. */
export const unlock = () => {
  const c = ensure();
  if (c && c.state === "suspended") void c.resume();
  loadVoices();
};

export const setMuted = (m: boolean) => {
  muted = m;
  if (ctx && master) master.gain.setTargetAtTime(m ? 0 : 0.95, ctx.currentTime, 0.02);
  if (m) {
    stopDrumroll();
    try { voiceSrc?.stop(); } catch { /* already ended */ }
  }
};

interface ToneOpts { type?: OscillatorType; f0: number; f1?: number; at?: number; dur: number; gain: number; attack?: number }
const tone = ({ type = "sine", f0, f1, at = 0, dur, gain, attack = 0.004 }: ToneOpts, dest?: AudioNode) => {
  const c = ensure();
  if (!c || !master) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(dest ?? master);
  o.start(t);
  o.stop(t + dur + 0.05);
};

interface NoiseOpts { at?: number; dur: number; gain: number; type?: BiquadFilterType; f0: number; f1?: number; q?: number; attack?: number }
const noise = ({ at = 0, dur, gain, type = "lowpass", f0, f1, q = 0.8, attack = 0.003 }: NoiseOpts) => {
  const c = ensure();
  if (!c || !master || !noiseBuf) return;
  const t = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
};

/** Mallet on the pad: a deep body, a wooden knock and a slap of air. */
export const thwack = () => {
  tone({ f0: 150, f1: 38, dur: 0.34, gain: 1 });
  tone({ type: "triangle", f0: 260, f1: 80, dur: 0.12, gain: 0.5 });
  noise({ dur: 0.07, gain: 0.7, type: "bandpass", f0: 1100, q: 1.2 });
  noise({ dur: 0.22, gain: 0.35, f0: 420 });
};

/** The puck going up: air rising in pitch over a low climbing hum. */
export const whoosh = () => {
  noise({ dur: 1.0, gain: 0.34, type: "bandpass", f0: 260, f1: 2600, q: 1.6, attack: 0.25 });
  tone({ f0: 70, f1: 300, dur: 0.95, gain: 0.22, attack: 0.3 });
};

/** The puck landing: a dull wooden clunk. Later bounces are quieter. */
export const clunk = (level = 1) => {
  tone({ f0: 105, f1: 48, dur: 0.2, gain: 0.9 * level });
  tone({ type: "triangle", f0: 330, f1: 250, dur: 0.07, gain: 0.3 * level });
  tone({ type: "triangle", f0: 540, f1: 430, dur: 0.05, gain: 0.16 * level });
  noise({ dur: 0.05, gain: 0.45 * level, f0: 700 });
};

/** A struck brass bell: inharmonic partials with a long tail and a hard strike. */
export const bell = () => {
  const strike = (at: number, vol: number) => {
    const f = 587;
    const partials: [number, number, number][] = [
      [0.5, 0.5, 3.6], [1, 1, 3.0], [1.19, 0.6, 2.4], [1.5, 0.45, 2.0],
      [2, 0.7, 1.6], [2.51, 0.4, 1.2], [3.01, 0.3, 0.9], [4.1, 0.2, 0.5],
    ];
    for (const [ratio, g, dur] of partials) tone({ f0: f * ratio, at, dur, gain: 0.26 * g * vol, attack: 0.002 });
    noise({ at, dur: 0.03, gain: 0.5 * vol, type: "highpass", f0: 2500 });
    tone({ f0: 180, f1: 90, at, dur: 0.1, gain: 0.5 * vol });
  };
  strike(0, 1);
  strike(0.24, 0.7);
};

/** A short brass-like stab: three rising notes into a held chord. */
export const stab = () => {
  const c = ensure();
  if (!c || !master) return;
  const note = (freq: number, at: number, dur: number, vol: number) => {
    const t = c.currentTime + at;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.06);
    f.frequency.exponentialRampToValueAtTime(900, t + dur);
    f.connect(master!);
    for (const detune of [-7, 0, 7]) {
      tone({ type: "sawtooth", f0: freq * Math.pow(2, detune / 1200), at, dur, gain: 0.11 * vol, attack: 0.03 }, f);
    }
    tone({ f0: freq / 2, at, dur, gain: 0.16 * vol, attack: 0.03 }, f);
  };
  note(196, 0, 0.16, 1);
  note(261.6, 0.15, 0.16, 1);
  note(329.6, 0.3, 0.16, 1);
  for (const f of [261.6, 329.6, 392, 523.3]) note(f, 0.46, 0.95, 0.75);
};

/** Countdown: a low drum hit, pitched up slightly on each number. */
export const count = (n: number) => {
  const f = n === 3 ? 150 : n === 2 ? 170 : 195;
  tone({ f0: f, f1: f * 0.55, dur: 0.26, gain: 0.85 });
  noise({ dur: 0.04, gain: 0.3, type: "bandpass", f0: 1800, q: 1 });
};

/** "Hit it!": two quick drum hits. */
export const go = () => {
  for (const at of [0, 0.11]) {
    tone({ f0: 240, f1: 120, at, dur: 0.2, gain: 0.8 });
    noise({ at, dur: 0.04, gain: 0.35, type: "bandpass", f0: 2200, q: 1 });
  }
};

/** False start: a short, low buzz. */
export const buzz = () => {
  tone({ type: "sawtooth", f0: 118, f1: 92, dur: 0.28, gain: 0.26, attack: 0.01 });
  tone({ f0: 59, dur: 0.28, gain: 0.4, attack: 0.01 });
};

/** New fastest hand: two bright, quick notes. */
export const ping = () => {
  tone({ f0: 1175, dur: 0.5, gain: 0.3, attack: 0.002 });
  tone({ f0: 1568, at: 0.11, dur: 0.8, gain: 0.3, attack: 0.002 });
  tone({ type: "triangle", f0: 2350, at: 0.11, dur: 0.3, gain: 0.08, attack: 0.002 });
};

let rollStop: ((hit: boolean) => void) | null = null;

/** A snare roll that tightens and swells until it is stopped. */
export const drumroll = () => {
  stopDrumroll();
  const c = ensure();
  if (!c || !master || !noiseBuf) return;
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1500;
  bp.Q.value = 0.6;
  const body = c.createOscillator();
  body.type = "triangle";
  body.frequency.value = 172;
  const bodyG = c.createGain();
  bodyG.gain.value = 0.45;
  // The strokes: a fast pulse opening and closing the sound.
  const strokes = c.createGain();
  strokes.gain.value = 0.5;
  const lfo = c.createOscillator();
  lfo.type = "square";
  lfo.frequency.setValueAtTime(15, t);
  lfo.frequency.linearRampToValueAtTime(27, t + 2.2);
  const lfoG = c.createGain();
  lfoG.gain.value = 0.5;
  const smooth = c.createBiquadFilter();
  smooth.type = "lowpass";
  smooth.frequency.value = 90;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.1, t + 0.12);
  out.gain.exponentialRampToValueAtTime(0.5, t + 2.2);
  lfo.connect(lfoG);
  lfoG.connect(smooth);
  smooth.connect(strokes.gain);
  src.connect(bp);
  bp.connect(strokes);
  body.connect(bodyG);
  bodyG.connect(strokes);
  strokes.connect(out);
  out.connect(master);
  src.start(t, Math.random());
  body.start(t);
  lfo.start(t);
  let done = false;
  const stop = (hit: boolean) => {
    if (done) return;
    done = true;
    const n = c.currentTime;
    out.gain.cancelScheduledValues(n);
    out.gain.setTargetAtTime(0.0001, n, 0.02);
    for (const node of [src, body, lfo]) node.stop(n + 0.2);
    if (hit) {
      noise({ dur: 0.16, gain: 0.6, type: "bandpass", f0: 1700, q: 0.7 });
      tone({ f0: 190, f1: 120, dur: 0.16, gain: 0.6 });
    }
  };
  rollStop = stop;
  window.setTimeout(() => stop(false), 7000);
};

export const stopDrumroll = (hit = false) => {
  rollStop?.(hit);
  rollStop = null;
};

// The announcer: recorded clips, played under the effects through the same master.
const VOICE_URLS = {
  attract: vAttract.url, sendup: vSendup.url, ooh: vOoh.url, low: vLow.url,
  mid: vMid.url, close: vClose.url, leader: vLeader.url, fastest: vFastest.url,
};
export type VoiceLine = keyof typeof VOICE_URLS;
const VOICE_LEVEL = 0.8;
const voiceBufs: Partial<Record<VoiceLine, AudioBuffer>> = {};
let voicesRequested = false;
let voiceOff = false;
let voiceSrc: AudioBufferSourceNode | null = null;

const loadVoices = () => {
  const c = ensure();
  if (!c || voicesRequested) return;
  voicesRequested = true;
  for (const [k, url] of Object.entries(VOICE_URLS) as [VoiceLine, string][]) {
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("voice"))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => { voiceBufs[k] = buf; })
      .catch(() => {});
  }
};

const stopVoice = () => {
  try { voiceSrc?.stop(); } catch { /* already ended */ }
  voiceSrc = null;
};

export const setVoiceOff = (off: boolean) => {
  voiceOff = off;
  if (off) stopVoice();
};

/** Says one line. Resolves true when it was heard to the end, false if it could not play. */
export const say = (line: VoiceLine): Promise<boolean> =>
  new Promise((resolve) => {
    const buf = voiceBufs[line];
    if (voiceOff || muted || !ctx || !master || ctx.state !== "running" || !buf) return resolve(false);
    stopVoice();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = VOICE_LEVEL;
    src.connect(g);
    g.connect(master);
    src.onended = () => {
      if (voiceSrc === src) voiceSrc = null;
      resolve(true);
    };
    voiceSrc = src;
    src.start();
  });
