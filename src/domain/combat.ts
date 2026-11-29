// Kampfwerte und Kampfsimulation auf der Weltkarte. Stärke kommt aus Heldenstufe und Ausrüstung –
// Schaden am Boss entsteht nur im direkten Kampf (Belagerung über mehrere Tage).
import { ARMOR_SETS, parseArmorId, statClass, type ArmorClass, type ArmorSlot } from './armor';
import type { Rarity, SlotId } from './equipment';
import { WEAPON_WINDOWS, weaponById, weaponStats } from './weapons';
import { forgeFactor } from './forge';
import { REGIONS, regionIndex, type NodeType } from './world';
import { kitFor, skillById, talentPoints, talentStatBonus, typicalBonus, typicalBuild, type KeystoneId, type Kit, type SkillId, type TalentClassId } from './talents';

export interface Stats {
  atk: number;
  def: number;
  hp: number;
  /** Talente: Krits, Ausweichen, Lebensraub, Fähigkeiten (fehlt = ohne Talente) */
  kit?: Kit;
}

/**
 * Grundwerte wachsen langsam mit der Stufe (Stufe 72 ≈ früher Stufe 24) – die echte Stärke kommt aus Talentbaum,
 * Fähigkeiten und Ausrüstung.
 */
export const STAT_PER_LEVEL = 0.32;
export const statLevel = (level: number) => 1 + (Math.max(1, level) - 1) * STAT_PER_LEVEL;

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
export function heroStats(heroLevel: number, loadout: Partial<Record<SlotId, string | null>>, worn: (id: string) => Rarity | null, levels: (id: string) => number = () => 0): Stats {
  const level = statLevel(heroLevel);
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

/** Referenz-Held einer Region: Mindeststufe + 1, die dort übliche Ausrüstung und ein typisch verteilter Talentbaum (nur Werte, ohne Fähigkeiten) */
export function referenceHero(regionIdx: number): Stats {
  const r = REGIONS[Math.max(0, Math.min(REGIONS.length - 1, regionIdx))]!;
  const cls: ArmorClass = regionIdx < 3 ? 'stoff' : regionIdx < 6 ? 'leder' : regionIdx < 9 ? 'schwer' : 'boss';
  // übliche Bewaffnung: Einhandwaffe + Schild der unteren Stufe des Beutefensters
  const q = WEAPON_WINDOWS[Math.max(0, Math.min(WEAPON_WINDOWS.length - 1, regionIdx))]![0];
  const level = statLevel(r.minLevel + 1);
  const t = typicalBonus(talentPoints(r.minLevel + 1));
  const armor = (Object.keys(SLOT_WEIGHT) as ArmorSlot[]).reduce((a, s) => a + ARMOR_DEF[cls] * SLOT_WEIGHT[s], 0);
  return {
    atk: Math.round((6 + 1.6 * level + (5 + 2.2 * q)) * (1 + t.atk)),
    def: Math.round((0.6 * level + armor + (4 + 1.3 * q)) * (1 + t.def)),
    hp: Math.round((60 + 10 * level + 2 * armor) * (1 + t.hp)),
  };
}

/** Referenz-Held mit dem typischen Ausbau einer Klasse samt Fähigkeiten (Balancing, Tests, Vorschau). `k` skaliert die Grundwerte. */
export function referenceBuild(regionIdx: number, cls: TalentClassId, k = 1): Stats {
  const r = REGIONS[Math.max(0, Math.min(REGIONS.length - 1, regionIdx))]!;
  const level = r.minLevel + 1;
  const ref = referenceHero(regionIdx);
  const t = typicalBonus(talentPoints(level));
  const b = typicalBuild(cls, level);
  const own = talentStatBonus(b.talents);
  return {
    atk: Math.round((ref.atk / (1 + t.atk)) * (1 + own.atk) * k),
    def: Math.round((ref.def / (1 + t.def)) * (1 + own.def) * k),
    hp: Math.round((ref.hp / (1 + t.hp)) * (1 + own.hp) * k),
    kit: kitFor(b.talents, b.skills),
  };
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
  const edge = skillEdge(REGIONS[regionIndex(regionId)]!.minLevel + 1);
  return { name, kind, def, hp: Math.round(perRound * rounds * edge.hp), atk: Math.round((hurt * ref.hp + 0.5 * ref.def) * edge.atk) };
}

/**
 * Vorsprung, den Fähigkeiten und Schlusssteine einem Helden typischerweise geben – Gegner wachsen mit, damit der Baum
 * gebraucht wird, statt alles zu überrollen. Wächst mit der Stufe (mehr Punkte, mehr Fähigkeiten, Schlussstein).
 */
export const SKILL_EDGE = { hp0: 1, hpPerLevel: 0.034, atk0: 1, atkPerLevel: 0.011 };
export function skillEdge(level: number): { hp: number; atk: number } {
  const l = Math.max(1, level) - 1;
  return { hp: SKILL_EDGE.hp0 + SKILL_EDGE.hpPerLevel * l, atk: SKILL_EDGE.atk0 + SKILL_EDGE.atkPerLevel * l };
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
  /** kritischer Treffer des Helden */
  crit?: boolean;
  /** ausgelöste Fähigkeit (Name) */
  skill?: string;
  /** Heilung des Helden */
  heal?: number;
  /** Gegner-Angriff: ausgewichen / Gegner betäubt / zurückgeworfener Schaden */
  dodged?: boolean;
  stun?: boolean;
  reflect?: number;
  /** Nebenquelle: Gift/Seelenfeuer oder Begleiter */
  kind?: 'dot' | 'pet';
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

export const MAX_ROUNDS = { gegner: 20, elite: 20, boss: 6 } as const;
/** Tagesform je Kampf (Held und Gegner): ±15 % – macht Kämpfe knapp unter dem Soll gewinnbar statt aussichtslos */
export const FORM_SPREAD = 0.15;
/** Kritischer Treffer: Chance und Faktor */
export const CRIT = { chance: 0.1, factor: 1.5 } as const;
/** Ein Belagerungsangriff nimmt höchstens diesen Anteil der Boss-Lebenspunkte – ein Boss braucht mindestens 4 Tage. */
export const SIEGE_CAP = 0.25;

/** Aktive Fähigkeiten: erste Runde (0 = Eröffnung) und Abklingzeit in Runden; ohne `every` nur einmal */
export const SKILL_TIMING: Partial<Record<SkillId, { first: number; every?: number }>> = {
  wuchtschlag: { first: 2, every: 3 },
  wirbelwind: { first: 3, every: 4 },
  schildschlag: { first: 2, every: 3 },
  feuerball: { first: 2, every: 3 },
  frostnova: { first: 1, every: 4 },
  meteor: { first: 0 },
  lebensentzug: { first: 2, every: 3 },
  hinterhalt: { first: 0 },
  mehrfachschuss: { first: 0, every: 4 },
  'gezielter-schuss': { first: 2, every: 3 },
};

interface Hit {
  mul: number;
  pierce?: boolean;
  forceCrit?: boolean;
  drain?: number;
}

const ACTION: Partial<Record<SkillId, { hits: Hit[]; stun?: boolean }>> = {
  wuchtschlag: { hits: [{ mul: 2 }] },
  wirbelwind: { hits: [{ mul: 0.8 }, { mul: 0.8 }, { mul: 0.8 }] },
  schildschlag: { hits: [{ mul: 1.4 }], stun: true },
  feuerball: { hits: [{ mul: 1.7, pierce: true }] },
  frostnova: { hits: [{ mul: 0.8, pierce: true }], stun: true },
  meteor: { hits: [{ mul: 2.2, pierce: true }] },
  lebensentzug: { hits: [{ mul: 1.3, drain: 1 }] },
  hinterhalt: { hits: [{ mul: 2.5, forceCrit: true }] },
  mehrfachschuss: { hits: [{ mul: 0.7 }, { mul: 0.7 }, { mul: 0.7 }] },
  'gezielter-schuss': { hits: [{ mul: 2.2, forceCrit: true }] },
};

/**
 * Runde für Runde: Held schlägt zuerst, ±15 % Streuung, Tagesform beider Seiten. Gegner/Elite: Sieg, wenn er fällt,
 * sonst Rückzug. Boss: Belagerung – `foeHp` ist das aktuelle Restleben; Schaden pro Angriff höchstens SIEGE_CAP × Max-LP.
 * Talente (`hero.kit`): Krits, Ausweichen, Lebensraub, Schlusssteine und ausgerüstete Fähigkeiten.
 */
export function simulateFight(hero: Stats, foe: Foe, seed: string, opts: { kampfgeist?: boolean; foeHp?: number } = {}): FightResult {
  const r = rng(seed);
  const kit = hero.kit;
  const has = (id: SkillId) => !!kit?.skills.includes(id);
  const ks = (id: KeystoneId) => !!kit?.keystones.includes(id);
  const form = 1 - FORM_SPREAD + 2 * FORM_SPREAD * r();
  const foeForm = 1 - FORM_SPREAD + 2 * FORM_SPREAD * r();
  const atk = hero.atk * (opts.kampfgeist ? 1 + KAMPFGEIST : 1) * form * (has('kriegsschrei') ? 1.1 : 1);
  const fAtk = foe.atk * foeForm * (has('kriegsschrei') ? 0.8 : 1) * (has('fluch') ? 0.9 : 1);
  const fDef = foe.def * (has('fluch') ? 0.7 : 1) * (has('falle') ? 0.85 : 1);
  const skillMul = 1 + (kit?.skill ?? 0);
  const critChance = CRIT.chance + (kit?.crit ?? 0);
  const critFactor = CRIT.factor + (kit?.critDmg ?? 0);
  const dodge = Math.min(0.5, (kit?.dodge ?? 0) + (has('schattenschritt') ? 0.1 : 0));
  const leech = kit?.leech ?? 0;
  const start = opts.foeHp ?? foe.hp;
  const cap = foe.kind === 'boss' ? Math.ceil(foe.hp * SIEGE_CAP) : Infinity;
  const maxHp = hero.hp;
  let hHp = hero.hp;
  let fHp = start;
  let dealt = 0;
  let shield = has('goettlicher-schild') ? Math.round(maxHp * 0.3) : 0;
  let poison = 0;
  let lightUsed = false;
  let standUsed = false;
  let foeAttacks = 0;
  const next = new Map<SkillId, number>();
  for (const id of kit?.skills ?? []) {
    const t = SKILL_TIMING[id];
    if (t) next.set(id, t.first);
  }
  const blows: Blow[] = [];
  const over = () => fHp <= 0 || dealt >= cap;
  const deal = (n: number) => {
    const dd = Math.max(0, Math.min(Math.round(n), fHp, cap - dealt));
    fHp -= dd;
    dealt += dd;
    return dd;
  };
  const heal = (n: number) => {
    const before = hHp;
    hHp = Math.min(maxHp, hHp + Math.round(n));
    return hHp - before;
  };
  for (let round = 0; round < MAX_ROUNDS[foe.kind] && hHp > 0 && !over(); round++) {
    // Aktion des Helden: bereite Fähigkeit in Ausrüstungsreihenfolge, sonst normaler Angriff
    const ready = (kit?.skills ?? []).find((id) => ACTION[id] && (next.get(id) ?? Infinity) <= round);
    let stunned = has('falle') && round === 0;
    let hits: Hit[] = [{ mul: 1 }];
    let label: string | undefined;
    if (ready) {
      const t = SKILL_TIMING[ready]!;
      next.set(ready, t.every ? round + t.every : Infinity);
      hits = ACTION[ready]!.hits;
      if (ACTION[ready]!.stun) stunned = true;
      label = skillById(ready)!.name;
    }
    for (let i = 0; i < hits.length && !over(); i++) {
      const h = hits[i]!;
      const base = h.pierce ? atk : heroHit(atk, fDef);
      const mark = ks('todesmal') && fHp < foe.hp * 0.3;
      const crit = !!h.forceCrit || mark || r() < critChance;
      const factor = h.forceCrit ? 1 + (kit?.critDmg ?? 0) : crit ? critFactor : 1;
      const dd = deal(Math.max(1, base * h.mul * (ready ? skillMul : 1) * (0.85 + 0.3 * r()) * factor));
      if (has('giftklinge')) poison = Math.min(3, poison + 1);
      const healed = heal(dd * leech + dd * (h.drain ?? 0));
      blows.push({ by: 'hero', dmg: dd, heroHp: hHp, foeHp: fHp, ...(crit ? { crit } : {}), ...(label && i === 0 ? { skill: label } : {}), ...(healed > 0 ? { heal: healed } : {}) });
    }
    if (over()) break;
    if (ks('tierbegleiter')) {
      const dd = deal(Math.max(1, heroHit(atk * 0.4, fDef) * (0.85 + 0.3 * r())));
      blows.push({ by: 'hero', dmg: dd, heroHp: hHp, foeHp: fHp, kind: 'pet', skill: 'Wolf' });
      if (over()) break;
    }
    // Dauerschaden: Gift und Seelenfeuer
    const dot = (poison ? poison * 0.3 * atk : 0) + (has('seelenfeuer') ? 0.4 * atk : 0);
    if (dot > 0) {
      const dd = deal(dot * skillMul);
      const healed = has('seelenfeuer') ? heal(0.4 * atk * skillMul * 0.5) : 0;
      blows.push({ by: 'hero', dmg: dd, heroHp: hHp, foeHp: fHp, kind: 'dot', skill: has('seelenfeuer') ? 'Seelenfeuer' : 'Gift', ...(healed > 0 ? { heal: healed } : {}) });
      if (over()) break;
    }
    // Gegner
    if (stunned) {
      blows.push({ by: 'foe', dmg: 0, stun: true, heroHp: hHp, foeHp: fHp });
      continue;
    }
    foeAttacks++;
    if ((has('schattenschritt') && foeAttacks % 3 === 0) || r() < dodge) {
      blows.push({ by: 'foe', dmg: 0, dodged: true, heroHp: hHp, foeHp: fHp });
      continue;
    }
    let e = Math.max(1, Math.round(Math.max(fAtk * 0.2, fAtk - 0.5 * hero.def) * (0.85 + 0.3 * r())));
    const absorbed = Math.min(shield, e);
    shield -= absorbed;
    const taken = e - absorbed;
    let label2: string | undefined = absorbed > 0 ? 'Göttlicher Schild' : undefined;
    if (hHp - taken <= 0 && ks('unbeugsam') && !standUsed) {
      standUsed = true;
      e = hHp - 1 + absorbed;
      hHp = 1;
      label2 = 'Unbeugsam';
    } else hHp = Math.max(0, hHp - taken);
    const reflect = ks('vergeltung') && taken > 0 ? deal(taken * 0.25) : 0;
    blows.push({ by: 'foe', dmg: e, heroHp: hHp, foeHp: fHp, ...(label2 ? { skill: label2 } : {}), ...(reflect > 0 ? { reflect } : {}) });
    if (has('heiliges-licht') && !lightUsed && hHp > 0 && hHp < maxHp * 0.4) {
      lightUsed = true;
      const healed = heal(maxHp * 0.35);
      const dd = deal(atk * 0.8 * skillMul);
      blows.push({ by: 'hero', dmg: dd, heal: healed, skill: 'Heiliges Licht', heroHp: hHp, foeHp: fHp });
      if (over()) break;
    }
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
  id: 'kampfgeist' | 'talents' | 'skills' | 'level' | 'weapon' | 'armor' | 'forge' | 'gear' | 'form';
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
export function analyseDefeat(i: { hero: Stats; regionIdx: number; level: number; kampfgeist: boolean; form?: number; noWeapon: boolean; emptyArmorSlots: number; canForge: boolean; freePoints?: number; freeSlots?: number }): FightAnalysis {
  const ref = referenceHero(i.regionIdx);
  const r = REGIONS[Math.max(0, Math.min(REGIONS.length - 1, i.regionIdx))]!;
  const ratio = { atk: i.hero.atk / ref.atk, def: i.hero.def / Math.max(1, ref.def), hp: i.hero.hp / ref.hp };
  const tips: FightTip[] = [];
  if ((i.freePoints ?? 0) > 0) tips.push({ id: 'talents', text: `${i.freePoints} Talentpunkt${i.freePoints === 1 ? '' : 'e'} frei – im Talentbaum lernen (Werte und Fähigkeiten).`, to: '/held?tab=talente' });
  if ((i.freeSlots ?? 0) > 0) tips.push({ id: 'skills', text: `${i.freeSlots} Fähigkeitsplatz${i.freeSlots === 1 ? '' : 'e'} leer – rüste eine gelernte Fähigkeit aus.`, to: '/held?tab=talente' });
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
