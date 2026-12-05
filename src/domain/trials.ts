// Prüfungen auf der Weltkarte: feste kleine Ereignisse an Dörfern, Lagern und Kreuzwegen jeder Region.
// Jede verlangt eine besondere echte Leistung der letzten Tage; wer sie dort ablegt, bekommt einen Talentpunkt.
import { addDays } from './dates';
import type { DayFacts } from './gamification';
import { REGIONS, nodeById, type WorldState } from './world';
import { BOSS_TALENT_POINTS } from './talents';

export type TrialId = 'ausdauer' | 'quelle' | 'pilger' | 'festtafel' | 'waage' | 'morgenrot' | 'hain' | 'lehre';

export interface TrialDef {
  id: TrialId;
  name: string;
  /** Was verlangt wird (ein Satz) */
  text: string;
  /** Zeitraum in Tagen bis heute */
  days: number;
  need: number;
  unit: string;
  /** Beitrag eines Tages */
  count: (f: DayFacts) => number;
}

export const TRIALS: TrialDef[] = [
  { id: 'ausdauer', name: 'Schrein der Ausdauer', text: '3 Trainingseinheiten (Kraft oder ≥ 20 min Ausdauer) in den letzten 7 Tagen.', days: 7, need: 3, unit: 'Einheiten', count: (f) => f.workouts + f.cardioSessions },
  { id: 'quelle', name: 'Heilige Quelle', text: 'Trinkziel an 5 der letzten 7 Tage.', days: 7, need: 5, unit: 'Tage', count: (f) => (f.waterHit ? 1 : 0) },
  { id: 'pilger', name: 'Pilgerpfad', text: 'Schrittziel an 4 der letzten 7 Tage.', days: 7, need: 4, unit: 'Tage', count: (f) => (f.stepsHit ? 1 : 0) },
  { id: 'festtafel', name: 'Festtafel der Legion', text: 'Proteinziel an 4 der letzten 7 Tage.', days: 7, need: 4, unit: 'Tage', count: (f) => (f.proteinHit ? 1 : 0) },
  { id: 'waage', name: 'Waage der Wahrheit', text: 'Körpervermessung (Gewicht + Körperfett am selben Tag) in den letzten 14 Tagen.', days: 14, need: 1, unit: 'Vermessung', count: (f) => (f.bodyScan ? 1 : 0) },
  { id: 'morgenrot', name: 'Altar des Morgenrots', text: 'Ein Training vor 9 Uhr in den letzten 7 Tagen.', days: 7, need: 1, unit: 'Frühtraining', count: (f) => (f.earlyWorkout ? 1 : 0) },
  { id: 'hain', name: 'Hain der Ruhe', text: 'Schlaf an 5 der letzten 7 Tage eingetragen.', days: 7, need: 5, unit: 'Nächte', count: (f) => (f.sleepHours != null ? 1 : 0) },
  { id: 'lehre', name: 'Halle der Lehre', text: 'Eine Übung, die du noch nie gemacht hast, in den letzten 14 Tagen.', days: 14, need: 1, unit: 'neue Übung', count: (f) => (f.newExercises > 0 ? 1 : 0) },
];
export const trialDef = (id: string) => TRIALS.find((t) => t.id === id);

/** AP-Kosten und Belohnung einer Prüfung */
export const TRIAL_AP = 2;
export const TRIAL_DENARE = 30;

/** Zwei feste Prüfungen je Region: am Dorf/Lager (h) und am Kreuzweg (d) */
export const TRIAL_NODES: Map<string, TrialId> = new Map(
  REGIONS.flatMap((r, i) => [
    [`${r.id}-h`, TRIALS[(2 * i) % TRIALS.length]!.id],
    [`${r.id}-d`, TRIALS[(2 * i + 1) % TRIALS.length]!.id],
  ]),
);
export const trialAt = (nodeId: string) => {
  const id = TRIAL_NODES.get(nodeId);
  return id ? trialDef(id)! : undefined;
};

/** Fortschritt einer Prüfung bis heute */
export function trialProgress(def: TrialDef, facts: Map<string, DayFacts>, today: string): { progress: number; need: number; met: boolean } {
  let progress = 0;
  for (let i = 0; i < def.days; i++) {
    const f = facts.get(addDays(today, -i));
    if (f) progress += def.count(f);
  }
  return { progress: Math.min(progress, def.need), need: def.need, met: progress >= def.need };
}

/** Zusätzliche Talentpunkte aus der Karte */
export function talentBonus(w: WorldState): { boss: number; trials: number; total: number } {
  const boss = w.conquered.size * BOSS_TALENT_POINTS;
  const trials = [...w.trials.keys()].filter((n) => TRIAL_NODES.has(n)).length;
  return { boss, trials, total: boss + trials };
}

/** Prüfungen einer Region mit Stand (für Übersicht und Karte) */
export function regionTrials(w: WorldState, regionId: string) {
  return [...TRIAL_NODES].filter(([n]) => nodeById(n)?.region === regionId).map(([node, id]) => ({ node, def: trialDef(id)!, done: w.trials.has(node) }));
}
