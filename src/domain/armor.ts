// Rüstungs-Sets: 39 Sets mit je 5 Teilen (Kopf, Brust, Arme, Hose, Stiefel) in fünf Klassen.
// Freischaltung: verdienen (Start, Ränge, Bosse, eigene Rezepte), kaufen (Markt, ab Rang je Klasse) und Beute nach Kämpfen.
import type { Rarity } from './equipment';

export type ArmorClass = 'stoff' | 'leder' | 'schwer' | 'boss' | 'kueche';
export const ARMOR_CLASS_LABEL: Record<ArmorClass, string> = { stoff: 'Stoff', leder: 'Leder', schwer: 'Schwer', boss: 'Boss', kueche: 'Küche' };
export const ARMOR_CLASS_RARITY: Record<ArmorClass, Rarity> = { stoff: 'common', leder: 'rare', schwer: 'epic', boss: 'legendary', kueche: 'rare' };
export const ARMOR_CLASS_COLOR: Record<ArmorClass, string> = { stoff: '#d9c7a0', leder: '#b0814c', schwer: '#c3cad6', boss: '#f0b43c', kueche: '#e2704a' };
/** Ab diesem Rang im Markt kaufbar bzw. als Beute möglich (Boss- und Küchen-Sets nur durch Leistung) */
export const ARMOR_CLASS_MIN_RANK: Record<ArmorClass, number> = { stoff: 1, leder: 3, schwer: 5, boss: 99, kueche: 99 };
/** Nur verdienbar: nicht im Markt, nicht als Beute, nicht zerlegbar */
export const isEarnedOnly = (cls: ArmorClass) => cls === 'boss' || cls === 'kueche';

export type ArmorSlot = 'head' | 'chest' | 'hands' | 'legs' | 'feet';
export const ARMOR_SLOTS: ArmorSlot[] = ['head', 'chest', 'hands', 'legs', 'feet'];

export interface ArmorSet {
  idx: number;
  /** Name als Wortanfang, z. B. „Legionärs“ → „Legionärs-Helm“ */
  prefix: string;
  /** Name des Sets, z. B. „Legionär“ */
  name: string;
  cls: ArmorClass;
  /** Stufe innerhalb der Klasse (0 …) – bestimmt den Preis */
  tier: number;
  /** Werte (Seltenheit, Verteidigung, Bonus-Stärke) wie diese Klasse – für Küchen-Sets */
  like?: ArmorClass;
  head: string;
  chest: string;
  hands: string;
  legs: string;
  feet: string;
}

type Row = [prefix: string, name: string, head: string, chest?: string, hands?: string, legs?: string, feet?: string];
const CLOTH: Row[] = [
  ['Novizen', 'Novize', 'Kapuze'],
  ['Wanderer', 'Wanderer', 'Kapuze'],
  ['Gelehrten', 'Gelehrter', 'Kapuze', 'Robe'],
  ['Priester', 'Priester', 'Kapuze', 'Robe'],
  ['Auguren', 'Augur', 'Haube', 'Robe'],
  ['Sonnen', 'Sonnenpriester', 'Strahlenhaube', 'Robe'],
  ['Kräuter', 'Kräuterkundiger', 'Hut', 'Robe'],
  ['Magier', 'Magier', 'Hut', 'Robe'],
  ['Sterndeuter', 'Sterndeuter', 'Hut', 'Robe'],
  ['Hohepriester', 'Hohepriester', 'Haube', 'Robe'],
];
const LEATHER: Row[] = [
  ['Orakel', 'Orakel', 'Haube', 'Robe', 'Ärmel', 'Beinkleid'],
  ['Licht', 'Lichtbringer', 'Heiligenschein-Haube', 'Robe', 'Ärmel', 'Beinkleid'],
  ['Banditen', 'Bandit', 'Kopftuch'],
  ['Späher', 'Späher', 'Kapuze'],
  ['Wegelagerer', 'Wegelagerer', 'Kapuze'],
  ['Pelzjäger', 'Pelzjäger', 'Pelzkapuze'],
  ['Hain', 'Haingeist', 'Kapuze'],
  ['Hirsch', 'Hirschjäger', 'Geweihkapuze'],
  ['Kundschafter', 'Kundschafter', 'Lederkappe'],
  ['Wüsten', 'Wüstenreiter', 'Turban'],
];
const HEAVY: Row[] = [
  ['Waldläufer', 'Waldläufer', 'Hut', 'Rüstung', 'Armschienen', 'Lederhose', 'Stiefel'],
  ['Jagdmeister', 'Jagdmeister', 'Kapuze', 'Rüstung', 'Armschienen', 'Lederhose', 'Stiefel'],
  ['Druiden', 'Druide', 'Geweihkapuze', 'Rüstung', 'Armschienen', 'Beinkleid', 'Stiefel'],
  ['Waldkönigs', 'Waldkönig', 'Geweihkrone', 'Rüstung', 'Armschienen', 'Beinkleid', 'Stiefel'],
  ['Rekruten', 'Rekrut der Legion', 'Helm'],
  ['Legionärs', 'Legionär', 'Helm'],
  ['Zenturio', 'Zenturio', 'Helm'],
  ['Tribunen', 'Tribun', 'Helm'],
  ['Prätorianer', 'Prätorianer', 'Helm'],
  ['Adler', 'Adlerträger', 'Flügelhelm'],
];
const BOSS: Row[] = [
  ['Großkönigs', 'Großkönig', 'Krone', 'Ornat', 'Armschienen', 'Beinkleid', 'Stiefel'],
  ['Löwenkönigs', 'Löwenkönig', 'Krone', 'Ornat', 'Armschienen', 'Beinkleid', 'Stiefel'],
  ['Pharaonen', 'Pharao', 'Nemes', 'Ornat', 'Armschienen', 'Beinkleid', 'Stiefel'],
  ['Numider', 'Löwe von Numidien', 'Löwenhaupt', 'Panzer', 'Armschienen', 'Beinkleid', 'Stiefel'],
  ['Usurpatoren', 'Usurpator', 'Visierhelm', 'Panzer', 'Panzerhandschuhe', 'Beinschutz', 'Panzerstiefel'],
  ['Grenzwächter', 'Grenzwächter', 'Flügelhelm', 'Panzer', 'Panzerhandschuhe', 'Beinschutz', 'Panzerstiefel'],
];
/** Küchen-Sets: nur durch eigene Rezepte (anlegen und im Tagebuch verwenden) */
const KITCHEN: [prefix: string, name: string, like: ArmorClass, head: string, chest: string, hands: string, legs: string, feet: string][] = [
  ['Küchenjungen', 'Küchenjunge', 'stoff', 'Kopftuch', 'Schürze', 'Stulpen', 'Hose', 'Schnürstiefel'],
  ['Koch', 'Koch', 'leder', 'Kochmütze', 'Kochjacke', 'Handschuhe', 'Hose', 'Stiefel'],
  ['Meisterkoch', 'Meisterkoch', 'boss', 'Kochhaube', 'Prunkjacke', 'Handschuhe', 'Hose', 'Stiefel'],
];

const DEFAULTS: Record<Exclude<ArmorClass, 'boss' | 'kueche'>, [string, string, string, string]> = {
  stoff: ['Gewand', 'Ärmel', 'Hose', 'Stiefel'],
  leder: ['Wams', 'Armschienen', 'Lederhose', 'Stiefel'],
  schwer: ['Panzer', 'Panzerhandschuhe', 'Beinschutz', 'Panzerstiefel'],
};

export const ARMOR_SETS: ArmorSet[] = (
  [
    ['stoff', CLOTH],
    ['leder', LEATHER],
    ['schwer', HEAVY],
    ['boss', BOSS],
  ] as [Exclude<ArmorClass, 'kueche'>, Row[]][]
).flatMap(([cls, rows], ci) =>
  rows.map(([prefix, name, head, chest, hands, legs, feet], tier): ArmorSet => {
    const d = cls === 'boss' ? DEFAULTS.schwer : DEFAULTS[cls];
    return { idx: ci * 10 + tier, prefix, name, cls, tier, head, chest: chest ?? d[0], hands: hands ?? d[1], legs: legs ?? d[2], feet: feet ?? d[3] };
  }),
).concat(KITCHEN.map(([prefix, name, like, head, chest, hands, legs, feet], tier): ArmorSet => ({ idx: 36 + tier, prefix, name, cls: 'kueche' as const, tier, like, head, chest, hands, legs, feet })));

/** Klasse, nach der sich Werte richten (Küchen-Sets wie Stoff/Leder/Boss) */
export const statClass = (set: ArmorSet): ArmorClass => set.like ?? set.cls;
export const armorRarity = (set: ArmorSet): Rarity => ARMOR_CLASS_RARITY[statClass(set)];

export const armorItemId = (idx: number, slot: ArmorSlot) => `armor-${String(idx).padStart(2, '0')}-${slot}`;
export function parseArmorId(id: string): { set: ArmorSet; slot: ArmorSlot } | null {
  const m = /^armor-(\d\d)-(head|chest|hands|legs|feet)$/.exec(id);
  const set = m ? ARMOR_SETS[Number(m[1])] : undefined;
  return set && m ? { set, slot: m[2] as ArmorSlot } : null;
}
export const armorPieceName = (set: ArmorSet, slot: ArmorSlot) => `${set.prefix}-${set[slot]}`;

const FILE_PART: Record<ArmorSlot, string> = { head: 'kopf', chest: 'brust', hands: 'arm_l', legs: 'hose', feet: 'stiefel_l' };
/** Icon-Datei (Inventar) eines Teils */
export const armorIconFile = (idx: number, slot: ArmorSlot) => `ruestung_${String(idx).padStart(2, '0')}_${FILE_PART[slot]}`;
export const armorFile = (idx: number, part: 'kopf' | 'brust' | 'hose' | 'arm_l' | 'arm_r' | 'stiefel_l' | 'stiefel_r') => `ruestung_${String(idx).padStart(2, '0')}_${part}`;

// ---------------------------------------------------------------------------
// Freischaltung
// ---------------------------------------------------------------------------

export const START_SET = 0;
/** Ränge 2–10 schenken je ein Set */
export const RANK_SETS: Record<number, number> = { 2: 1, 3: 12, 4: 4, 5: 24, 6: 13, 7: 25, 8: 9, 9: 27, 10: 29 };
/**
 * Küchen-Sets: eigene Rezepte angelegt und verwendet. Verwendung = eigenes Rezept im Tagebuch,
 * je Tag und Mahlzeit höchstens einmal, höchstens 4 pro Tag (Frühstück, Mittag, Abend, Snack).
 */
export const COOK_SETS: { idx: number; recipes: number; uses: number }[] = [
  { idx: 36, recipes: 1, uses: 0 },
  { idx: 37, recipes: 5, uses: 10 },
  { idx: 38, recipes: 50, uses: 150 },
];
export const MAX_RECIPE_USES_PER_DAY = 4;
export interface CookingProgress {
  /** angelegte eigene Rezepte */
  recipes: number;
  /** gewertete Verwendungen eigener Rezepte im Tagebuch */
  uses: number;
}
/** Nächstes noch offenes Küchen-Set (oder null, wenn alle verdient) */
export function nextCookSet(c: CookingProgress): { set: ArmorSet; recipes: number; uses: number; earned: number } | null {
  const earned = COOK_SETS.filter((k) => c.recipes >= k.recipes && c.uses >= k.uses).length;
  const k = COOK_SETS.find((x) => !(c.recipes >= x.recipes && c.uses >= x.uses));
  return k ? { set: ARMOR_SETS[k.idx]!, recipes: k.recipes, uses: k.uses, earned } : null;
}
/**
 * Güte eines Sets auf einer gemeinsamen Skala 0–27, damit die Werte gleichmäßig wachsen statt in Klassensprüngen:
 * Stoff 0–9, Leder 7–16, Schwer 14–23 (überlappend wie die Beutefenster). Boss-Sets nach der Region ihres Bosses
 * (Region × 2 + 5), Küchen-Sets nach Vorbild-Klasse und Stufe.
 */
const BOSS_SET_GRADE: Record<number, number> = { 33: 15, 32: 17, 31: 19, 35: 20, 30: 25, 34: 27 };
export function armorGrade(set: ArmorSet): number {
  if (set.cls === 'stoff') return set.tier;
  if (set.cls === 'leder') return 7 + set.tier;
  if (set.cls === 'schwer') return 14 + set.tier;
  if (set.cls === 'boss') return BOSS_SET_GRADE[set.idx] ?? 20;
  return ({ stoff: 0, leder: 7, schwer: 14, boss: 18, kueche: 7 } as Record<ArmorClass, number>)[set.like ?? 'leder'] + 3 + 3 * set.tier;
}

/** Zweiter fester Wert je Rüstungsklasse: Stoff Magieresistenz, Leder Ausweichen, Boss gemischt (siehe BOSS_MIX), sonst Leben */
export const ARMOR_SECOND: Record<ArmorClass, 'res' | 'dodge' | 'hp'> = { stoff: 'res', leder: 'dodge', schwer: 'hp', boss: 'hp', kueche: 'hp' };

/** Ganzer Klassenwert je Platzgewicht und Güte (Anteil): Stoff/Leder nutzen ihn voll, Boss-Rüstungen zur Hälfte */
const SECOND_VALUE: Record<'res' | 'dodge' | 'critDmg' | 'skill' | 'leech' | 'block', (g: number) => number> = {
  res: (g) => 0.006 + 0.0008 * g,
  dodge: (g) => 0.0025 + 0.0003 * g,
  critDmg: (g) => 0.012 + 0.0012 * g,
  skill: (g) => 0.01 + 0.001 * g,
  leech: (g) => 0.002 + 0.0002 * g,
  block: (g) => 0.004 + 0.0004 * g,
};
/**
 * Boss-Rüstungen sind Mischrüstungen: 50 % Leben + 50 % eines eigenen Werts je Set
 * (Großkönig Magieresistenz, Löwenkönig Krit-Schaden, Pharao Fähigkeitsschaden, Numider Ausweichen, Usurpator Lebensraub, Grenzwächter Blocken).
 */
export const BOSS_MIX: Record<number, keyof typeof SECOND_VALUE> = { 30: 'res', 31: 'critDmg', 32: 'skill', 33: 'dodge', 34: 'leech', 35: 'block' };

/** Feste Werte eines Rüstungsteils (Gewicht = Anteil des Platzes, Brust 1,6 … Hände/Füße 0,8) */
export function armorFixed(set: ArmorSet, weight: number, factor = 1): { def: number; hp?: number; mods?: Partial<Record<keyof typeof SECOND_VALUE, number>> } {
  const g = armorGrade(set);
  const def = Math.round((2 + 0.33 * g) * weight * factor * 10) / 10;
  const r4 = (x: number) => Math.round(x * 10000) / 10000;
  if (set.cls === 'boss') {
    const mix = BOSS_MIX[set.idx] ?? 'res';
    return { def, hp: Math.round(def), mods: { [mix]: r4(SECOND_VALUE[mix](g) * weight * factor * 0.5) } };
  }
  const second = ARMOR_SECOND[set.cls];
  if (second === 'res' || second === 'dodge') return { def, mods: { [second]: r4(SECOND_VALUE[second](g) * weight * factor) } };
  return { def, hp: Math.round(2 * def) };
}

/** Feldzug-Bosse schenken ein Set (Boss-Sets gibt es nur so) */
export const BOSS_SETS: Record<string, number> = {
  gallia: 15, germania: 17, britannia: 16, hispania: 26, dacia: 22, africa: 33, aegyptus: 32,
  armenia: 31, parthia: 11, pannonia: 28, persia: 30, 'pons-milvius': 34, 'limes-1': 35,
};

/** Preis eines Teils im Markt (Denare) */
export function armorPrice(set: ArmorSet): number {
  if (set.cls === 'stoff') return 40 + set.tier * 8;
  if (set.cls === 'leder') return 100 + set.tier * 12;
  if (set.cls === 'schwer') return 200 + set.tier * 22;
  return 0;
}
export const armorPurchaseId = (itemId: string) => itemId; // gespeichert in settings.purchases

export interface ArmorContext {
  rankLevel: number;
  defeatedBossIds: string[];
  /** Beute aus Kämpfen (Item-IDs) */
  loot: string[];
  purchases: string[];
  /** Fortschritt mit eigenen Rezepten (Küchen-Sets) */
  cooking?: CookingProgress;
}

/** Woher ein Set (ganz) stammt – oder null. */
export function setSource(set: ArmorSet, ctx: ArmorContext): string | null {
  if (set.idx === START_SET) return 'Start-Ausrüstung';
  const rank = Object.entries(RANK_SETS).find(([, i]) => i === set.idx);
  if (rank && ctx.rankLevel >= Number(rank[0])) return `Rang ${rank[0]}`;
  const boss = Object.entries(BOSS_SETS).find(([, i]) => i === set.idx);
  if (boss && ctx.defeatedBossIds.includes(boss[0])) return 'Boss besiegt';
  const cook = COOK_SETS.find((c) => c.idx === set.idx);
  if (cook && ctx.cooking && ctx.cooking.recipes >= cook.recipes && ctx.cooking.uses >= cook.uses) return 'Eigene Rezepte';
  return null;
}

export function ownsArmorPiece(itemId: string, ctx: ArmorContext): boolean {
  const p = parseArmorId(itemId);
  if (!p) return false;
  return !!setSource(p.set, ctx) || ctx.loot.includes(itemId) || ctx.purchases.includes(itemId);
}

/** Wie man ein Teil bekommt (für gesperrte Teile im Inventar). */
export function armorHint(set: ArmorSet, ctx: Pick<ArmorContext, 'rankLevel' | 'cooking'>, rankName: (lvl: number) => string, bossName: (id: string) => string): string {
  const ways: string[] = [];
  const cook = COOK_SETS.find((c) => c.idx === set.idx);
  if (cook) {
    const c = ctx.cooking ?? { recipes: 0, uses: 0 };
    ways.push(`${cook.recipes === 1 ? 'Erstes eigenes Rezept anlegen' : `${cook.recipes} eigene Rezepte anlegen`} (${Math.min(c.recipes, cook.recipes)}/${cook.recipes})`);
    if (cook.uses) ways.push(`${cook.uses}× eigenes Rezept essen (${Math.min(c.uses, cook.uses)}/${cook.uses}, max. ${MAX_RECIPE_USES_PER_DAY} pro Tag)`);
    return ways.join(' · ');
  }
  const rank = Object.entries(RANK_SETS).find(([, i]) => i === set.idx);
  if (rank) ways.push(`Set ab Rang ${rankName(Number(rank[0]))}`);
  const boss = Object.entries(BOSS_SETS).find(([, i]) => i === set.idx);
  if (boss) ways.push(`Set für den Sieg über ${bossName(boss[0])}`);
  if (!isEarnedOnly(set.cls)) {
    const min = ARMOR_CLASS_MIN_RANK[set.cls];
    ways.push(ctx.rankLevel >= min ? `Markt ${armorPrice(set)} Denare oder Beute` : `Markt/Beute ab Rang ${rankName(min)}`);
  }
  return ways.join(' · ');
}

// ---------------------------------------------------------------------------
// Beute nach Kämpfen
// ---------------------------------------------------------------------------

export const LOOT_CHANCE = 0.35;

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/**
 * Beute eines Kampfes – reproduzierbar aus dem Kampfschlüssel. Je Kampf 35 % Chance auf ein Teil,
 * je besiegtem Boss ein weiteres sicheres Teil. Nur Teile, die man noch nicht hat, aus Klassen, die der Rang erlaubt.
 */
/**
 * Beutetabelle je Region: welche Sets (Klasse und Stufe innerhalb der Klasse) dort fallen.
 * Die oberste Stufe eines Fensters ist „selten“ und fällt nur bei Elite, Truhe und Boss –
 * so wächst die Ausrüstung mit dem Fortschritt auf der Karte statt per Zufall.
 */
export const LOOT_WINDOWS: [ArmorClass, number, number][][] = [
  [['stoff', 1, 3]],
  [['stoff', 2, 4]],
  [['stoff', 3, 6]],
  [['stoff', 5, 8], ['leder', 0, 1]],
  [['stoff', 7, 9], ['leder', 0, 3]],
  [['leder', 2, 5]],
  [['leder', 4, 7]],
  [['leder', 6, 9], ['schwer', 0, 1]],
  [['leder', 8, 9], ['schwer', 0, 3]],
  [['schwer', 2, 5]],
  [['schwer', 4, 7]],
  [['schwer', 6, 9]],
];

export type LootSource = 'gegner' | 'elite' | 'truhe' | 'boss';

/** Sets, die in einer Region aus dieser Quelle fallen können (Index in ARMOR_SETS). */
export function lootSets(regionIdx: number, source: LootSource): number[] {
  const win = LOOT_WINDOWS[Math.max(0, Math.min(LOOT_WINDOWS.length - 1, regionIdx))]!;
  return ARMOR_SETS.filter((s) => win.some(([cls, from, to]) => s.cls === cls && s.tier >= from && s.tier <= (source === 'gegner' ? to - 1 : to))).map((s) => s.idx);
}

/** Klartext fürs Kartenblatt, z. B. „Stoff II–IV“ */
export function lootLabel(regionIdx: number): string {
  const R = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const CLS = ARMOR_CLASS_LABEL;
  return LOOT_WINDOWS[Math.max(0, Math.min(LOOT_WINDOWS.length - 1, regionIdx))]!.map(([c, a, b]) => `${CLS[c]} ${R[a]}–${R[b]}`).join(', ');
}

/**
 * Beute würfeln (deterministisch je Schlüssel). `sets` begrenzt auf eine Beutetabelle,
 * sonst alles bis zum eigenen Rang. Bereits Besessenes fällt nicht doppelt.
 */
export function rollLoot(key: string, kills: number, ctx: ArmorContext, chance = LOOT_CHANCE, sets?: number[]): string[] {
  const pool = ARMOR_SETS.filter((s) => !isEarnedOnly(s.cls) && (sets ? sets.includes(s.idx) : ctx.rankLevel >= ARMOR_CLASS_MIN_RANK[s.cls]))
    .flatMap((s) => ARMOR_SLOTS.map((slot) => armorItemId(s.idx, slot)))
    .filter((id) => !ownsArmorPiece(id, ctx));
  const out: string[] = [];
  const rolls = (hash(key) < chance ? 1 : 0) + kills;
  for (let i = 0; i < rolls && pool.length; i++) {
    const k = Math.floor(hash(`${key}#${i}`) * pool.length);
    out.push(pool.splice(k, 1)[0]!);
  }
  return out;
}

/** Komplettes Set angelegt? → Set-Bonus (Leuchten in Klassenfarbe) */
export function fullArmorSet(loadout: Partial<Record<string, string | null>>): ArmorSet | null {
  const ids = ARMOR_SLOTS.map((s) => loadout[s]);
  const first = ids[0] ? parseArmorId(ids[0]) : null;
  if (!first) return null;
  return ARMOR_SLOTS.every((s, i) => ids[i] === armorItemId(first.set.idx, s)) ? first.set : null;
}

// ---------------------------------------------------------------------------
// Set-Boni: wirken direkt auf die App, solange das komplette Set getragen wird
// ---------------------------------------------------------------------------

export type BonusKind = 'steps' | 'xpTraining' | 'xpNutrition' | 'damage' | 'loot' | 'denare';
export interface SetBonus {
  kind: BonusKind;
  value: number;
}

/** Stärke je Klasse: Schritte = weniger Tagesziel, sonst Prozent */
const STRENGTH: Record<ArmorClass, Record<BonusKind, number>> = {
  stoff: { steps: 500, xpTraining: 5, xpNutrition: 5, damage: 5, loot: 5, denare: 5 },
  leder: { steps: 1000, xpTraining: 10, xpNutrition: 10, damage: 10, loot: 10, denare: 10 },
  schwer: { steps: 1500, xpTraining: 15, xpNutrition: 15, damage: 15, loot: 15, denare: 15 },
  boss: { steps: 2000, xpTraining: 20, xpNutrition: 20, damage: 20, loot: 15, denare: 20 },
  kueche: { steps: 1000, xpTraining: 10, xpNutrition: 10, damage: 10, loot: 10, denare: 10 },
};

/** Passend zum Set: Wanderer laufen, Gelehrte essen bewusst, Zenturionen schlagen härter … */
const BONUS_KINDS: BonusKind[][] = [
  // Stoff
  ['xpTraining'], ['steps'], ['xpNutrition'], ['xpNutrition'], ['loot'], ['denare'], ['xpNutrition'], ['damage'], ['loot'], ['denare'],
  // Leder
  ['loot'], ['xpTraining'], ['denare'], ['steps'], ['loot'], ['damage'], ['xpNutrition'], ['steps'], ['steps'], ['xpTraining'],
  // Schwer
  ['steps'], ['loot'], ['xpNutrition'], ['denare'], ['xpTraining'], ['steps'], ['damage'], ['denare'], ['damage'], ['xpTraining'],
  // Boss (je zwei)
  ['denare', 'loot'], ['damage', 'xpTraining'], ['denare', 'xpNutrition'], ['damage', 'steps'], ['damage', 'loot'], ['steps', 'xpTraining'],
  // Küche: Küchenjunge (wie Stoff), Koch (wie Leder), Meisterkoch (wie Boss)
  ['xpNutrition'], ['xpNutrition'], ['xpNutrition', 'denare'],
];

export function setBonuses(set: ArmorSet): SetBonus[] {
  return (BONUS_KINDS[set.idx] ?? []).map((kind) => ({ kind, value: STRENGTH[statClass(set)][kind] }));
}

export function bonusText(b: SetBonus): string {
  const n = b.value.toLocaleString('de-DE');
  switch (b.kind) {
    case 'steps':
      return `Schrittziel −${n}`;
    case 'xpTraining':
      return `+${n} % EP aus Training`;
    case 'xpNutrition':
      return `+${n} % EP aus Ernährung`;
    case 'damage':
      return `+${n} % Schaden gegen Bosse`;
    case 'loot':
      return `+${n} % Beute-Chance`;
    case 'denare':
      return `+${n} % Denare`;
  }
}

/** Ab welchem Tag welches komplette Set getragen wurde (null = keins) – Boni gelten nur für diese Tage. */
export interface BonusLogEntry {
  from: string;
  setIdx: number | null;
}

export function bonusesAt(log: BonusLogEntry[] | undefined, date: string): SetBonus[] {
  let cur: number | null = null;
  for (const e of log ?? []) if (e.from <= date) cur = e.setIdx;
  const set = cur != null ? ARMOR_SETS[cur] : undefined;
  return set ? setBonuses(set) : [];
}

export const bonusValue = (bs: SetBonus[], kind: BonusKind) => bs.filter((b) => b.kind === kind).reduce((a, b) => a + b.value, 0);

/** Tagesziel Schritte mit Set-Bonus (nie unter 3.000) */
export const MIN_STEP_GOAL = 3000;
export const effectiveStepGoal = (goal: number, bs: SetBonus[]) => Math.max(MIN_STEP_GOAL, goal - bonusValue(bs, 'steps'));

/** Log fortschreiben, wenn sich das komplette Set ändert (gleicher Tag: letzter Stand zählt). */
export function updateBonusLog(log: BonusLogEntry[] | undefined, setIdx: number | null, date: string): BonusLogEntry[] {
  const l = [...(log ?? [])];
  const last = l[l.length - 1];
  if ((last?.setIdx ?? null) === setIdx) return l;
  if (last && last.from === date) l.pop();
  const prev = l[l.length - 1];
  if ((prev?.setIdx ?? null) !== setIdx) l.push({ from: date, setIdx });
  return l;
}
