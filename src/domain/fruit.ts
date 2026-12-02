// Obst am Tag: automatisch aus dem Tagebuch (Grund-Lebensmittel und Namen) plus manuell gezählte Portionen.
import type { DiaryEntry } from './types';

/** Grund-Lebensmittel, die als Obst zählen */
export const FRUIT_BASIC_IDS = new Set(['banane', 'apfel', 'birne', 'orange', 'mandarine', 'kiwi', 'weintrauben', 'erdbeeren', 'heidelbeeren', 'himbeeren', 'ananas', 'mango', 'pfirsich', 'pflaumen', 'kirschen', 'melone', 'grapefruit', 'kaki', 'granatapfel', 'feige', 'aprikose', 'papaya', 'maracuja', 'litschi', 'brombeeren'].map((id) => `basic:${id}`));

/** Mindestmenge, damit ein Eintrag als Obst-Portion zählt */
export const FRUIT_MIN_GRAMS = 50;
/** Richtwert einer Portion (eine Handvoll) */
export const FRUIT_PORTION_GRAMS = 120;

const FRUIT_WORDS = [
  'apfel', 'äpfel', 'birne', 'banane', 'orange', 'apfelsine', 'mandarine', 'clementine', 'satsuma', 'kiwi', 'traube', 'weintraube',
  'beere', 'erdbeer', 'himbeer', 'heidelbeer', 'blaubeer', 'brombeer', 'johannisbeer', 'stachelbeer', 'cranberr', 'preiselbeer',
  'ananas', 'mango', 'melone', 'pfirsich', 'nektarine', 'aprikose', 'marille', 'pflaume', 'zwetschge', 'zwetschke', 'mirabelle', 'kirsche',
  'grapefruit', 'pampelmuse', 'granatapfel', 'feige', 'dattel', 'papaya', 'maracuja', 'passionsfrucht', 'litschi', 'physalis', 'kaki',
  'quitte', 'obst', 'obstsalat', 'fruchtsalat', 'rosine', 'trockenobst', 'smoothie bowl',
  'apple', 'pear', 'banana', 'berries', 'berry', 'grape', 'pineapple', 'peach', 'plum', 'cherry', 'cherries', 'melon', 'fruit',
];
/**
 * Enthält Obst, zählt aber nicht als Portion. Geprüft wird das Wortende, weil deutsche Komposita auf das Hauptwort enden
 * (Erdbeer-eis, Apfel-saft, Früchte-tee) – „Preiselbeeren“ oder „Weintrauben“ bleiben so Obst.
 */
const NOT_FRUIT = [
  'saft', 'juice', 'schorle', 'limo', 'limonade', 'nektar', 'sirup', 'tee', 'aroma', 'gummi', 'gummis', 'bonbon', 'bonbons', 'kuchen',
  'torte', 'strudel', 'tarte', 'muffin', 'muffins', 'keks', 'kekse', 'riegel', 'müsli', 'muesli', 'joghurt', 'jogurt', 'yoghurt', 'quark',
  'pudding', 'eis', 'sorbet', 'marmelade', 'konfitüre', 'aufstrich', 'gelee', 'kompott', 'essig', 'chutney', 'ketchup', 'likör', 'wein',
  'bier', 'cider', 'shake', 'drink', 'getränk', 'smoothie', 'mus', 'schokolade', 'kerne', 'öl', 'granola', 'flakes', 'zwieback', 'creme',
  'sauce', 'soße', 'dressing', 'crumble', 'pie', 'jam', 'tee-', 'cookies',
];

export function isFruitEntry(e: Pick<DiaryEntry, 'foodId' | 'name'>, fruitIds: Set<string> = FRUIT_BASIC_IDS): boolean {
  if (e.foodId && fruitIds.has(e.foodId)) return true;
  const name = e.name.toLowerCase();
  const words = name.split(/[^a-zäöüß]+/).filter(Boolean);
  if (words.some((w) => NOT_FRUIT.some((x) => w.endsWith(x)))) return false;
  return FRUIT_WORDS.some((w) => name.includes(w));
}

/** Portionen aus einem Eintrag: ab 50 g eine, darüber je angefangene ~120 g (gerundet) */
export function fruitPortions(grams: number): number {
  if (!(grams >= FRUIT_MIN_GRAMS)) return 0;
  return Math.max(1, Math.round(grams / FRUIT_PORTION_GRAMS));
}

/** Obst-Portionen je Tag: Tagebuch + manuell gezählt */
export function fruitByDay(entries: Pick<DiaryEntry, 'date' | 'foodId' | 'name' | 'grams'>[], manual: { date: string; fruit?: number }[], fruitIds: Set<string> = FRUIT_BASIC_IDS): Map<string, { auto: number; manual: number; total: number; foods: string[] }> {
  const out = new Map<string, { auto: number; manual: number; total: number; foods: string[] }>();
  const get = (d: string) => {
    let v = out.get(d);
    if (!v) out.set(d, (v = { auto: 0, manual: 0, total: 0, foods: [] }));
    return v;
  };
  for (const e of entries) {
    if (!isFruitEntry(e, fruitIds)) continue;
    const p = fruitPortions(e.grams);
    if (!p) continue;
    const v = get(e.date);
    v.auto += p;
    v.foods.push(e.name);
  }
  for (const m of manual) if (m.fruit && m.fruit > 0) get(m.date).manual += m.fruit;
  for (const v of out.values()) v.total = v.auto + v.manual;
  return out;
}
