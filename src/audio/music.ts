// Generative Musik im mittelalterlichen Stil – im Browser erzeugt, nie zweimal gleich.
//  Held: ruhig (Harfe, Hörner, Glocke) · Weltkarte: je Region eigenes Stück (Gelände bestimmt Tonart, Takt, Instrumente)
//  Kampf: Tonart der Region, treibend · Bosse: jeder mit eigener Tonart, Tempo, Trommeln und Instrumentierung
import { audioCtx, env, midiHz, musicOut, noise } from './engine';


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
// Weitere Instrumente
// ---------------------------------------------------------------------------

/** Schalmei/Duduk: näselndes Rohrblatt mit Vibrato */
function reed(v: Voice, midi: number, t: number, dur: number, vel = 0.06, dark = false) {
  const hz = midiHz(midi);
  const f = v.c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = dark ? hz * 2.2 : hz * 3;
  f.Q.value = dark ? 1.2 : 0.9;
  const lp = v.c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = dark ? 1800 : 3200;
  const g = v.c.createGain();
  const rel = Math.min(0.2, dur * 0.3);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.05);
  g.gain.setValueAtTime(vel * 0.85, t + Math.max(0.06, dur - rel));
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  f.connect(lp).connect(g).connect(v.out);
  const vib = v.c.createOscillator();
  vib.frequency.value = 5.6;
  const vg = v.c.createGain();
  vg.gain.setValueAtTime(0, t);
  vg.gain.linearRampToValueAtTime(hz * 0.008, t + Math.min(0.3, dur * 0.5));
  vib.connect(vg);
  for (const type of ['sawtooth', 'square'] as OscillatorType[]) {
    const o = v.c.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    vg.connect(o.frequency);
    const og = v.c.createGain();
    og.gain.value = type === 'square' ? 0.5 : 1;
    o.connect(og).connect(f);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  vib.start(t);
  vib.stop(t + dur + 0.05);
}

/** Glocke/Harfenklang mit unharmonischen Teiltönen */
function bell(v: Voice, midi: number, t: number, vel = 0.05) {
  const hz = midiHz(midi);
  [1, 2, 3.01, 4.2].forEach((p, i) => {
    const o = v.c.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz * p;
    const g = v.c.createGain();
    env(g, t, vel / (i + 1), 0.004, 1.6 / (1 + i * 0.5));
    o.connect(g).connect(v.out);
    o.start(t);
    o.stop(t + 1.8);
  });
}

/** Weiche Hörner (Akkordfläche) */
function hornPad(v: Voice, midis: number[], t: number, dur: number, vel = 0.03) {
  const f = v.c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 900;
  f.connect(v.out);
  for (const m of midis)
    for (const det of [-5, 5]) {
      const o = v.c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiHz(m);
      o.detune.value = det;
      const g = v.c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + Math.min(0.6, dur * 0.3));
      g.gain.setValueAtTime(vel, t + dur * 0.75);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(f);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
}

// ---------------------------------------------------------------------------
// Komposition: Baukasten aus Tonart, Takt, Tempo, Akkorden, Melodie-Instrument, Trommelstil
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

export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  hijaz: [0, 1, 4, 5, 7, 8, 10],
  double: [0, 1, 4, 5, 7, 8, 11],
} as const;
type Mode = keyof typeof MODES;
const scaleNote = (root: number, scale: readonly number[], deg: number) => root + Math.floor(deg / 7) * 12 + scale[((deg % 7) + 7) % 7]!;

/** Takt: Schritte (Achtel) je Takt, Arpeggio-Muster (Skalenstufen über dem Akkord), Melodie-Rhythmen */
const METERS = {
  '6/8': { steps: 6, arp: [[0, 4, 7, 2, 4, 7], [0, 4, 7, 9, 7, 4]], rhythms: [[3, 3], [2, 1, 3], [3, 2, 1], [1, 1, 1, 3], [6], [2, 2, 2], [3, 1, 1, 1]], strong: [0, 3] },
  '4/4': { steps: 8, arp: [[0, 4, 7, 4, 2, 4, 7, 4], [0, 7, 4, 9, 7, 4, 2, 4]], rhythms: [[4, 4], [2, 2, 4], [3, 3, 2], [2, 2, 2, 2], [8], [4, 2, 2], [6, 2]], strong: [0, 4] },
  '3/4': { steps: 6, arp: [[0, 2, 4, 7, 4, 2], [0, 4, 7, 4, 9, 7]], rhythms: [[2, 2, 2], [4, 2], [6], [3, 1, 2], [2, 4]], strong: [0] },
} as const;

export interface ExploreSpec {
  /** Grundton (MIDI, tiefe Laute) */
  root: number;
  mode: Mode;
  meter: keyof typeof METERS;
  /** Viertel (bzw. punktierte Viertel bei 6/8) pro Minute */
  bpm: number;
  /** Akkordfolge als Skalenstufen */
  chords: number[];
  lead: 'flute' | 'reed' | 'duduk' | 'bell' | 'none';
  pad: 'drone' | 'horn' | 'both';
  drums: 'none' | 'soft' | 'hand' | 'gallop' | 'march';
  /** Zupfinstrument: Laute (tief) oder Harfe (hoch, hell) */
  pluck?: 'lute' | 'harp';
  seed: number;
}

export interface BattleSpec {
  root: number;
  mode: Mode;
  bpm: number;
  chords: number[];
  /** 16 Sechzehntel: 1 = schwere Trommel */
  kick: number[];
  /** Laute-Ostinato in Skalenstufen (16) */
  ostinato: number[];
  /** Blechstöße an/aus, Schalmei als Kampfruf, Chor-Fläche (Endgegner) */
  brass: boolean;
  reedCall?: boolean;
  choir?: boolean;
  /** Galopp (Reiter): zusätzliche Trommeln auf 3 und 4 jedes Viertels */
  gallop?: boolean;
  seed: number;
}

export interface Theme {
  /** Dauer eines Rasterschritts in Sekunden */
  step: number;
  stepsPerBar: number;
  start(v: Voice, t: number): { stop(at: number): void } | null;
  play(v: Voice, i: number, t: number): void;
  /** Lautheitsausgleich zwischen den Stücken */
  gain?: number;
}

/** Erkundungs-Musik: Zupf-Arpeggio, Bordun/Hörner, Melodie jeden zweiten Durchlauf neu erfunden */
export function exploreTheme(sp: ExploreSpec): Theme {
  const M = METERS[sp.meter];
  const scale = MODES[sp.mode];
  const step = sp.meter === '6/8' ? 60 / sp.bpm / 3 : 60 / sp.bpm / 2;
  const bars = sp.chords.length;
  const cycleSteps = M.steps * bars;
  let melody: { at: number; deg: number; len: number }[] = [];
  let lastDeg = 7;
  const makeMelody = (cycle: number) => {
    const r = rng(cycle * 977 + sp.seed);
    const out: typeof melody = [];
    for (let b = 0; b < bars; b++) {
      const chord = sp.chords[b]!;
      const rh = b === bars - 1 ? [M.steps] : M.rhythms[Math.floor(r() * M.rhythms.length)]!;
      let pos = 0;
      rh.forEach((len, k) => {
        let deg: number;
        if (b === bars - 1) deg = 7;
        else if (k === 0) {
          const tones = [chord, chord + 2, chord + 4].flatMap((x) => [x, x + 7]).filter((x) => x >= 4 && x <= 13);
          deg = tones.sort((a, c) => Math.abs(a - lastDeg) - Math.abs(c - lastDeg))[r() < 0.75 ? 0 : 1] ?? chord + 7;
        } else {
          const dir = r() < 0.5 ? -1 : 1;
          deg = Math.max(4, Math.min(13, lastDeg + dir * (r() < 0.8 ? 1 : 2)));
        }
        out.push({ at: b * M.steps + pos, deg, len });
        lastDeg = deg;
        pos += len;
      });
    }
    return out;
  };
  return {
    step,
    stepsPerBar: M.steps,
    start: (v, t) => (sp.pad === 'horn' ? null : drone(v, sp.root, t, sp.drums === 'none' ? 0.045 : 0.05)),
    play(v, i, t) {
      const bar = Math.floor(i / M.steps) % bars;
      const cycle = Math.floor(i / cycleSteps);
      const s = i % M.steps;
      const chord = sp.chords[bar]!;
      const r = rng(i * 31 + sp.seed);
      // Zupfinstrument
      const pattern = M.arp[cycle % 3 === 2 ? 1 : 0]!;
      const deg = chord + pattern[s]!;
      const harp = sp.pluck === 'harp';
      const midi = scaleNote(sp.root, scale, deg) + (s === 0 && !harp ? 0 : 12) + (harp ? 12 : 0);
      if (!(s === M.steps / 2 && r() < 0.25)) lute(v, midi, t + r() * 0.01, s === 0 ? (harp ? 0.24 : 0.32) : harp ? 0.16 : 0.2, step * 3);
      // Hörner: Akkordfläche je Takt
      if ((sp.pad === 'horn' || sp.pad === 'both') && s === 0) hornPad(v, [0, 2, 4].map((k) => scaleNote(sp.root + 12, scale, chord + k)), t, step * M.steps * 0.98, 0.022);
      // Trommeln
      if (cycle > 0 || sp.drums === 'gallop' || sp.drums === 'march') {
        if (sp.drums === 'soft' && (s === 0 || (s === M.strong[1] && bar % 2 === 1))) drum(v, t, s === 0 ? 0.28 : 0.15);
        if (sp.drums === 'soft' && s === M.steps - 1 && r() < 0.3) rim(v, t, 0.06);
        if (sp.drums === 'hand') {
          if (s === 0) drum(v, t, 0.3);
          else if ((M.strong as readonly number[]).includes(s)) drum(v, t, 0.18, false);
          if (s % 2 === 1 || r() < 0.3) rim(v, t, 0.05 + r() * 0.04);
        }
        if (sp.drums === 'gallop') {
          // da-da-DUM je Schlag
          const beat = sp.meter === '6/8' ? 3 : 2;
          const ph = s % beat;
          if (ph === 0) drum(v, t, 0.3);
          if (ph === beat - 1) {
            drum(v, t - step * 0.33, 0.12, false);
            drum(v, t, 0.16, false);
          }
        }
        if (sp.drums === 'march') {
          if (s === 0 || s === M.strong[1]) drum(v, t, 0.3);
          rim(v, t, s % 2 === 0 ? 0.07 : 0.03);
          if (s === M.steps - 1) rim(v, t + step * 0.5, 0.05);
        }
      }
      // Melodie
      if (i % cycleSteps === 0) melody = cycle % 2 === 1 && sp.lead !== 'none' ? makeMelody(cycle) : [];
      const local = i % cycleSteps;
      for (const n of melody)
        if (n.at === local) {
          const m = scaleNote(sp.root + 12, scale, n.deg);
          const d = n.len * step * 0.95;
          if (sp.lead === 'flute') flute(v, m, t, d, 0.11);
          else if (sp.lead === 'reed') reed(v, m, t, d, 0.055);
          else if (sp.lead === 'duduk') reed(v, m - 12, t, d, 0.07, true);
          else if (sp.lead === 'bell') bell(v, m + 12, t, 0.05);
        }
    },
  };
}

/** Kampf-Musik: Trommeln, Laute-Ostinato, Blechstöße; Varianten je Boss */
export function battleTheme(sp: BattleSpec): Theme {
  const scale = MODES[sp.mode];
  const step = 60 / sp.bpm / 4;
  return {
    step,
    stepsPerBar: 16,
    start: (v, t) => drone(v, sp.root - 12, t, 0.05),
    play(v, i, t) {
      const s = i % 16;
      const barN = Math.floor(i / 16);
      const bar = barN % sp.chords.length;
      const chord = sp.chords[bar]!;
      const r = rng(i * 13 + sp.seed);
      if (sp.kick[s]) drum(v, t, s === 0 ? 0.55 : 0.38);
      if (s % 4 === 2) drum(v, t, 0.2, false);
      if (sp.gallop && s % 4 === 3) drum(v, t, 0.16, false);
      if (s % 2 === 1) rim(v, t, s % 4 === 3 ? 0.08 : 0.04);
      lute(v, scaleNote(sp.root, scale, chord + sp.ostinato[s]!), t, s % 4 === 0 ? 0.26 : 0.16, step * 2);
      if (sp.brass && s === 0) brassChord(v, [0, 2, 4].map((k) => scaleNote(sp.root + 12, scale, chord + k)), t, step * (bar === sp.chords.length - 1 ? 14 : 6), 0.035);
      if (sp.brass && s === 8 && r() < 0.5) brassChord(v, [scaleNote(sp.root + 12, scale, chord), scaleNote(sp.root + 12, scale, chord + 4)], t, step * 3, 0.03);
      if (sp.choir && s === 0) hornPad(v, [0, 2, 4, 7].map((k) => scaleNote(sp.root + 12, scale, chord + k)), t, step * 16, 0.02);
      // Schalmei-Ruf: jede zweite Phrase eine kurze Fanfare über dem Akkord
      if (sp.reedCall && Math.floor(barN / sp.chords.length) % 2 === 1) {
        const call = [[0, 7, 3], [4, 9, 2], [8, 11, 3], [12, 7, 4]] as const;
        for (const [at, deg, len] of call) if (s === at) reed(v, scaleNote(sp.root + 24, scale, chord + deg - 7), t, len * step * 0.95, 0.05);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Stücke: Held, 12 Regionen, Kampf je Region, 12 Bosse
// ---------------------------------------------------------------------------

const D3 = 50;
/** Erkundung je Region (Gelände bestimmt den Charakter) */
export const REGION_MUSIC: Record<string, ExploreSpec> = {
  arverner: { root: D3, mode: 'dorian', meter: '6/8', bpm: 58, chords: [0, 6, 0, 4, 2, 6, 3, 0], lead: 'flute', pad: 'drone', drums: 'soft', seed: 13 },
  dunkelwald: { root: 52, mode: 'aeolian', meter: '4/4', bpm: 62, chords: [0, 5, 3, 4, 0, 5, 6, 0], lead: 'flute', pad: 'drone', drums: 'none', pluck: 'harp', seed: 21 },
  nebelinseln: { root: D3, mode: 'mixolydian', meter: '6/8', bpm: 72, chords: [0, 6, 0, 3, 0, 6, 4, 0], lead: 'flute', pad: 'drone', drums: 'soft', seed: 34 },
  hirtenland: { root: 55, mode: 'ionian', meter: '3/4', bpm: 96, chords: [0, 3, 4, 0, 5, 3, 4, 0], lead: 'reed', pad: 'drone', drums: 'soft', seed: 55 },
  drachenberge: { root: 48, mode: 'harmonic', meter: '4/4', bpm: 56, chords: [0, 5, 3, 4, 0, 5, 4, 0], lead: 'duduk', pad: 'both', drums: 'soft', seed: 89 },
  loewensteppe: { root: 53, mode: 'mixolydian', meter: '4/4', bpm: 84, chords: [0, 6, 0, 3, 0, 6, 4, 0], lead: 'reed', pad: 'drone', drums: 'hand', seed: 144 },
  sobekdelta: { root: 52, mode: 'hijaz', meter: '4/4', bpm: 66, chords: [0, 1, 0, 6, 0, 1, 6, 0], lead: 'reed', pad: 'drone', drums: 'hand', seed: 233 },
  gipfelreich: { root: 57, mode: 'aeolian', meter: '6/8', bpm: 50, chords: [0, 3, 5, 4, 0, 6, 4, 0], lead: 'duduk', pad: 'drone', drums: 'none', seed: 377 },
  reiterwueste: { root: D3, mode: 'hijaz', meter: '6/8', bpm: 76, chords: [0, 1, 0, 6, 0, 1, 6, 0], lead: 'reed', pad: 'drone', drums: 'gallop', seed: 610 },
  hunnensteppe: { root: 47, mode: 'aeolian', meter: '6/8', bpm: 84, chords: [0, 6, 5, 6, 0, 6, 4, 0], lead: 'none', pad: 'drone', drums: 'gallop', seed: 987 },
  koenigsthron: { root: 48, mode: 'double', meter: '3/4', bpm: 78, chords: [0, 1, 0, 4, 0, 1, 4, 0], lead: 'bell', pad: 'both', drums: 'hand', pluck: 'harp', seed: 1597 },
  kaiserstadt: { root: 46, mode: 'lydian', meter: '4/4', bpm: 92, chords: [0, 4, 5, 1, 0, 3, 4, 0], lead: 'flute', pad: 'horn', drums: 'march', seed: 2584 },
};
/** Bereich „Held“: ruhig und edel – Harfe, Hörner, keine Trommeln */
export const HELD_MUSIC: ExploreSpec = { root: 53, mode: 'ionian', meter: '3/4', bpm: 66, chords: [0, 4, 5, 3, 0, 1, 4, 0], lead: 'bell', pad: 'horn', drums: 'none', pluck: 'harp', seed: 4181 };

const K = (s: string) => s.split('').map((c) => (c === 'x' ? 1 : 0));
const KICK_A = K('x..x..x.x..x..xx');
const KICK_B = K('x...x...x...x.x.');
const KICK_C = K('x.x.x..xx.x.x..x');
const KICK_D = K('x..x.x..x..x.x..');
const OST_A = [0, 0, 2, 0, 1, 0, 2, 3, 0, 0, 2, 0, 4, 3, 2, 1];
const OST_B = [0, 4, 7, 4, 0, 4, 7, 4, 1, 4, 7, 4, 0, 4, 6, 4];
const OST_C = [0, 0, 7, 0, 0, 6, 0, 4, 0, 0, 7, 0, 3, 2, 1, 0];
const OST_D = [0, 1, 0, 1, 2, 1, 0, -1, 0, 1, 0, 1, 3, 2, 1, 0];

/** Boss-Kämpfe: jeder Boss mit eigener Tonart, Tempo, Trommeln und Instrumentierung */
export const BOSS_MUSIC: Record<string, BattleSpec> = {
  gallia: { root: D3, mode: 'phrygian', bpm: 132, chords: [0, 0, 1, 6], kick: KICK_A, ostinato: OST_A, brass: true, seed: 3 },
  germania: { root: 52, mode: 'aeolian', bpm: 116, chords: [0, 5, 6, 0], kick: KICK_D, ostinato: OST_C, brass: true, seed: 5 },
  britannia: { root: 57, mode: 'dorian', bpm: 140, chords: [0, 6, 0, 3], kick: KICK_C, ostinato: OST_B, brass: false, reedCall: true, seed: 7 },
  hispania: { root: 57, mode: 'phrygian', bpm: 138, chords: [0, 6, 5, 4], kick: KICK_C, ostinato: OST_D, brass: true, seed: 11 },
  dacia: { root: 48, mode: 'harmonic', bpm: 108, chords: [0, 5, 3, 4], kick: KICK_B, ostinato: OST_C, brass: true, choir: true, seed: 13 },
  africa: { root: 53, mode: 'phrygian', bpm: 128, chords: [0, 1, 0, 6], kick: KICK_C, ostinato: OST_D, brass: false, reedCall: true, seed: 17 },
  aegyptus: { root: 52, mode: 'hijaz', bpm: 100, chords: [0, 1, 0, 6], kick: KICK_D, ostinato: OST_D, brass: true, reedCall: true, seed: 19 },
  armenia: { root: 55, mode: 'aeolian', bpm: 126, chords: [0, 3, 6, 4], kick: KICK_A, ostinato: OST_B, brass: true, seed: 23 },
  parthia: { root: D3, mode: 'hijaz', bpm: 150, chords: [0, 1, 6, 0], kick: KICK_A, ostinato: OST_A, brass: false, reedCall: true, gallop: true, seed: 29 },
  pannonia: { root: 47, mode: 'phrygian', bpm: 160, chords: [0, 1, 0, 6], kick: KICK_A, ostinato: OST_A, brass: true, gallop: true, seed: 31 },
  persia: { root: 48, mode: 'double', bpm: 116, chords: [0, 1, 4, 0], kick: KICK_B, ostinato: OST_D, brass: true, choir: true, reedCall: true, seed: 37 },
  'pons-milvius': { root: D3, mode: 'harmonic', bpm: 136, chords: [0, 5, 3, 4], kick: KICK_C, ostinato: OST_B, brass: true, choir: true, seed: 41 },
};

/** Normale Kämpfe: Tonart der Region, gleiche treibende Grundform */
const regionBattle = (region: string): BattleSpec => {
  const r = REGION_MUSIC[region] ?? REGION_MUSIC.arverner!;
  return { root: r.root, mode: r.mode === 'ionian' || r.mode === 'lydian' || r.mode === 'mixolydian' ? 'dorian' : r.mode, bpm: 132, chords: [0, 0, 1, 6], kick: KICK_A, ostinato: OST_A, brass: true, gallop: r.drums === 'gallop', seed: r.seed };
};

/** Stück-Kennungen: 'held', 'region:<id>', 'kampf:<region>', 'boss:<bossId>' (alt: 'lager' = Arvernerhöhen, 'kampf') */
export type ThemeId = string;

/** Lautheitsausgleich (gemessen: Ziel-RMS 0,03 Erkundung, 0,055 Kampf) */
const LEVEL: Record<string, number> = {
  'held': 2.07,
  'region:arverner': 1.18,
  'region:dunkelwald': 1.12,
  'region:nebelinseln': 0.93,
  'region:hirtenland': 1.2,
  'region:drachenberge': 1.18,
  'region:loewensteppe': 1.3,
  'region:sobekdelta': 1.12,
  'region:gipfelreich': 1.57,
  'region:reiterwueste': 0.78,
  'region:hunnensteppe': 0.75,
  'region:koenigsthron': 1.45,
  'region:kaiserstadt': 0.76,
  'kampf:arverner': 0.88,
  'kampf:dunkelwald': 0.87,
  'kampf:nebelinseln': 0.88,
  'kampf:hirtenland': 0.89,
  'kampf:drachenberge': 0.87,
  'kampf:loewensteppe': 0.86,
  'kampf:sobekdelta': 0.87,
  'kampf:gipfelreich': 0.91,
  'kampf:reiterwueste': 0.85,
  'kampf:hunnensteppe': 0.86,
  'kampf:koenigsthron': 0.88,
  'kampf:kaiserstadt': 0.86,
  'boss:gallia': 0.86,
  'boss:germania': 0.98,
  'boss:britannia': 0.86,
  'boss:hispania': 0.84,
  'boss:dacia': 1.0,
  'boss:africa': 0.83,
  'boss:aegyptus': 1.0,
  'boss:armenia': 0.92,
  'boss:parthia': 0.8,
  'boss:pannonia': 0.79,
  'boss:persia': 0.96,
  'boss:pons-milvius': 0.83,
};

const cache = new Map<ThemeId, Theme>();
export function getTheme(id: ThemeId): Theme {
  const hit = cache.get(id);
  if (hit) return hit;
  const [kind, key = ''] = id.split(':');
  const t =
    kind === 'held'
      ? exploreTheme(HELD_MUSIC)
      : kind === 'boss' && BOSS_MUSIC[key]
        ? battleTheme(BOSS_MUSIC[key]!)
        : kind === 'kampf'
          ? battleTheme(regionBattle(key || 'arverner'))
          : exploreTheme(REGION_MUSIC[key] ?? REGION_MUSIC.arverner!);
  t.gain = LEVEL[id] ?? 1;
  cache.set(id, t);
  return t;
}

/** Alle Stücke (für Prüfungen) */
export const ALL_THEMES: ThemeId[] = ['held', ...Object.keys(REGION_MUSIC).map((r) => `region:${r}`), ...Object.keys(REGION_MUSIC).map((r) => `kampf:${r}`), ...Object.keys(BOSS_MUSIC).map((b) => `boss:${b}`)];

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
    this.gain.gain.linearRampToValueAtTime(getTheme(id).gain ?? 1, c.currentTime + 1.5);
    this.gain.connect(dcBlock(c)).connect(out);
    const theme = getTheme(id);
    this.next = c.currentTime + 0.1;
    this.bed = theme.start({ c, out: this.gain }, this.next);
    this.timer = window.setInterval(() => this.tick(), 60);
    this.tick();
  }
  private tick() {
    const theme = getTheme(this.id);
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
  const theme = getTheme(id);
  const out = c.createGain();
  out.gain.value = 0.55 * (theme.gain ?? 1);
  out.connect(dcBlock(c)).connect(c.destination);
  theme.start({ c, out }, 0);
  for (let i = 0, t = 0; t < seconds; i++, t += theme.step) theme.play({ c, out }, i, t);
  return c.startRendering();
}
