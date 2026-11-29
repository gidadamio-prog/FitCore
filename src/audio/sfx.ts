// Soundeffekte – synthetisch erzeugt (Holz, Metall, Münzen, Fanfaren). Jeder Effekt kennt nur Ziel und Startzeit,
// damit er sowohl live als auch offline (Pegel-Test) gerendert werden kann.
import type { Rarity } from '@/domain/equipment';
import { audioCtx, env, fxOut, midiHz, noise } from './engine';

export interface Out {
  c: BaseAudioContext;
  out: AudioNode;
  t: number;
}

function tone(o: Out, type: OscillatorType, hz: number, at: number, peak: number, attack: number, decay: number, to?: AudioNode, glideTo?: number) {
  const osc = o.c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, o.t + at);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, o.t + at + attack + decay);
  const g = o.c.createGain();
  env(g, o.t + at, peak, attack, decay);
  osc.connect(g).connect(to ?? o.out);
  osc.start(o.t + at);
  osc.stop(o.t + at + attack + decay + 0.05);
}

function burst(o: Out, at: number, dur: number, peak: number, filter: BiquadFilterType, hz: number, q = 1, hzTo?: number) {
  const src = o.c.createBufferSource();
  src.buffer = noise(o.c);
  const f = o.c.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(hz, o.t + at);
  if (hzTo) f.frequency.exponentialRampToValueAtTime(hzTo, o.t + at + dur);
  f.Q.value = q;
  const g = o.c.createGain();
  env(g, o.t + at, peak, Math.min(0.02, dur / 4), dur);
  src.connect(f).connect(g).connect(o.out);
  src.start(o.t + at, Math.random() * 1.5);
  src.stop(o.t + at + dur + 0.05);
}

/** Metallischer Klang mit unharmonischen Teiltönen (Münze, Glocke, Amboss) */
function metal(o: Out, at: number, base: number, peak: number, decay: number, partials = [1, 2.76, 5.4, 8.93]) {
  partials.forEach((p, i) => tone(o, 'sine', base * p, at, peak / (i + 1.2), 0.002, decay / (1 + i * 0.6)));
}

const RARITY_STEPS: Record<Rarity, number> = { common: 3, rare: 4, epic: 5, legendary: 7 };

export const SFX = {
  /** Holztruhe ruckelt und knarzt */
  creak(o: Out) {
    const osc = o.c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(70, o.t);
    for (let k = 0; k < 8; k++) osc.frequency.setValueAtTime(60 + ((k * 37) % 50), o.t + k * 0.07);
    const f = o.c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 3;
    const g = o.c.createGain();
    env(g, o.t, 0.6, 0.05, 0.6);
    osc.connect(f).connect(g).connect(o.out);
    osc.start(o.t);
    osc.stop(o.t + 0.7);
    burst(o, 0, 0.12, 0.6, 'lowpass', 400);
    burst(o, 0.32, 0.12, 0.5, 'lowpass', 350);
  },
  /** Deckel springt auf: Rumms, Lichtschimmer */
  open(o: Out) {
    tone(o, 'sine', 140, 0, 0.6, 0.003, 0.25, undefined, 50);
    burst(o, 0, 0.2, 0.35, 'lowpass', 700);
    burst(o, 0.05, 1.4, 0.12, 'highpass', 5000, 0.7, 9000);
    [74, 78, 81, 86].forEach((m, i) => tone(o, 'triangle', midiHz(m), 0.08 + i * 0.06, 0.08, 0.01, 1.4));
  },
  /** Münzen klimpern (n Münzen, 1–12) */
  coins(o: Out, n = 5) {
    const k = Math.max(1, Math.min(12, Math.round(n)));
    for (let i = 0; i < k; i++) metal(o, i * 0.055 + Math.random() * 0.03, 2400 + Math.random() * 900, 0.14, 0.25);
  },
  /** Gegenstand erscheint: aufsteigende Tonfolge, je seltener desto länger und heller */
  item(o: Out, rarity: Rarity = 'common') {
    const n = RARITY_STEPS[rarity];
    const scale = [0, 4, 7, 12, 16, 19, 24];
    for (let i = 0; i < n; i++) tone(o, 'triangle', midiHz(72 + scale[i]!), i * 0.07, 0.18, 0.005, 0.5);
    if (rarity === 'epic' || rarity === 'legendary') {
      burst(o, 0.1, 1.2, 0.08, 'highpass', 7000);
      [60, 64, 67, 72].forEach((m) => tone(o, 'sawtooth', midiHz(m + (rarity === 'legendary' ? 2 : 0)), 0.2, 0.025, 0.25, 1.4));
    }
  },
  /** Schwerthieb des Helden */
  swing(o: Out) {
    burst(o, 0, 0.18, 0.7, 'bandpass', 600, 1.5, 3500);
  },
  /** Treffer am Gegner (heavy = Boss / großer Schaden) */
  hit(o: Out, heavy = false) {
    burst(o, 0.06, 0.12, 0.45, 'lowpass', heavy ? 1200 : 2000);
    tone(o, 'sine', heavy ? 110 : 160, 0.06, 0.7, 0.002, heavy ? 0.3 : 0.18, undefined, 45);
    metal(o, 0.06, heavy ? 900 : 1300, 0.12, 0.2);
  },
  /** Held wird getroffen */
  hurt(o: Out) {
    tone(o, 'sine', 95, 0, 0.7, 0.002, 0.28, undefined, 40);
    burst(o, 0, 0.16, 0.4, 'lowpass', 900);
  },
  /** Siegesfanfare (Blech) */
  victory(o: Out) {
    const notes: [number, number, number][] = [[67, 0, 0.14], [67, 0.16, 0.08], [72, 0.26, 0.5], [76, 0.26, 0.5], [79, 0.26, 0.6]];
    notes.forEach(([m, at, d]) => brass(o, m, at, d));
    tone(o, 'sine', 55, 0.26, 0.5, 0.01, 0.5);
    burst(o, 0.26, 0.5, 0.12, 'lowpass', 300);
  },
  /** Rückzug: absteigend, gedämpft */
  defeat(o: Out) {
    [64, 62, 58].forEach((m, i) => brass(o, m, i * 0.22, 0.35, 1.4));
    tone(o, 'sine', 73, 0.44, 0.35, 0.01, 0.6);
  },
  /** Feier (Rang, Abzeichen, Auftrag) */
  celebrate(o: Out) {
    [[60, 0], [64, 0.12], [67, 0.24], [72, 0.36]].forEach(([m, at]) => brass(o, m!, at!, 0.4, 0.8));
    burst(o, 0.36, 1.2, 0.07, 'highpass', 6500);
    [84, 88, 91, 96].forEach((m, i) => tone(o, 'triangle', midiHz(m), 0.4 + i * 0.05, 0.05, 0.005, 0.8));
  },
  /** Aktionspunkte gewonnen: magisches Aufsteigen */
  ap(o: Out) {
    tone(o, 'sine', 300, 0, 0.18, 0.05, 0.6, undefined, 1200);
    [79, 83, 86].forEach((m, i) => tone(o, 'triangle', midiHz(m), 0.15 + i * 0.08, 0.08, 0.005, 0.6));
  },
  /** Kauf im Markt */
  buy(o: Out) {
    SFX.coins(o, 4);
    tone(o, 'triangle', midiHz(84), 0.2, 0.1, 0.005, 0.4);
  },
  /** Schmiede: Hammer auf Amboss */
  anvil(o: Out, times = 2) {
    for (let i = 0; i < times; i++) {
      metal(o, i * 0.28, 520, 0.35, 0.9, [1, 2.4, 3.9, 5.8, 7.6]);
      burst(o, i * 0.28, 0.05, 0.4, 'highpass', 2500);
    }
  },
};

function brass(o: Out, m: number, at: number, dur: number, peak = 1) {
  const f = o.c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(600, o.t + at);
  f.frequency.linearRampToValueAtTime(2600, o.t + at + 0.06);
  f.frequency.exponentialRampToValueAtTime(900, o.t + at + dur);
  f.Q.value = 2;
  f.connect(o.out);
  for (const det of [-6, 6]) {
    const osc = o.c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = midiHz(m);
    osc.detune.value = det;
    const g = o.c.createGain();
    g.gain.setValueAtTime(0.0001, o.t + at);
    g.gain.linearRampToValueAtTime(0.09 * peak, o.t + at + 0.03);
    g.gain.setValueAtTime(0.08 * peak, o.t + at + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, o.t + at + dur + 0.15);
    osc.connect(g).connect(f);
    osc.start(o.t + at);
    osc.stop(o.t + at + dur + 0.2);
  }
}

export type SfxName = keyof typeof SFX;

/** Effekt sofort abspielen (still, wenn Effekte aus, Ton noch nicht freigeschaltet oder in Tests) */
export function sfx<K extends SfxName>(name: K, ...args: Parameters<(typeof SFX)[K]> extends [Out, ...infer R] ? R : never) {
  const out = fxOut();
  const c = audioCtx();
  if (!out || !c) return;
  (SFX[name] as (o: Out, ...a: unknown[]) => void)({ c, out, t: c.currentTime + 0.01 }, ...args);
}

/** Offline rendern (Pegel-Prüfung) */
export async function renderSfx<K extends SfxName>(name: K, seconds = 2.5, sampleRate = 22050, ...args: Parameters<(typeof SFX)[K]> extends [Out, ...infer R] ? R : never): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
  (SFX[name] as (o: Out, ...a: unknown[]) => void)({ c, out: c.destination, t: 0.01 }, ...args);
  return c.startRendering();
}
