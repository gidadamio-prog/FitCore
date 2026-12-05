// Kampfwerte und Kampfsimulation auf der Weltkarte. Stärke kommt aus Heldenstufe und Ausrüstung –
// Schaden am Boss entsteht nur im direkten Kampf (Belagerung über mehrere Tage).
import { armorFixed, parseArmorId, type ArmorClass, type ArmorSet, type ArmorSlot } from './armor';
import type { Rarity, SlotId } from './equipment';
import { WEAPON_WINDOWS, weaponById, weaponInterval, weaponStats } from './weapons';
import { typicalAffixes } from './affixes';
import { forgeFactor } from './forge';
import { REGIONS, regionIndex, type NodeType } from './world';
import { BASE_INTERVAL, MOD_LABEL, kitFor, skillById, skillRankMul, talentPoints, talentStatBonus, typicalBonus, typicalBuild, type KeystoneId, type Kit, type Mods, type SkillId, type TalentClassId } from './talents';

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


/** Feste Werte eines einzelnen Teils (je Schmiedestufe +6 %): Rüstung Verteidigung + Klassenwert (Stoff Magieresistenz, Leder Ausweichen, sonst Leben); Waffe Schaden + Art-Eigenschaft (+ Tempo); Schild Verteidigung + Blockchance; Foliant Fähigkeitsschaden + Magieresistenz */
export function itemStats(id: string, rarity: Rarity | null, level = 0): Partial<Stats> & { mods?: Mods } {
  const f = forgeFactor(level);
  const a = parseArmorId(id);
  if (a) {
    const { def, hp, mods } = armorFixed(a.set, SLOT_WEIGHT[a.slot], f);
    return { def, ...(hp != null ? { hp } : {}), ...(mods ? { mods } : {}) };
  }
  const w = weaponById(id);
  if (!w || !rarity) return {};
  const st = weaponStats(w);
  // Art-Eigenschaft wächst mit der Schmiede, der Zweihand-Bonus ist fest
  const all: Mods = {};
  for (const [k, v] of Object.entries(st.mods ?? {})) all[k as keyof Mods] = Math.round(v * f * 10000) / 10000;
  for (const [k, v] of Object.entries(st.bonus ?? {})) all[k as keyof Mods] = Math.round(((all[k as keyof Mods] ?? 0) + v) * 10000) / 10000;
  const mods = Object.keys(all).length ? all : undefined;
  return {
    ...(st.atk != null ? { atk: Math.round(st.atk * f) } : {}),
    ...(st.def != null ? { def: Math.round(st.def * f) } : {}),
    ...(mods ? { mods } : {}),
  };
}

/** Feste Werte als Text, z. B. ['Angriff +12', 'Krit-Schaden +11 %', 'Tempo 1,4 s'] */
export function itemFixedText(id: string, rarity: Rarity | null = 'common', level = 0): string[] {
  const st = itemStats(id, rarity ?? 'common', level);
  const out: string[] = [];
  if (st.atk != null) out.push(`Angriff +${st.atk}`);
  if (st.def != null) out.push(`Verteidigung +${st.def}`);
  if (st.hp != null) out.push(`Leben +${st.hp}`);
  const w = weaponById(id);
  const bonus = w ? weaponStats(w).bonus ?? {} : {};
  const pctText = (v: number) => (Math.round(v * 1000) / 10).toLocaleString('de-DE');
  for (const [k, v] of Object.entries(st.mods ?? {})) {
    const own = v - (bonus[k as keyof typeof bonus] ?? 0);
    if (own > 0.00001) out.push(`${MOD_LABEL[k as keyof Mods]} +${pctText(own)} %`);
  }
  if (w && w.slot === 'main') out.push(`Tempo ${weaponInterval(w).toLocaleString('de-DE')} s`);
  for (const [k, v] of Object.entries(bonus)) if (v) out.push(`Zweihand: ${MOD_LABEL[k as keyof Mods]} +${pctText(v)} %`);
  return out;
}

/** Heldenwerte aus Stufe und getragener Ausrüstung (`worn` = Item-ID → getragene Seltenheit); `mods` = feste Zusatzwerte der Teile */
export function heroStats(heroLevel: number, loadout: Partial<Record<SlotId, string | null>>, worn: (id: string) => Rarity | null, levels: (id: string) => number = () => 0): Stats & { mods: Mods } {
  const level = statLevel(heroLevel);
  let atk = 6 + 1.6 * level;
  let def = 0.6 * level;
  let hp = HERO_HP.base + HERO_HP.perLevel * level;
  const mods: Mods = {};
  for (const id of Object.values(loadout)) {
    if (!id) continue;
    const s = itemStats(id, worn(id), levels(id));
    atk += s.atk ?? 0;
    def += s.def ?? 0;
    hp += s.hp ?? 0;
    for (const [k, v] of Object.entries(s.mods ?? {})) mods[k as keyof Mods] = (mods[k as keyof Mods] ?? 0) + (v ?? 0);
  }
  if (!loadout.main) atk += 2; // Fäuste
  return { atk: Math.round(atk), def: Math.round(def), hp: Math.round(hp), mods };
}

/** Grundleben des Helden */
export const HERO_HP = { base: 80, perLevel: 10 } as const;

export const power = (s: Stats) => Math.round(s.atk * 2 + s.def * 1.5 + s.hp / 5);

/** Kampfgeist: an Tagen mit Training +15 % Angriff */
export const KAMPFGEIST = 0.15;

// ---------------------------------------------------------------------------
// Gegner
// ---------------------------------------------------------------------------

/** Güte der üblichen Ausrüstung einer Region (0–3, für variable Eigenschaften) */
const refTier = (regionIdx: number) => (regionIdx < 3 ? 0 : regionIdx < 6 ? 1 : regionIdx < 9 ? 2 : 3);
/** Übliche Rüstung je Region: untere Kante des Beutefensters (Güte auf der gemeinsamen Skala) und Klasse */
const REF_GRADE = [1, 2, 3, 5, 7, 9, 11, 13, 15, 16, 18, 20];
const refArmorClass = (regionIdx: number): ArmorClass => (regionIdx < 4 ? 'stoff' : regionIdx < 8 ? 'leder' : 'schwer');

/** Übliche Ausrüstung einer Region: feste Werte (Schwert + Schild + 5 Rüstungsteile) */
function refGear(regionIdx: number): { atk: number; def: number; hp: number; mods: Mods } {
  const ri = Math.max(0, Math.min(REGIONS.length - 1, regionIdx));
  const q = WEAPON_WINDOWS[ri]![0];
  const cls = refArmorClass(ri);
  const g = REF_GRADE[ri]!;
  const fake = { idx: -1, prefix: '', name: '', cls, tier: cls === 'stoff' ? g : cls === 'leder' ? g - 7 : g - 14, head: '', chest: '', hands: '', legs: '', feet: '' } as ArmorSet;
  let def = 4 + 1.3 * q;
  let hp = 0;
  const mods: Mods = { critDmg: 0.08 + 0.015 * q, block: 0.08 + 0.008 * q };
  for (const w of Object.values(SLOT_WEIGHT)) {
    const a = armorFixed(fake, w);
    def += a.def;
    hp += a.hp ?? 0;
    for (const [k, v] of Object.entries(a.mods ?? {})) mods[k as keyof Mods] = (mods[k as keyof Mods] ?? 0) + (v ?? 0);
  }
  return { atk: 8 + 1.6 * q, def, hp, mods };
}

/**
 * Referenz-Held einer Region: Mindeststufe + 1, die dort übliche Ausrüstung (mit typischen variablen Eigenschaften) und
 * ein typisch verteilter Talentbaum (nur Werte, ohne Fähigkeiten).
 */
export function referenceHero(regionIdx: number): Stats {
  const r = REGIONS[Math.max(0, Math.min(REGIONS.length - 1, regionIdx))]!;
  const level = statLevel(r.minLevel + 1);
  const t = typicalBonus(talentPoints(r.minLevel + 1));
  const aff = typicalAffixes(refTier(regionIdx));
  const gear = refGear(regionIdx);
  return {
    atk: Math.round((6 + 1.6 * level + gear.atk) * (1 + t.atk + (aff.atk ?? 0))),
    def: Math.round((0.6 * level + gear.def) * (1 + t.def)),
    hp: Math.round((HERO_HP.base + HERO_HP.perLevel * level + gear.hp) * (1 + t.hp + (aff.hp ?? 0))),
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
  const aff = typicalAffixes(refTier(regionIdx));
  const gear = refGear(regionIdx).mods;
  const extra: Mods = { ...aff };
  for (const [key, v] of Object.entries(gear)) extra[key as keyof Mods] = (extra[key as keyof Mods] ?? 0) + (v ?? 0);
  return {
    atk: Math.round((ref.atk / (1 + t.atk + (aff.atk ?? 0))) * (1 + own.atk + (aff.atk ?? 0)) * k),
    def: Math.round((ref.def / (1 + t.def)) * (1 + own.def) * k),
    hp: Math.round((ref.hp / (1 + t.hp + (aff.hp ?? 0))) * (1 + own.hp + (aff.hp ?? 0)) * k),
    kit: kitFor(b.talents, b.skills, extra, 1.4),
  };
}

export interface Foe extends Stats {
  name: string;
  kind: 'gegner' | 'elite' | 'boss';
  /** Magieresistenz 0–0,75 */
  res: number;
  /** Sekunden zwischen zwei Angriffen */
  interval: number;
  /** Schadensart der Angriffe */
  type: 'phys' | 'magie';
}

/** Zauberkundige schlagen magisch zu und halten Magie gut aus; Tiere und Trolle kaum */
const MAGIC_FOE = /magier|priester|schaman|geist|kultist|hexe|zauber|druid/i;
const BEAST_FOE = /wolf|wölfe|hund|troll|löwe|echse|skorpion|klauen|falken|rudel/i;
export function foeTraits(name: string, kind: Foe['kind']): Pick<Foe, 'res' | 'interval' | 'type'> {
  const magic = MAGIC_FOE.test(name);
  const res = magic ? 0.45 : BEAST_FOE.test(name) ? 0.1 : kind === 'boss' ? 0.35 : 0.3;
  return { res, type: magic ? 'magie' : 'phys', interval: kind === 'boss' ? 1.8 : kind === 'elite' ? 1.6 : 1.5 };
}

/** Gegner so bemessen, dass der Referenz-Held einen Trupp in ~4 Treffern besiegt und dabei ~40 % Leben verliert. */
export function foeFor(regionId: string, type: NodeType, name: string): Foe {
  const ref = referenceHero(regionIndex(regionId));
  const kind = type === 'hauptstadt' ? 'boss' : type === 'elite' ? 'elite' : 'gegner';
  const def = Math.round(ref.def * (kind === 'boss' ? 0.9 : kind === 'elite' ? 0.75 : 0.6));
  const perHit = Math.max(ref.atk * 0.25, ref.atk - 0.5 * def);
  // Einstiegsregion etwas milder, damit der erste Kampf eines frischen Helden sitzt
  const intro = regionIndex(regionId) === 0;
  const hits = kind === 'boss' ? 32 : kind === 'elite' ? (intro ? 5.5 : 6.2) : intro ? 3.5 : 4.2;
  const hurt = kind === 'boss' ? 0.15 : kind === 'elite' ? (intro ? 0.16 : 0.19) : intro ? 0.12 : 0.15;
  const edge = skillEdge(REGIONS[regionIndex(regionId)]!.minLevel + 1);
  const traits = foeTraits(name, kind);
  // Magier treffen ohne Rüstungsabzug – dafür etwas schwächer
  const atk = (hurt * ref.hp + 0.5 * ref.def) * edge.atk * (traits.type === 'magie' ? 0.85 : 1);
  return { name, kind, def, hp: Math.round(perHit * hits * edge.hp), atk: Math.round(atk), ...traits };
}

/**
 * Vorsprung, den Fähigkeiten und Schlusssteine einem Helden typischerweise geben – Gegner wachsen mit, damit der Baum
 * gebraucht wird, statt alles zu überrollen. Wächst mit der Stufe (mehr Punkte, mehr Fähigkeiten, Schlussstein).
 */
export const SKILL_EDGE = {
  /** Stützstellen [Stufe, Faktor Gegner-Leben] je Region (Mindeststufe + 1), so bemessen, dass ein typischer Ausbau mit Fähigkeiten eine Elite in ~60 % der Kämpfe schlägt – Sprünge, wo Reaktion (10), Rang 2 (15), 4. Platz (50) und Schlussstein (55) dazukommen */
  hp: [
    [1, 1],
    [2, 1.05],
    [8, 1.54],
    [15, 2.98],
    [21, 3.05],
    [28, 3.37],
    [34, 3.07],
    [41, 3.77],
    [47, 3.61],
    [54, 4.23],
    [60, 5.81],
    [67, 5.53],
    [73, 5.29],
  ] as [number, number][],
  atk0: 1.05,
  atkPerLevel: 0.012,
};
export function skillEdge(level: number): { hp: number; atk: number } {
  const l = Math.max(1, level);
  const k = SKILL_EDGE.hp;
  let hp = k[k.length - 1]![1];
  for (let i = 0; i < k.length - 1; i++) {
    const [a, va] = k[i]!;
    const [b, vb] = k[i + 1]!;
    if (l <= b) {
      hp = l <= a ? va : va + ((vb - va) * (l - a)) / (b - a);
      break;
    }
  }
  return { hp, atk: SKILL_EDGE.atk0 + SKILL_EDGE.atkPerLevel * (l - 1) };
}

export function recommendedPower(regionId: string) {
  return power(referenceHero(regionIndex(regionId)));
}

// ---------------------------------------------------------------------------
// Kampf
// ---------------------------------------------------------------------------

export interface Blow {
  /** Zeitpunkt im Kampf (Sekunden) */
  t: number;
  by: 'hero' | 'foe';
  dmg: number;
  /** kritischer Treffer des Helden */
  crit?: boolean;
  /** Schadensart */
  type?: 'phys' | 'magie';
  /** ausgelöste Fähigkeit (Name) */
  skill?: string;
  /** Reaktion (bedingt ausgelöst) */
  reaction?: boolean;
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
  /** Kampfdauer in Sekunden */
  duration?: number;
  /** ausgerüstete Fähigkeiten mit Abklingzeit und Einsatzzeitpunkten (für die Zeitleiste) */
  skills?: { id: SkillId; name: string; cd: number; casts: number[] }[];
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

/** Kampfzeit in Sekunden: Trupps und Elite bis zum Ende, Belagerung ein Ansturm pro Tag */
export const FIGHT_TIME = { gegner: 60, elite: 60, boss: 22 } as const;
/** Kampftempo: aller Schaden ×0,4 – Kämpfe dauern so 15–20 s, Abklingzeiten und Reaktionen kommen mehrfach zum Zug */
export const PACE = 0.4;
/** Tagesform je Kampf (Held und Gegner): ±15 % */
export const FORM_SPREAD = 0.15;
/** Kritischer Treffer: Chance und Faktor */
export const CRIT = { chance: 0.1, factor: 1.5 } as const;
/** Ein Belagerungsangriff nimmt höchstens diesen Anteil der Boss-Lebenspunkte – ein Boss braucht mindestens 4 Tage. */
export const SIEGE_CAP = 0.25;
/** Sperre für Reaktionen (Sekunden) und Verzögerung des nächsten Waffenangriffs nach einer Fähigkeit */
export const REACTION_LOCK = 1;
export const CAST_DELAY = 0.4;

/** Aktive Fähigkeiten: erster Einsatz und Abklingzeit in Sekunden */
export const SKILL_TIMING: Partial<Record<SkillId, { first: number; cd: number }>> = {
  wuchtschlag: { first: 3, cd: 4.5 },
  wirbelwind: { first: 4.5, cd: 5 },
  schildschlag: { first: 3, cd: 4.5 },
  feuerball: { first: 2.5, cd: 3.5 },
  frostnova: { first: 1.5, cd: 6 },
  meteor: { first: 0.5, cd: 18 },
  lebensentzug: { first: 3, cd: 4.5 },
  hinterhalt: { first: 0.2, cd: 7 },
  mehrfachschuss: { first: 0.3, cd: 4.5 },
  'gezielter-schuss': { first: 3, cd: 4.5 },
};

interface Hit {
  mul: number;
  type: 'phys' | 'magie';
  forceCrit?: boolean;
  drain?: number;
}

const ACTION: Partial<Record<SkillId, { hits: Hit[]; stun?: number }>> = {
  wuchtschlag: { hits: [{ mul: 2, type: 'phys' }] },
  wirbelwind: { hits: [{ mul: 0.9, type: 'phys' }, { mul: 0.9, type: 'phys' }, { mul: 0.9, type: 'phys' }] },
  schildschlag: { hits: [{ mul: 1.8, type: 'phys' }], stun: 1.5 },
  feuerball: { hits: [{ mul: 2.2, type: 'magie' }] },
  frostnova: { hits: [{ mul: 1.2, type: 'magie' }], stun: 1.8 },
  meteor: { hits: [{ mul: 2.8, type: 'magie' }] },
  lebensentzug: { hits: [{ mul: 1.3, type: 'magie', drain: 0.6 }] },
  hinterhalt: { hits: [{ mul: 2.5, type: 'phys', forceCrit: true }] },
  mehrfachschuss: { hits: [{ mul: 0.9, type: 'phys' }, { mul: 0.9, type: 'phys' }, { mul: 0.9, type: 'phys' }] },
  'gezielter-schuss': { hits: [{ mul: 2.2, type: 'phys', forceCrit: true }] },
};

/** Gift: je Stapel 22 % Angriff pro Sekunde, 6 s, höchstens 3 Stapel; Seelenfeuer 16 % pro Sekunde */
export const POISON = { perStack: 0.22, duration: 6, maxStacks: 3 } as const;
export const SOULFIRE = 0.16;

/**
 * Kampf in Sekunden: Der Held schlägt im Takt seiner Waffe (Tempo), Fähigkeiten lösen nach Abklingzeit aus,
 * Reaktionen auf Bedingungen (mit 1 s Sperre), Gift und Seelenfeuer ticken jede Sekunde. Physischer Schaden wird durch
 * Verteidigung gemindert, magischer durch Magieresistenz. Tagesform beider Seiten ±15 %.
 * Gegner/Elite: Sieg, wenn er fällt, sonst Rückzug. Boss: Belagerung – `foeHp` ist das aktuelle Restleben; Schaden pro
 * Angriff höchstens SIEGE_CAP × Max-LP.
 */
export function simulateFight(hero: Stats, foeIn: Foe | (Stats & { name: string; kind: Foe['kind'] }), seed: string, opts: { kampfgeist?: boolean; foeHp?: number; /** Belagerungsgeräte: Schaden ×, Tageslimit, Startschild (Anteil Leben) */ atkMul?: number; capPct?: number; shieldPct?: number } = {}): FightResult {
  const foe: Foe = { ...foeTraits(foeIn.name, foeIn.kind), ...foeIn } as Foe;
  const r = rng(seed);
  const kit = hero.kit;
  const has = (id: SkillId) => !!kit?.skills.includes(id);
  const ks = (id: KeystoneId) => !!kit?.keystones.includes(id);
  const form = 1 - FORM_SPREAD + 2 * FORM_SPREAD * r();
  const foeForm = 1 - FORM_SPREAD + 2 * FORM_SPREAD * r();
  const atk = hero.atk * (opts.kampfgeist ? 1 + KAMPFGEIST : 1) * form * (has('kriegsschrei') ? 1.1 : 1) * (opts.atkMul ?? 1);
  const fAtk = foe.atk * foeForm * (has('kriegsschrei') ? 0.8 : 1) * (has('fluch') ? 0.9 : 1);
  const fDef = foe.def * (has('fluch') ? 0.7 : 1) * (has('falle') ? 0.75 : 1) * (1 - (kit?.pen ?? 0));
  const fRes = foe.res * (has('fluch') ? 0.7 : 1);
  const skillMul = 1 + (kit?.skill ?? 0);
  /** Rang einer Fähigkeit: +20 % ihres Schadens je weiterem Rang */
  const rk = (id: SkillId) => skillRankMul(kit?.ranks?.[id]);
  const critChance = CRIT.chance + (kit?.crit ?? 0);
  const critFactor = CRIT.factor + (kit?.critDmg ?? 0);
  const dodge = Math.min(0.5, (kit?.dodge ?? 0) + (has('schattenschritt') ? 0.1 : 0));
  const leech = kit?.leech ?? 0;
  const hRes = kit?.res ?? 0;
  const baseInterval = kit?.interval ?? BASE_INTERVAL;
  const swing = baseInterval * (1 - (kit?.haste ?? 0));
  const cdMul = 1 - (kit?.cdr ?? 0);
  const start = opts.foeHp ?? foe.hp;
  const cap = foe.kind === 'boss' ? Math.ceil(foe.hp * (opts.capPct ?? SIEGE_CAP)) : Infinity;
  const T = FIGHT_TIME[foe.kind];
  const maxHp = hero.hp;
  let hHp = hero.hp;
  let fHp = start;
  let dealt = 0;
  let shield = (has('goettlicher-schild') ? Math.round(maxHp * 0.4) : 0) + Math.round(maxHp * (opts.shieldPct ?? 0));
  let poison = 0;
  let poisonUntil = 0;
  let lightUsed = false;
  let standUsed = false;
  let foeAttacks = 0;
  let stunUntil = 0;
  const lastReact = new Map<SkillId, number>();
  const blows: Blow[] = [];
  const actives = (kit?.skills ?? []).filter((id) => ACTION[id]);
  const next = new Map<SkillId, number>(actives.map((id) => [id, SKILL_TIMING[id]!.first]));
  const casts = new Map<SkillId, number[]>(actives.map((id) => [id, []]));
  let tAtk = 0.4;
  let tFoe = foe.interval * 0.6 + (has('falle') ? 2 : 0);
  let tTick = 1;
  let tWolf = 0.8;
  let t = 0;
  const round2 = (x: number) => Math.round(x * 100) / 100;
  const over = () => fHp <= 0 || dealt >= cap || hHp <= 0;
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
  const mitigate = (raw: number, type: 'phys' | 'magie' | 'wahr') => (type === 'phys' ? raw * Math.max(0.25, 1 - (0.5 * fDef) / Math.max(1, atk)) : type === 'magie' ? raw * (1 - fRes) : raw);
  const canReact = (id: SkillId) => has(id) && t - (lastReact.get(id) ?? -9) >= REACTION_LOCK;

  /** Ein Treffer des Helden; `from` = auslösende Fähigkeit (null = Waffenangriff) */
  const strike = (h: Hit, from: SkillId | null, label: string | undefined, isReaction = false) => {
    if (over()) return;
    // Göttlicher Schild: solange er hält, +20 % Schaden
    const holy = has('goettlicher-schild') && shield > 0 ? 1.1 : 1;
    const base = (from ? atk * h.mul * skillMul * rk(from) : atk * h.mul * (baseInterval / BASE_INTERVAL)) * holy;
    const mark = ks('todesmal') && fHp < foe.hp * 0.3;
    const crit = !!h.forceCrit || mark || r() < critChance;
    const factor = h.forceCrit ? 1 + (kit?.critDmg ?? 0) : crit ? critFactor : 1;
    const dd = deal(Math.max(1, mitigate(base * PACE * (0.85 + 0.3 * r()) * factor, h.type)));
    const healed = heal(dd * leech + dd * (h.drain ?? 0));
    blows.push({ t: round2(t), by: 'hero', dmg: dd, type: h.type, heroHp: hHp, foeHp: fHp, ...(crit ? { crit } : {}), ...(label ? { skill: label } : {}), ...(isReaction ? { reaction: true } : {}), ...(healed > 0 ? { heal: healed } : {}) });
    // Betäubung durch Waffentreffer (Streitkolben, Kriegshammer …)
    if (!from && (kit?.stun ?? 0) > 0 && t >= stunUntil && r() < kit!.stun) stun(0.8);
    if (has('giftklinge')) {
      poison = Math.min(POISON.maxStacks, poison + 1);
      poisonUntil = t + POISON.duration;
    }
    if (over()) return;
    // Reaktionen (jede mit 1 s Sperre)
    const react = (id: SkillId, hit: Hit) => {
      if (!canReact(id) || over()) return;
      lastReact.set(id, t);
      strike(hit, id, skillById(id)!.name, true);
    };
    if (from && !isReaction && h.type === 'phys') react('nachsetzen', { mul: 1, type: 'phys' });
    if (!isReaction && has('fluch')) react('fluchbrand', { mul: 0.3, type: 'magie' });
    if (crit && h.type === 'magie' && from !== 'kettenblitz') react('kettenblitz', { mul: 1.2, type: 'magie' });
    if (crit && from !== 'doppelschuss') react('doppelschuss', { mul: 0.9, type: 'phys' });
    if (poison >= POISON.maxStacks && t < poisonUntil && canReact('toxische-explosion')) {
      lastReact.set('toxische-explosion', t);
      const rest = poison * POISON.perStack * atk * PACE * skillMul * rk('toxische-explosion') * (1 - fRes / 2) * (poisonUntil - t) * 1.5;
      poison = 0;
      const dd2 = deal(rest);
      blows.push({ t: round2(t), by: 'hero', dmg: dd2, type: 'magie', skill: 'Toxische Explosion', reaction: true, heroHp: hHp, foeHp: fHp });
    }
  };

  const stun = (sec: number) => {
    stunUntil = Math.max(stunUntil, t + sec);
    tFoe = Math.max(tFoe, stunUntil);
    blows.push({ t: round2(t), by: 'foe', dmg: 0, stun: true, heroHp: hHp, foeHp: fHp });
    if (canReact('richturteil')) {
      lastReact.set('richturteil', t);
      strike({ mul: 1.8, type: 'magie' }, 'richturteil', 'Richturteil', true);
    }
  };

  while (!over()) {
    const ready = actives.filter((id) => next.get(id)! !== Infinity);
    const tSkill = ready.length ? Math.min(...ready.map((id) => next.get(id)!)) : Infinity;
    const dotOn = (poison > 0 && t < poisonUntil) || has('seelenfeuer') || has('fluch') || has('falle');
    if (dotOn && tTick <= t) tTick = t + 1;
    t = Math.min(tAtk, tFoe, tSkill, dotOn ? tTick : Infinity, ks('tierbegleiter') ? tWolf : Infinity);
    if (t > T) break;
    if (t === tSkill) {
      const id = ready.find((x) => next.get(x) === tSkill)!;
      const a = ACTION[id]!;
      casts.get(id)!.push(round2(t));
      next.set(id, t + SKILL_TIMING[id]!.cd * cdMul);
      // kurze globale Sperre: nichts zweites im selben Augenblick
      for (const x of actives) if (x !== id && next.get(x)! < t + CAST_DELAY) next.set(x, t + CAST_DELAY);
      tAtk = Math.max(tAtk, t + CAST_DELAY);
      a.hits.forEach((h, i) => strike(h, id, i === 0 ? skillById(id)!.name : undefined));
      if (a.stun && !over()) stun(a.stun);
      continue;
    }
    if (t === tAtk) {
      tAtk = t + swing;
      strike({ mul: 1, type: 'phys' }, null, undefined);
      continue;
    }
    if (ks('tierbegleiter') && t === tWolf) {
      tWolf = t + 1.5;
      const dd = deal(Math.max(1, mitigate(atk * PACE * 0.3 * (0.85 + 0.3 * r()), 'phys')));
      blows.push({ t: round2(t), by: 'hero', dmg: dd, kind: 'pet', skill: 'Wolf', type: 'phys', heroHp: hHp, foeHp: fHp });
      continue;
    }
    if (dotOn && t === tTick) {
      tTick = t + 1;
      // Gift: halbe Magieresistenz
      const pois = poison > 0 && t < poisonUntil ? poison * POISON.perStack * atk * PACE * skillMul * (1 - fRes / 2) : 0;
      if (t >= poisonUntil) poison = 0;
      const soul = (has('seelenfeuer') ? mitigate(SOULFIRE * atk * PACE * skillMul * rk('seelenfeuer'), 'magie') : 0) + (has('fluch') ? mitigate(0.1 * atk * PACE * skillMul, 'magie') : 0) + (has('falle') ? 0.15 * atk * PACE * skillMul : 0);
      if (pois + soul > 0) {
        const dd = deal(pois + soul);
        const healed = has('seelenfeuer') ? heal(soul * 0.5) : 0;
        blows.push({ t: round2(t), by: 'hero', dmg: dd, kind: 'dot', type: 'magie', skill: has('seelenfeuer') ? 'Seelenfeuer' : pois > 0 ? 'Gift' : has('fluch') ? 'Fluch' : 'Blutung', heroHp: hHp, foeHp: fHp, ...(healed > 0 ? { heal: healed } : {}) });
      }
      continue;
    }
    // Gegner greift an
    tFoe = t + foe.interval;
    foeAttacks++;
    if ((has('schattenschritt') && foeAttacks % 3 === 0) || r() < dodge) {
      blows.push({ t: round2(t), by: 'foe', dmg: 0, dodged: true, heroHp: hHp, foeHp: fHp });
      continue;
    }
    const raw = fAtk * PACE * (foe.interval / BASE_INTERVAL) * (0.85 + 0.3 * r());
    const blocked = (kit?.block ?? 0) > 0 && r() < kit!.block;
    let e = Math.max(1, Math.round((foe.type === 'magie' ? raw * (1 - hRes) : raw * Math.max(0.2, 1 - (0.5 * hero.def) / Math.max(1, fAtk))) * (blocked ? 0.4 : 1)));
    const absorbed = Math.min(shield, e);
    shield -= absorbed;
    const taken = e - absorbed;
    let label2: string | undefined = absorbed > 0 ? (has('goettlicher-schild') ? 'Göttlicher Schild' : 'Belagerungsturm') : blocked ? 'Geblockt' : undefined;
    if (hHp - taken <= 0 && ks('unbeugsam') && !standUsed) {
      standUsed = true;
      e = hHp - 1 + absorbed;
      hHp = 1;
      label2 = 'Unbeugsam';
    } else hHp = Math.max(0, hHp - taken);
    const reflect = ks('vergeltung') && taken > 0 ? deal(taken * 0.25) : 0;
    blows.push({ t: round2(t), by: 'foe', dmg: e, type: foe.type, heroHp: hHp, foeHp: fHp, ...(label2 ? { skill: label2 } : {}), ...(reflect > 0 ? { reflect } : {}) });
    if (has('heiliges-licht') && !lightUsed && hHp > 0 && hHp < maxHp * 0.4) {
      lightUsed = true;
      const healed = heal(maxHp * 0.35);
      const dd = deal(mitigate(atk * PACE * 1.2 * skillMul * rk('heiliges-licht'), 'magie'));
      blows.push({ t: round2(t), by: 'hero', dmg: dd, heal: healed, type: 'magie', skill: 'Heiliges Licht', heroHp: hHp, foeHp: fHp });
    }
  }
  const skills = actives.map((id) => ({ id, name: skillById(id)!.name, cd: Math.round(SKILL_TIMING[id]!.cd * cdMul * 10) / 10, casts: casts.get(id)! }));
  return { blows, won: fHp <= 0, dealt, heroHpEnd: hHp, foeHpStart: start, foeHpEnd: fHp, form: Math.round(form * 100) / 100, duration: round2(Math.min(T, blows.length ? blows[blows.length - 1]!.t : 0)), skills };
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
/** Checkpoint-Heilung: Der Boss erholt sich bis zum nächsten Checkpoint über seinem Restleben (40 %, 75 %, sonst voll) */
export function healToCheckpoint(hpLeft: number, hpMax: number): number {
  for (const at of [0.4, 0.75, 1]) if (hpLeft <= Math.ceil(hpMax * at)) return Math.max(hpLeft, Math.ceil(hpMax * at));
  return hpMax;
}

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

export { ARMOR_SETS } from './armor';
