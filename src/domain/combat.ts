// Kampfwerte und Kampfsimulation auf der Weltkarte. Stärke kommt aus Heldenstufe und Ausrüstung –
// Schaden am Boss entsteht nur im direkten Kampf (Belagerung über mehrere Tage).
import { ARMOR_SETS, parseArmorId, statClass, type ArmorClass, type ArmorSlot } from './armor';
import type { Rarity, SlotId } from './equipment';
import { WEAPON_WINDOWS, weaponById, weaponStats } from './weapons';
import { forgeFactor } from './forge';
import { REGIONS, regionIndex, type NodeType } from './world';

export interface Stats {
  atk: number;
  def: number;
  hp: number;
}

export const ARMOR_DEF: Record<ArmorClass, number> = { stoff: 2, leder: 4, schwer: 7, boss: 10, kueche: 4 };
export const SLOT_WEIGHT: Record<ArmorSlot, number> = { head: 1, chest: 1.6, hands: 0.8, legs: 1.2, feet: 0.8 };

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Werte eines einzelnen Teils (für Inventar-Anzeige) */
export function itemStats(id: string, rarity: Rarity | null, level = 0): Partial<Stats> {
  const f = forgeFactor(level);
  const a = parseArmorId(id);
  if (a) return { def: round1(ARMOR_DEF[statClass(a.set)] * SLOT_WEIGHT[a.slot] * f) };
  const w = weaponById(id);
  if (!w || !rarity) return {};
  const st = weaponStats(w);
  return { ...(st.atk != null ? { atk: Math.round(st.atk * f) } : {}), ...(st.def != null ? { def: Math.round(st.def * f) } : {}) };
}

/** Heldenwerte aus Stufe und getragener Ausrüstung (`worn` = Item-ID → getragene Seltenheit). */
export function heroStats(level: number, loadout: Partial<Record<SlotId, string | null>>, worn: (id: string) => Rarity | null, levels: (id: string) => number = () => 0): Stats {
  let atk = 6 + 1.6 * level;
  let def = 0.6 * level;
  let armor = 0;
  for (const id of Object.values(loadout)) {
    if (!id) continue;
    const s = itemStats(id, worn(id), levels(id));
    atk += s.atk ?? 0;
    if (parseArmorId(id)) armor += s.def ?? 0;
    else def += s.def ?? 0;
  }
  if (!loadout.main) atk += 2; // Fäuste
  def += armor;
  return { atk: Math.round(atk), def: Math.round(def), hp: Math.round(60 + 10 * level + 2 * armor) };
}

export const power = (s: Stats) => Math.round(s.atk * 2 + s.def * 1.5 + s.hp / 5);

/** Kampfgeist: an Tagen mit Training +15 % Angriff */
export const KAMPFGEIST = 0.15;

// ---------------------------------------------------------------------------
// Gegner
// ---------------------------------------------------------------------------

/** Referenz-Held einer Region: Mindeststufe und die dort übliche Ausrüstung */
export function referenceHero(regionIdx: number): Stats {
  const r = REGIONS[Math.max(0, Math.min(REGIONS.length - 1, regionIdx))]!;
  const cls: ArmorClass = regionIdx < 3 ? 'stoff' : regionIdx < 6 ? 'leder' : regionIdx < 9 ? 'schwer' : 'boss';
  // übliche Bewaffnung: Einhandwaffe + Schild der unteren Stufe des Beutefensters
  const q = WEAPON_WINDOWS[Math.max(0, Math.min(WEAPON_WINDOWS.length - 1, regionIdx))]![0];
  const level = r.minLevel + 1;
  const armor = (Object.keys(SLOT_WEIGHT) as ArmorSlot[]).reduce((a, s) => a + ARMOR_DEF[cls] * SLOT_WEIGHT[s], 0);
  return { atk: Math.round(6 + 1.6 * level + (5 + 2.2 * q)), def: Math.round(0.6 * level + armor + (4 + 1.3 * q)), hp: Math.round(60 + 10 * level + 2 * armor) };
}

export interface Foe extends Stats {
  name: string;
  kind: 'gegner' | 'elite' | 'boss';
}

const heroHit = (atk: number, def: number) => Math.max(atk * 0.25, atk - 0.5 * def);

/** Gegner so bemessen, dass der Referenz-Held einen Trupp in ~3–4 Runden besiegt und dabei ~40 % Leben verliert. */
export function foeFor(regionId: string, type: NodeType, name: string): Foe {
  const ref = referenceHero(regionIndex(regionId));
  const kind = type === 'hauptstadt' ? 'boss' : type === 'elite' ? 'elite' : 'gegner';
  const def = Math.round(ref.def * (kind === 'boss' ? 0.9 : kind === 'elite' ? 0.75 : 0.6));
  const perRound = heroHit(ref.atk, def);
  // Einstiegsregion etwas milder, damit der erste Kampf eines frischen Helden sitzt
  const intro = regionIndex(regionId) === 0;
  const rounds = kind === 'boss' ? 32 : kind === 'elite' ? (intro ? 5.5 : 6.2) : intro ? 3.5 : 4.2;
  const hurt = kind === 'boss' ? 0.15 : kind === 'elite' ? (intro ? 0.16 : 0.19) : intro ? 0.12 : 0.15;
  return { name, kind, def, hp: Math.round(perRound * rounds), atk: Math.round(hurt * ref.hp + 0.5 * ref.def) };
}

export function recommendedPower(regionId: string) {
  return power(referenceHero(regionIndex(regionId)));
}

// ---------------------------------------------------------------------------
// Kampf
// ---------------------------------------------------------------------------

export interface Blow {
  by: 'hero' | 'foe';
  dmg: number;
  /** kritischer Treffer des Helden (×1,5) */
  crit?: boolean;
  heroHp: number;
  foeHp: number;
}

export interface FightResult {
  blows: Blow[];
  won: boolean;
  /** Schaden am Gegner insgesamt */
  dealt: number;
  heroHpEnd: number;
  foeHpStart: number;
  foeHpEnd: number;
  /** Tagesform des Helden (0,85–1,15) */
  form?: number;
}

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export const MAX_ROUNDS = { gegner: 12, elite: 12, boss: 6 } as const;
/** Tagesform je Kampf (Held und Gegner): ±15 % – macht Kämpfe knapp unter dem Soll gewinnbar statt aussichtslos */
export const FORM_SPREAD = 0.15;
/** Kritischer Treffer: Chance und Faktor */
export const CRIT = { chance: 0.1, factor: 1.5 } as const;
/** Ein Belagerungsangriff nimmt höchstens diesen Anteil der Boss-Lebenspunkte – ein Boss braucht mindestens 4 Tage. */
export const SIEGE_CAP = 0.25;

/**
 * Runde für Runde: Held schlägt zuerst, ±10 % Streuung. Gegner/Elite: Sieg, wenn er fällt, sonst Rückzug.
 * Boss: Belagerung – `foeHp` ist das aktuelle Restleben; Schaden pro Angriff höchstens SIEGE_CAP × Max-LP.
 */
export function simulateFight(hero: Stats, foe: Foe, seed: string, opts: { kampfgeist?: boolean; foeHp?: number } = {}): FightResult {
  const r = rng(seed);
  const form = 1 - FORM_SPREAD + 2 * FORM_SPREAD * r();
  const foeForm = 1 - FORM_SPREAD + 2 * FORM_SPREAD * r();
  const atk = hero.atk * (opts.kampfgeist ? 1 + KAMPFGEIST : 1) * form;
  const fAtk = foe.atk * foeForm;
  const start = opts.foeHp ?? foe.hp;
  const cap = foe.kind === 'boss' ? Math.ceil(foe.hp * SIEGE_CAP) : Infinity;
  let hHp = hero.hp;
  let fHp = start;
  let dealt = 0;
  const blows: Blow[] = [];
  for (let round = 0; round < MAX_ROUNDS[foe.kind] && hHp > 0 && fHp > 0 && dealt < cap; round++) {
    const crit = r() < CRIT.chance;
    const d = Math.max(1, Math.round(heroHit(atk, foe.def) * (0.85 + 0.3 * r()) * (crit ? CRIT.factor : 1)));
    const dd = Math.min(d, fHp, cap - dealt);
    fHp -= dd;
    dealt += dd;
    blows.push({ by: 'hero', dmg: dd, heroHp: hHp, foeHp: fHp, ...(crit ? { crit } : {}) });
    if (fHp <= 0 || dealt >= cap) break;
    const e = Math.max(1, Math.round(Math.max(fAtk * 0.2, fAtk - 0.5 * hero.def) * (0.85 + 0.3 * r())));
    hHp = Math.max(0, hHp - e);
    blows.push({ by: 'foe', dmg: e, heroHp: hHp, foeHp: fHp });
  }
  return { blows, won: fHp <= 0, dealt, heroHpEnd: hHp, foeHpStart: start, foeHpEnd: fHp, form: Math.round(form * 100) / 100 };
}

/** Grobe Siegchance über 60 Würfe (für die Anzeige vor dem Kampf) */
export function winChance(hero: Stats, foe: Foe, kampfgeist = false): number {
  let wins = 0;
  for (let i = 0; i < 60; i++) if (simulateFight(hero, foe, `p${i}`, { kampfgeist }).won) wins++;
  return wins / 60;
}

// ---------------------------------------------------------------------------
// Boss-Etappen und Kampf-Analyse
// ---------------------------------------------------------------------------

/** Etappen einer Belagerung (Rest-LP-Anteil): beim Unterschreiten gibt es eine Etappen-Belohnung */
export const BOSS_STAGES = [
  { at: 0.75, name: 'Die Mauern wanken' },
  { at: 0.4, name: 'Der Boss ist angeschlagen' },
] as const;

/** Welche Etappen ein Angriff erreicht hat (Rest-LP vorher → nachher, jeweils Anteil 0–1) */
export function stagesCrossed(before: number, after: number): (typeof BOSS_STAGES)[number][] {
  return BOSS_STAGES.filter((s) => before > s.at && after <= s.at);
}

export interface FightTip {
  id: 'kampfgeist' | 'level' | 'weapon' | 'armor' | 'forge' | 'gear' | 'form';
  text: string;
  /** wohin der Tipp führt */
  to?: string;
}

export interface FightAnalysis {
  /** Werte des Helden im Verhältnis zum Soll der Region (1 = genau passend) */
  ratio: { atk: number; def: number; hp: number };
  /** empfohlene Werte (Referenz-Held der Region) */
  recommended: Stats;
  tips: FightTip[];
}

/**
 * Woran lag es? Vergleich mit dem Referenz-Helden der Region und konkrete nächste Schritte – vor allem echtes Training
 * (Kampfgeist, EP für Stufen) und Ausrüstung.
 */
export function analyseDefeat(i: { hero: Stats; regionIdx: number; level: number; kampfgeist: boolean; form?: number; noWeapon: boolean; emptyArmorSlots: number; canForge: boolean }): FightAnalysis {
  const ref = referenceHero(i.regionIdx);
  const r = REGIONS[Math.max(0, Math.min(REGIONS.length - 1, i.regionIdx))]!;
  const ratio = { atk: i.hero.atk / ref.atk, def: i.hero.def / Math.max(1, ref.def), hp: i.hero.hp / ref.hp };
  const tips: FightTip[] = [];
  if (!i.kampfgeist) tips.push({ id: 'kampfgeist', text: `Heute trainieren: Kampfgeist gibt +${Math.round(KAMPFGEIST * 100)} % Angriff für alle Kämpfe des Tages.`, to: '/training' });
  const wantLevel = r.minLevel + 1;
  if (i.level < wantLevel) tips.push({ id: 'level', text: `Empfohlen ist Stufe ${wantLevel} (du: ${i.level}). Stufen steigen mit EP – Training, Protokoll, Schritte, Obst und Trinkziel.`, to: '/held?tab=held' });
  if (i.noWeapon) tips.push({ id: 'weapon', text: 'Du kämpfst mit bloßen Fäusten – rüste eine Waffe aus.', to: '/held?tab=inventar' });
  else if (ratio.atk < 0.95) tips.push({ id: 'weapon', text: `Angriff ${Math.round(ratio.atk * 100)} % des Solls: bessere Waffe im Markt oder als Beute.`, to: '/held?tab=markt' });
  if (i.emptyArmorSlots > 0) tips.push({ id: 'armor', text: `${i.emptyArmorSlots} Rüstungsplatz${i.emptyArmorSlots === 1 ? '' : 'e'} leer – jedes Teil bringt Verteidigung und Leben.`, to: '/held?tab=inventar' });
  else if (ratio.def < 0.95 || ratio.hp < 0.95) tips.push({ id: 'gear', text: `Verteidigung ${Math.round(ratio.def * 100)} %, Leben ${Math.round(ratio.hp * 100)} % des Solls: stärkeres Rüstungs-Set im Markt.`, to: '/held?tab=markt' });
  if (i.canForge) tips.push({ id: 'forge', text: 'Du hast Material: verbessere Waffe oder Rüstung in der Schmiede (+1 bis +3).', to: '/held?tab=inventar' });
  if (i.form != null && i.form < 0.93) tips.push({ id: 'form', text: 'Schwache Tagesform in diesem Kampf – mit etwas Glück klappt es beim nächsten Mal.' });
  return { ratio, recommended: ref, tips: tips.slice(0, 4) };
}

export { ARMOR_SETS };
