// Audio-Grundgerüst: ein AudioContext, getrennte Busse für Effekte und Musik, Begrenzer gegen Übersteuern.
// Alles wird im Browser erzeugt (keine Audiodateien). Start erst nach einer Berührung (Browser-Regel).

export interface AudioConfig {
  /** Soundeffekte an */
  fx: boolean;
  /** Musik an (welches Stück, entscheidet music.ts) */
  music: boolean;
  /** Gesamtlautstärke 0–1 */
  volume: number;
  /** Musik-Lautstärke 0–1 */
  musicVolume: number;
  /** Effekt-Lautstärke 0–1 */
  fxVolume: number;
}
/** Bus-Pegel bei Regler 100 % (Musik bleibt unter den Effekten) */
const MUSIC_MAX = 0.8;
const FX_MAX = 1.25;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let fxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let cfg: AudioConfig = { fx: true, music: false, volume: 0.6, musicVolume: 0.7, fxVolume: 0.8 };
let unlocked = false;
const listeners = new Set<() => void>();

/** In automatisierten Tests stumm (kein Rechenaufwand, keine Wartezeiten) – außer ausdrücklich erlaubt. */
const disabled = () => typeof window === 'undefined' || typeof window.AudioContext === 'undefined' || (navigator.webdriver && !(window as unknown as { __fitcoreAudio?: boolean }).__fitcoreAudio);

export function audioCtx(): AudioContext | null {
  if (disabled()) return null;
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    master = ctx.createGain();
    master.gain.value = cfg.volume;
    fxBus = ctx.createGain();
    musicBus = ctx.createGain();
    musicBus.gain.value = cfg.musicVolume * MUSIC_MAX;
    fxBus.gain.value = cfg.fxVolume * FX_MAX;
    fxBus.connect(master);
    musicBus.connect(master);
    master.connect(limiter).connect(ctx.destination);
  }
  return ctx;
}

export const fxOut = () => (audioCtx() && cfg.fx && unlocked ? fxBus : null);
export const musicOut = () => (audioCtx() ? musicBus : null);
export const audioConfig = () => cfg;
export const isUnlocked = () => unlocked;

export function setAudioConfig(next: AudioConfig) {
  cfg = next;
  if (master && ctx) master.gain.setTargetAtTime(next.volume, ctx.currentTime, 0.05);
  if (musicBus && ctx) musicBus.gain.setTargetAtTime(next.musicVolume * MUSIC_MAX, ctx.currentTime, 0.05);
  if (fxBus && ctx) fxBus.gain.setTargetAtTime(next.fxVolume * FX_MAX, ctx.currentTime, 0.05);
  listeners.forEach((l) => l());
}

export function onAudioChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Erste Berührung schaltet Ton frei; im Hintergrund pausiert alles (spart Akku). */
export function installAudioUnlock() {
  if (disabled()) return () => undefined;
  const unlock = () => {
    const c = audioCtx();
    if (!c) return;
    void c.resume().then(() => {
      if (!unlocked) {
        unlocked = true;
        listeners.forEach((l) => l());
      }
    });
  };
  const vis = () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else if (unlocked) void ctx.resume();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', vis);
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    document.removeEventListener('visibilitychange', vis);
  };
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
/** 2 s weißes Rauschen (einmal erzeugt) */
export function noise(c: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    noiseCache.set(c, b);
  }
  return b;
}

/** Hüllkurve: schnell an, exponentiell aus */
export function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
