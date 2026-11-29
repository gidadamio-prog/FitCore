// Generative Musik im mittelalterlichen Stil – im Browser erzeugt, nie zweimal gleich.
//  „lager“ (Karte, Held): D-dorisch, 6/8, Laute, Bordun, Flötenmelodie, leise Rahmentrommel
//  „kampf“ (Kampfszenen):  D-phrygisch, 4/4 treibend, Trommeln, Laute-Ostinato, Blechstöße
import { audioCtx, env, midiHz, musicOut, noise } from './engine';

export type ThemeId = 'lager' | 'kampf';

interface Voice {
  c: BaseAudioContext;
  out: AudioNode;
}

// ---------------------------------------------------------------------------
// Instrumente
// ---------------------------------------------------------------------------

const luteCache = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();
/** Gezupfte Saite (Karplus-Strong), je Ton einmal berechnet */
function luteBuffer(c: BaseAudioContext, midi: number): AudioBuffer {
  let m = luteCache.get(c);
  if (!m) luteCache.set(c, (m = new Map()));
  const hit = m.get(midi);
  if (hit) return hit;
  const sr = c.sampleRate;
  const len = Math.floor(sr * 2.2);
  const b = c.createBuffer(1, len, sr);
  const d = b.getChannelData(0);
  const period = Math.max(2, Math.round(sr / midiHz(midi)));
  const ring = new Float32Array(period);
  let seed = midi * 7919;
  let prev = 0;
  for (let i = 0; i < period; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const r = (seed / 0x7fffffff) * 2 - 1;
    prev = prev * 0.5 + r * 0.5; // weicher Anschlag (Daumen statt Plektrum)
    ring[i] = prev;
  }
  const damp = midi > 72 ? 0.993 : 0.996;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const a = ring[idx]!;
    const nxt = ring[(idx + 1) % period]!;
    d[i] = a;
    ring[idx] = (a + nxt) * 0.5 * damp;
    idx = (idx + 1) % period;
  }
  // Pegel angleichen
  let peak = 0;
  for (let i = 0; i < Math.min(len, sr * 0.1); i++) peak = Math.max(peak, Math.abs(d[i]!));
  if (peak > 0) for (let i = 0; i < len; i++) d[i]! /= peak;
  m.set(midi, b);
  return b;
}

function lute(v: Voice, midi: number, t: number, vel = 0.3, dur = 2) {
  const src = v.c.createBufferSource();
  src.buffer = luteBuffer(v.c, midi);
  const f = v.c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 2400 + vel * 3000;
  const g = v.c.createGain();
  g.gain.setValueAtTime(vel, t);
  g.gain.setTargetAtTime(0.0001, t + dur * 0.7, dur * 0.2);
  src.connect(f).connect(g).connect(v.out);
  src.start(t);
  src.stop(t + Math.min(2.2, dur + 0.4));
}

/** Blockflöte: weicher Sinus mit Vibrato und etwas Atem */
function flute(v: Voice, midi: number, t: number, dur: number, vel = 0.12) {
  const hz = midiHz(midi);
  const osc = v.c.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = hz;
  const osc2 = v.c.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.value = hz * 2;
  const vib = v.c.createOscillator();
  vib.frequency.value = 5.2;
  const vibG = v.c.createGain();
  vibG.gain.setValueAtTime(0, t);
  vibG.gain.linearRampToValueAtTime(hz * 0.006, t + Math.min(0.4, dur * 0.6));
  vib.connect(vibG).connect(osc.frequency);
  const g = v.c.createGain();
  const rel = Math.min(0.25, dur * 0.3);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.06);
  g.gain.setValueAtTime(vel * 0.85, t + Math.max(0.07, dur - rel));
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const g2 = v.c.createGain();
  g2.gain.value = 0.12;
  osc.connect(g);
  osc2.connect(g2).connect(g);
  // Atem
  const br = v.c.createBufferSource();
  br.buffer = noise(v.c);
  const bf = v.c.createBiquadFilter();
  bf.type = 'bandpass';
  bf.frequency.value = hz * 2;
  bf.Q.value = 2;
  const bg = v.c.createGain();
  env(bg, t, vel * 0.25, 0.03, 0.12);
  br.connect(bf).connect(bg).connect(v.out);
  g.connect(v.out);
  for (const o of [osc, osc2, vib]) {
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  br.start(t, Math.random());
  br.stop(t + 0.2);
}

function drum(v: Voice, t: number, vel = 0.5, low = true) {
  const osc = v.c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(low ? 95 : 160, t);
  osc.frequency.exponentialRampToValueAtTime(low ? 48 : 90, t + 0.25);
  const g = v.c.createGain();
  env(g, t, vel, 0.003, low ? 0.35 : 0.18);
  osc.connect(g).connect(v.out);
  osc.start(t);
  osc.stop(t + 0.45);
  const n = v.c.createBufferSource();
  n.buffer = noise(v.c);
  const f = v.c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = low ? 600 : 1500;
  const ng = v.c.createGain();
  env(ng, t, vel * 0.3, 0.002, 0.08);
  n.connect(f).connect(ng).connect(v.out);
  n.start(t, Math.random());
  n.stop(t + 0.12);
}

function rim(v: Voice, t: number, vel = 0.15) {
  const n = v.c.createBufferSource();
  n.buffer = noise(v.c);
  const f = v.c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 2800;
  f.Q.value = 4;
  const g = v.c.createGain();
  env(g, t, vel, 0.001, 0.05);
  n.connect(f).connect(g).connect(v.out);
  n.start(t, Math.random());
  n.stop(t + 0.08);
}

function brassChord(v: Voice, midis: number[], t: number, dur: number, vel = 0.05) {
  const f = v.c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(500, t);
  f.frequency.linearRampToValueAtTime(1800, t + 0.08);
  f.frequency.exponentialRampToValueAtTime(700, t + dur);
  f.connect(v.out);
  for (const m of midis)
    for (const det of [-7, 7]) {
      const o = v.c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiHz(m);
      o.detune.value = det;
      const g = v.c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(f);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
}

/** Bordun (Grundton + Quinte), läuft durch und atmet langsam */
function drone(v: Voice, root: number, t: number, level: number) {
  const f = v.c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  f.Q.value = 0.7;
  const lfo = v.c.createOscillator();
  lfo.frequency.value = 0.07;
  const lg = v.c.createGain();
  lg.gain.value = 140;
  lfo.connect(lg).connect(f.frequency);
  const g = v.c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(level, t + 4);
  f.connect(g).connect(v.out);
  const oscs = [root, root + 7, root - 12].flatMap((m, i) =>
    [-4, 4].map((det) => {
      const o = v.c.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sawtooth';
      o.frequency.value = midiHz(m);
      o.detune.value = det;
      const og = v.c.createGain();
      og.gain.value = i === 2 ? 0.5 : 0.25;
      o.connect(og).connect(f);
      o.start(t);
      return o;
    }),
  );
  lfo.start(t);
  return {
    stop(at: number) {
      g.gain.cancelScheduledValues(at);
      g.gain.setTargetAtTime(0.0001, at, 0.4);
      for (const o of [...oscs, lfo]) o.stop(at + 2.5);
    },
  };
}

// ---------------------------------------------------------------------------
// Komposition
// ---------------------------------------------------------------------------

/** Kleiner deterministischer Zufall (Variationen je Durchlauf) */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

const D = 50; // D3
// D-dorisch: D E F G A H C
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const scaleNote = (root: number, scale: number[], deg: number) => root + Math.floor(deg / 7) * 12 + scale[((deg % 7) + 7) % 7]!;

/** Akkord als Stufen (0 = Grundton) */
const LAGER_CHORDS = [0, 6, 0, 4, 2, 6, 3, 0]; // Dm C Dm Am F C G Dm (dorische IV in Dur)
const RHYTHMS = [[3, 3], [2, 1, 3], [3, 2, 1], [1, 1, 1, 3], [6], [2, 2, 2], [3, 1, 1, 1]];

export interface Theme {
  /** Dauer eines Rasterschritts in Sekunden */
  step: number;
  stepsPerBar: number;
  /** Bordun starten (einmal pro Wiedergabe) */
  start(v: Voice, t: number): { stop(at: number): void } | null;
  /** Ereignisse eines Schritts planen */
  play(v: Voice, i: number, t: number): void;
}

export const THEMES: Record<ThemeId, Theme> = {
  lager: (() => {
    const step = 60 / 58 / 3; // Achtel bei punktierter Viertel = 58
    const bars = LAGER_CHORDS.length;
    let melody: { at: number; deg: number; len: number }[] = [];
    let lastDeg = 7;
    const makeMelody = (cycle: number) => {
      const r = rng(cycle * 977 + 13);
      const out: typeof melody = [];
      for (let b = 0; b < bars; b++) {
        const chord = LAGER_CHORDS[b]!;
        const rh = b === bars - 1 ? [6] : RHYTHMS[Math.floor(r() * RHYTHMS.length)]!;
        let pos = 0;
        rh.forEach((len, k) => {
          let deg: number;
          if (b === bars - 1) deg = 7; // Schluss auf D
          else if (k === 0) {
            // betonte Zählzeit: Akkordton nahe am letzten Ton
            const tones = [chord, chord + 2, chord + 4].flatMap((x) => [x, x + 7]).filter((x) => x >= 4 && x <= 13);
            deg = tones.sort((a, c) => Math.abs(a - lastDeg) - Math.abs(c - lastDeg))[r() < 0.75 ? 0 : 1] ?? chord + 7;
          } else {
            const stepDir = r() < 0.5 ? -1 : 1;
            deg = Math.max(4, Math.min(13, lastDeg + stepDir * (r() < 0.8 ? 1 : 2)));
          }
          out.push({ at: b * 6 + pos, deg, len });
          lastDeg = deg;
          pos += len;
        });
      }
      return out;
    };
    return {
      step,
      stepsPerBar: 6,
      start: (v, t) => drone(v, D, t, 0.05),
      play(v, i, t) {
        const bar = Math.floor(i / 6) % bars;
        const cycle = Math.floor(i / (6 * bars));
        const s = i % 6;
        const chord = LAGER_CHORDS[bar]!;
        const r = rng(i * 31 + 7);
        // Laute: Arpeggio (Grundton tief, dann Akkordtöne)
        const pattern = cycle % 3 === 2 ? [0, 4, 7, 9, 7, 4] : [0, 4, 7, 2, 4, 7];
        const deg = chord + pattern[s]!;
        const midi = scaleNote(D, DORIAN, deg) + (s === 0 ? 0 : 12);
        if (!(s === 3 && r() < 0.25)) lute(v, midi, t + r() * 0.01, s === 0 ? 0.32 : 0.2, step * 3);
        // Trommel: ab dem 2. Durchlauf leise auf 1 und 4
        if (cycle > 0 && (s === 0 || (s === 3 && bar % 2 === 1))) drum(v, t, s === 0 ? 0.28 : 0.15);
        if (cycle > 0 && s === 5 && r() < 0.3) rim(v, t, 0.06);
        // Flöte: jeder zweite Durchlauf, Melodie neu erfunden
        if (i % (6 * bars) === 0) melody = cycle % 2 === 1 ? makeMelody(cycle) : [];
        const local = i % (6 * bars);
        for (const n of melody) if (n.at === local) flute(v, scaleNote(D + 12, DORIAN, n.deg), t, n.len * step * 0.95, 0.11);
      },
    };
  })(),

  kampf: (() => {
    const step = 60 / 132 / 4; // Sechzehntel bei 132 bpm
    // D-phrygisch: D Es F G A B C
    const PHRYG = [0, 1, 3, 5, 7, 8, 10];
    const CH = [0, 0, 1, 6]; // Dm Dm Es C
    const KICK = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1];
    const OST = [0, 0, 2, 0, 1, 0, 2, 3, 0, 0, 2, 0, 4, 3, 2, 1];
    return {
      step,
      stepsPerBar: 16,
      start: (v, t) => drone(v, D - 12, t, 0.05),
      play(v, i, t) {
        const s = i % 16;
        const bar = Math.floor(i / 16) % CH.length;
        const chord = CH[bar]!;
        const r = rng(i * 13 + 3);
        if (KICK[s]) drum(v, t, s === 0 ? 0.55 : 0.38);
        if (s % 4 === 2) drum(v, t, 0.2, false);
        if (s % 2 === 1) rim(v, t, s % 4 === 3 ? 0.08 : 0.04);
        lute(v, scaleNote(D, PHRYG, chord + OST[s]!), t, s % 4 === 0 ? 0.26 : 0.16, step * 2);
        if (s === 0) brassChord(v, [0, 2, 4].map((k) => scaleNote(D + 12, PHRYG, chord + k)), t, step * (bar === 3 ? 14 : 6), 0.035);
        if (s === 8 && r() < 0.5) brassChord(v, [scaleNote(D + 12, PHRYG, chord), scaleNote(D + 12, PHRYG, chord + 4)], t, step * 3, 0.03);
      },
    };
  })(),
};

// ---------------------------------------------------------------------------
// Abspielen (Vorausplanung, Überblenden)
// ---------------------------------------------------------------------------

/** Gleichanteil und Rumpeln entfernen (gezupfte Saiten erzeugen etwas Versatz) */
function dcBlock(c: BaseAudioContext) {
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 35;
  f.Q.value = 0.7;
  return f;
}

class Player {
  private timer: number | null = null;
  private i = 0;
  private next = 0;
  private gain: GainNode;
  private bed: { stop(at: number): void } | null;
  constructor(
    private c: AudioContext,
    out: AudioNode,
    readonly id: ThemeId,
  ) {
    this.gain = c.createGain();
    this.gain.gain.setValueAtTime(0.0001, c.currentTime);
    this.gain.gain.linearRampToValueAtTime(1, c.currentTime + 1.5);
    this.gain.connect(dcBlock(c)).connect(out);
    const theme = THEMES[id];
    this.next = c.currentTime + 0.1;
    this.bed = theme.start({ c, out: this.gain }, this.next);
    this.timer = window.setInterval(() => this.tick(), 60);
    this.tick();
  }
  private tick() {
    const theme = THEMES[this.id];
    // nach Pause (Hintergrund) nicht alles nachholen
    if (this.next < this.c.currentTime - 0.2) this.next = this.c.currentTime + 0.05;
    while (this.next < this.c.currentTime + 0.3) {
      theme.play({ c: this.c, out: this.gain }, this.i++, this.next);
      this.next += theme.step;
    }
  }
  stop(fade = 1.2) {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = null;
    const t = this.c.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(this.gain.gain.value, t);
    this.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    this.bed?.stop(t);
    const g = this.gain;
    window.setTimeout(() => g.disconnect(), (fade + 3) * 1000);
  }
}

let current: Player | null = null;

/** Gewünschtes Stück setzen (null = Stille); blendet sanft über. */
export function playMusic(id: ThemeId | null) {
  const c = audioCtx();
  const out = musicOut();
  if (!c || !out) return;
  if (current?.id === id) return;
  current?.stop();
  current = id ? new Player(c, out, id) : null;
}

/** Offline rendern (Pegel-Prüfung): Stück für n Sekunden */
export async function renderTheme(id: ThemeId, seconds: number, sampleRate = 22050): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
  const theme = THEMES[id];
  const out = c.createGain();
  out.gain.value = 0.55;
  out.connect(dcBlock(c)).connect(c.destination);
  theme.start({ c, out }, 0);
  for (let i = 0, t = 0; t < seconds; i++, t += theme.step) theme.play({ c, out }, i, t);
  return c.startRendering();
}
