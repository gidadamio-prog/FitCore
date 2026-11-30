// Variable Eigenschaft je Ausrüstungsteil: Jedes Teil hat zwei feste Werte (Rüstung: Verteidigung + Leben,
// Waffe: Schaden + Tempo, Schild: Verteidigung + Leben, Foliant: Angriff + Verteidigung) und eine variable
// Eigenschaft. Der Schmied kann sie mit einem gelernten Rezept umschmieden (Material, die Höhe wird neu gewürfelt).
// Alles wird aus Logs abgeleitet: Rezepte aus dem worldLog, Umschmieden aus dem forgeLog.
import { hash, parseArmorId, statClass } from './armor';
import { weaponById } from './weapons';
import type { ForgeEvent, Mats } from './forge';
import type { WorldEvent } from './world';
import type { Mods } from './talents';

export type AffixStat = 'atk' | 'hp' | 'crit' | 'critDmg' | 'haste' | 'res' | 'leech' | 'skill' | 'cdr' | 'dodge';

export interface AffixDef {
  id: AffixStat;
  label: string;
  /** Name des Rezepts */
  recipe: string;
  /** Wert in Prozent: Grundwert + je Stufe (Stufe 0–3), gewürfelt ×0,8–1,2 */
  base: number;
  perTier: number;
  color: string;
  /** Minuszeichen statt Plus (Abklingzeit) */
  minus?: boolean;
}

export const AFFIXES: AffixDef[] = [
  { id: 'atk', label: 'Angriff', recipe: 'Klingenschliff', base: 3, perTier: 2, color: '#c0392b' },
  { id: 'hp', label: 'Leben', recipe: 'Lebensquell', base: 4, perTier: 2.5, color: '#3fa34d' },
  { id: 'crit', label: 'Krit-Chance', recipe: 'Falkenauge', base: 1.5, perTier: 1, color: '#e3b341' },
  { id: 'critDmg', label: 'Krit-Schaden', recipe: 'Blutschärfe', base: 6, perTier: 4, color: '#a0244a' },
  { id: 'haste', label: 'Angriffstempo', recipe: 'Windschritt', base: 3, perTier: 2, color: '#34b4d9' },
  { id: 'res', label: 'Magieresistenz', recipe: 'Runenschutz', base: 4, perTier: 3, color: '#7d3cb5' },
  { id: 'leech', label: 'Lebensraub', recipe: 'Vampirsiegel', base: 1, perTier: 0.8, color: '#8e1b1b' },
  { id: 'skill', label: 'Fähigkeitsschaden', recipe: 'Arkane Glut', base: 4, perTier: 3, color: '#3b7dd8' },
  { id: 'cdr', label: 'Abklingzeit', recipe: 'Stundenglas', base: 3, perTier: 2, color: '#d9c7a0', minus: true },
  { id: 'dodge', label: 'Ausweichen', recipe: 'Schattenschleier', base: 1, perTier: 0.8, color: '#4a4a4a' },
];
export const affixById = (id: string) => AFFIXES.find((a) => a.id === id);

export const recipeId = (stat: AffixStat) => `rezept-${stat}`;
export const recipeStat = (id: string) => (id.startsWith('rezept-') ? affixById(id.slice(7))?.id : undefined);
export const recipeName = (id: string) => `Rezept: ${affixById(id.slice(7))?.recipe ?? '?'}`;

/** Güte eines Teils 0–3: Rüstung nach Klasse, Waffe nach Qualität */
export function itemTier(id: string): number {
  const a = parseArmorId(id);
  if (a) return { stoff: 0, leder: 1, kueche: 1, schwer: 2, boss: 3 }[statClass(a.set)];
  const w = weaponById(id);
  if (!w) return 0;
  return w.boss ? 3 : Math.min(3, Math.floor(w.q / 3));
}

export interface Affix {
  stat: AffixStat;
  /** 0–1, bestimmt die Höhe innerhalb ±20 % */
  roll: number;
}

/** Zweihänder haben zwei variable Eigenschaften (Ausgleich für die fehlende Nebenhand), alles andere eine */
export const affixSlots = (id: string) => (weaponById(id)?.twoHanded ? 2 : 1);

/** Ab Werk: fest je Teil (alle Helden gleich); die zweite Eigenschaft eines Zweihänders ist nie dieselbe wie die erste */
export function defaultAffix(id: string, slot = 0): Affix {
  const first = AFFIXES[Math.floor(hash(`${id}#affix`) * AFFIXES.length)]!.id;
  if (slot === 0) return { stat: first, roll: hash(`${id}#roll`) };
  const rest = AFFIXES.filter((a) => a.id !== first);
  return { stat: rest[Math.floor(hash(`${id}#affix2`) * rest.length)]!.id, roll: hash(`${id}#roll2`) };
}

/** Aktuelle Eigenschaft eines Platzes: zuletzt umgeschmiedet, sonst ab Werk; Zerlegen setzt zurück */
export function affixOf(id: string, forgeLog: ForgeEvent[] = [], slot = 0): Affix {
  let cur: Affix | null = null;
  for (const e of forgeLog) {
    if (e.id !== id) continue;
    if (e.k === 'reforge' && (e.slot ?? 0) === slot) cur = { stat: e.stat, roll: e.roll };
    else if (e.k === 'dismantle') cur = null;
  }
  return cur ?? defaultAffix(id, slot);
}

/** Alle variablen Eigenschaften eines Teils */
export const affixesOf = (id: string, forgeLog: ForgeEvent[] = []) => Array.from({ length: affixSlots(id) }, (_, i) => affixOf(id, forgeLog, i));

/** Wert in Prozent (gerundet auf 0,1) */
export function affixValue(stat: AffixStat, tier: number, roll: number): number {
  const d = affixById(stat)!;
  return Math.round((d.base + d.perTier * tier) * (0.8 + 0.4 * roll) * 10) / 10;
}

export function affixText(a: Affix, tier: number): string {
  const d = affixById(a.stat)!;
  return `${d.minus ? '−' : '+'}${affixValue(a.stat, tier, a.roll).toLocaleString('de-DE')} % ${d.label}`;
}

/** Summe der Eigenschaften der angelegten Teile als Werte-Anteile (wie im Talentbaum) */
export function affixMods(ids: (string | null | undefined)[], forgeLog: ForgeEvent[] = []): Mods {
  const out: Mods = {};
  for (const id of ids) {
    if (!id) continue;
    for (const a of affixesOf(id, forgeLog)) out[a.stat] = Math.round(((out[a.stat] ?? 0) + affixValue(a.stat, itemTier(id), a.roll) / 100) * 1000) / 1000;
  }
  return out;
}

/** Erwartete Eigenschaften von 7 Teilen einer Güte (Mittel über alle Eigenschaften) – fürs Gegner-Soll */
export function typicalAffixes(tier: number): Mods {
  const out: Mods = {};
  for (const d of AFFIXES) out[d.id] = Math.round(((7 / AFFIXES.length) * affixValue(d.id, tier, 0.5)) / 100 * 1000) / 1000;
  return out;
}

/** Kosten fürs Umschmieden je Güte */
export function reforgeCost(tier: number): Mats {
  return [{ eisen: 3 }, { eisen: 3, silber: 1 }, { silber: 2, gold: 1 }, { gold: 3 }][Math.max(0, Math.min(3, tier))]!;
}

/** Gelernte Rezepte (aus Kämpfen, Truhen, Bossen) in Fundreihenfolge */
export function knownRecipes(worldLog: WorldEvent[] = []): string[] {
  const out: string[] = [];
  for (const e of worldLog) if ('recipe' in e && e.recipe && !out.includes(e.recipe)) out.push(e.recipe);
  return out;
}

/** Rezept-Chance je Quelle; solange noch keins gefunden ist, deutlich höher */
export const RECIPE_CHANCE = { gegner: 0.03, elite: 0.15, truhe: 0.2, boss: 0.7 } as const;
export function rollRecipe(key: string, source: keyof typeof RECIPE_CHANCE, known: string[]): string | undefined {
  const pool = AFFIXES.map((a) => recipeId(a.id)).filter((id) => !known.includes(id));
  if (!pool.length) return undefined;
  const chance = known.length ? RECIPE_CHANCE[source] : Math.max(RECIPE_CHANCE[source], source === 'gegner' ? 0.1 : 0.5);
  if (hash(`${key}#rezept`) >= chance) return undefined;
  return pool[Math.floor(hash(`${key}#rezept-wahl`) * pool.length)];
}
