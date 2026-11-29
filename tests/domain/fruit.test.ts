import { describe, expect, it } from 'vitest';
import { fruitByDay, fruitPortions, isFruitEntry } from '@/domain/fruit';
import { FRUIT_BASIC_IDS } from '@/data/basicFoods';

const is = (name: string, foodId?: string) => isFruitEntry({ name, foodId }, FRUIT_BASIC_IDS);

describe('Obst erkennen', () => {
  it('Grund-Lebensmittel und Obst-Namen zählen', () => {
    expect(is('Apfel', 'basic:apfel')).toBe(true);
    for (const n of ['Bio Heidelbeeren', 'Preiselbeeren', 'Weintrauben hell', 'Mango, frisch', 'Obstsalat', 'Clementinen', 'Apfelchips', 'Granatapfelkerne frisch'.replace('kerne', '')]) expect(is(n)).toBe(true);
  });
  it('Saft, Kuchen, Fruchtjoghurt, Eis, Tee, Wein, Marmelade zählen nicht', () => {
    for (const n of ['Apfelsaft', 'Apfelschorle', 'Erdbeerjoghurt', 'Joghurt mit Erdbeeren', 'Erdbeereis', 'Früchtetee', 'Apfelwein', 'Kirschmarmelade', 'Apfelstrudel', 'Bananenmuffin', 'Fruchtgummi', 'Müsli mit Beeren', 'Apfelmus', 'Reis', 'Haferflocken']) expect(is(n)).toBe(false);
  });
  it('Portionen: ab 50 g eine, sonst je ~120 g', () => {
    expect(fruitPortions(30)).toBe(0);
    expect(fruitPortions(50)).toBe(1);
    expect(fruitPortions(150)).toBe(1);
    expect(fruitPortions(300)).toBe(3);
  });
  it('je Tag: Tagebuch + manuell', () => {
    const m = fruitByDay(
      [
        { date: '2026-11-29', foodId: 'basic:apfel', name: 'Apfel', grams: 150 },
        { date: '2026-11-29', name: 'Apfelsaft', grams: 200 },
        { date: '2026-11-28', name: 'Banane', grams: 20 },
      ],
      [{ date: '2026-11-29', fruit: 1 }, { date: '2026-11-27', fruit: 2 }],
      FRUIT_BASIC_IDS,
    );
    expect(m.get('2026-11-29')).toEqual({ auto: 1, manual: 1, total: 2, foods: ['Apfel'] });
    expect(m.get('2026-11-28')).toBeUndefined();
    expect(m.get('2026-11-27')!.total).toBe(2);
  });
});

describe('Grund-Lebensmittel', () => {
  it('keine doppelten IDs; jedes Obst hat eine Portionsgröße', async () => {
    const { BASIC_FOODS, BASIC_BY_ID } = await import('@/data/basicFoods');
    expect(BASIC_BY_ID.size).toBe(BASIC_FOODS.length);
    for (const id of FRUIT_BASIC_IDS) expect(BASIC_BY_ID.get(id)?.servings.length, id).toBeGreaterThan(0);
  });
});
