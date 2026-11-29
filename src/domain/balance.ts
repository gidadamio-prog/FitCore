// Gemeinsame Energiebilanz aus Ernährung und Training.
import type { ActivityLevel, CardioSession, GoalVersion, Profile, Workout } from './types';
import { ValidationError } from './energy';

export interface TrainingEnergyItem {
  id: string;
  kind: 'workout' | 'cardio' | 'steps';
  label: string;
  kcal: number; // geschätzt bzw. vom Nutzer überschrieben
  estimated: boolean;
}

export function sessionKcal(s: { estimatedKcal: number; kcalOverride?: number }): number {
  return s.kcalOverride != null ? s.kcalOverride : s.estimatedKcal;
}

/** Eindeutige Trainingsenergie eines Tages – Duplikate (gleiche ID) werden nur einmal gezählt. */
export function trainingEnergyItems(workouts: Workout[], cardio: CardioSession[]): TrainingEnergyItem[] {
  const seen = new Set<string>();
  const items: TrainingEnergyItem[] = [];
  for (const w of workouts) {
    if (seen.has('w:' + w.id)) continue;
    seen.add('w:' + w.id);
    items.push({ id: w.id, kind: 'workout', label: w.name, kcal: sessionKcal(w), estimated: w.kcalOverride == null });
  }
  for (const c of cardio) {
    if (seen.has('c:' + c.id)) continue;
    seen.add('c:' + c.id);
    items.push({ id: c.id, kind: 'cardio', label: c.customName || c.activity, kcal: sessionKcal(c), estimated: c.kcalOverride == null });
  }
  return items;
}

/**
 * Alltagsschritte, die der Aktivitätsfaktor schon enthält (grobe Zuordnung nach Tudor-Locke:
 * sitzend < 5.000, leicht 5.000–7.500, mäßig 7.500–10.000, sehr aktiv 10.000–12.500, extrem > 12.500).
 */
export const STEP_BASELINE: Record<ActivityLevel, number> = { sedentary: 4000, light: 6000, moderate: 8500, active: 11000, very_active: 13500 };
/** Netto-Energie beim Gehen über dem Ruheumsatz: ≈ 0,5 kcal je kg Körpergewicht und km */
export const WALK_KCAL_PER_KG_KM = 0.5;
/** Schrittlänge ≈ 41,5 % der Körpergröße */
export const STRIDE_OF_HEIGHT = 0.415;

export interface StepsEnergy {
  steps: number;
  baseline: number;
  extraSteps: number;
  km: number;
  kcal: number;
}

export type StepsProfile = Pick<Profile, 'activityLevel' | 'heightCm' | 'stepCredit' | 'stepBaseline'>;

export const stepBaselineFor = (p: Pick<Profile, 'activityLevel' | 'stepBaseline'>) => p.stepBaseline ?? STEP_BASELINE[p.activityLevel];

/** Energie der Schritte über der Alltags-Basis des Aktivitätsfaktors (nur diese werden angerechnet). */
export function stepsEnergy(steps: number, p: Pick<Profile, 'activityLevel' | 'heightCm' | 'stepBaseline'>, weightKg: number): StepsEnergy {
  const baseline = stepBaselineFor(p);
  const extraSteps = Math.max(0, Math.round(steps) - baseline);
  const km = (extraSteps * (p.heightCm * STRIDE_OF_HEIGHT)) / 100 / 1000;
  return { steps: Math.round(steps), baseline, extraSteps, km: Math.round(km * 10) / 10, kcal: Math.round(WALK_KCAL_PER_KG_KM * weightKg * km) };
}

/** Schritte als Energieposten (oder null: abgeschaltet, kein Gewicht, nicht über der Basis) */
export function stepsEnergyItem(steps: number | undefined, p: StepsProfile | undefined, weightKg: number | undefined): TrainingEnergyItem | null {
  if (!p || p.stepCredit === false || !steps || !weightKg || !p.heightCm) return null;
  const e = stepsEnergy(steps, p, weightKg);
  if (e.kcal <= 0) return null;
  return { id: 'steps', kind: 'steps', label: `Schritte über Alltag (+${e.extraSteps.toLocaleString('de-DE')} ≈ ${e.km.toLocaleString('de-DE')} km)`, kcal: e.kcal, estimated: true };
}

/** Gewicht an einem Tag: letzte Messung bis dahin, sonst die früheste */
export function weightAt(measurements: { date: string; weightKg?: number }[], date: string): number | undefined {
  const w = measurements.filter((m) => m.weightKg != null).sort((a, b) => a.date.localeCompare(b.date));
  return ([...w].reverse().find((m) => m.date <= date) ?? w[0])?.weightKg;
}

export interface CreditSettings {
  creditPct: number; // 0–100
  activityIncludesTraining: boolean;
  includedTrainingKcal: number; // bereits im Aktivitätsfaktor enthaltene kcal pro Trainingstag
}

export interface CreditResult {
  rawKcal: number;
  alreadyIncludedKcal: number;
  creditableKcal: number;
  creditedKcal: number;
}

/**
 * Anrechenbare Trainingsenergie:
 *  creditable = max(0, Σ Trainings-kcal − bereits im Aktivitätsfaktor enthaltene kcal) + Schritte über Basis
 *  credited   = creditable · Quote
 * (Schritte sind schon um die Alltags-Basis bereinigt und werden nicht nochmals gekürzt.)
 */
export function creditTrainingEnergy(items: TrainingEnergyItem[], s: CreditSettings): CreditResult {
  if (!(s.creditPct >= 0 && s.creditPct <= 100)) throw new ValidationError('Anrechnungsquote muss zwischen 0 und 100 % liegen.');
  const sum = (list: TrainingEnergyItem[]) => list.reduce((a, i) => a + Math.max(0, i.kcal), 0);
  const training = sum(items.filter((i) => i.kind !== 'steps'));
  const steps = sum(items.filter((i) => i.kind === 'steps'));
  const raw = training + steps;
  const included = s.activityIncludesTraining && training > 0 ? Math.max(0, s.includedTrainingKcal) : 0;
  const creditable = Math.max(0, training - included) + steps;
  return {
    rawKcal: Math.round(raw),
    alreadyIncludedKcal: Math.round(Math.min(training, included)),
    creditableKcal: Math.round(creditable),
    creditedKcal: Math.round((creditable * s.creditPct) / 100),
  };
}

export interface DayBudget {
  target: number;
  eaten: number;
  credited: number;
  remaining: number;
}

/** Verbleibend = Ziel + anerkannte Trainingsenergie − Gegessenes. */
export function dayBudget(target: number, eaten: number, credited: number): DayBudget {
  return { target, eaten: Math.round(eaten), credited, remaining: Math.round(target + credited - eaten) };
}

export interface MacroTargets {
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** zusätzliche Gramm durch Training */
  extra: { proteinG: number; carbsG: number; fatG: number };
}

/**
 * Makroziele eines Trainingstags: die angerechneten Trainings-kcal werden verteilt – 70 % Kohlenhydrate
 * (Energie fürs Training), 15 % Protein (Regeneration), 15 % Fett.
 */
export function trainingDayMacros(goal: Pick<GoalVersion, 'proteinG' | 'carbsG' | 'fatG'>, creditedKcal: number): MacroTargets {
  const k = Math.max(0, creditedKcal);
  const extra = { proteinG: Math.round((k * 0.15) / 4), carbsG: Math.round((k * 0.7) / 4), fatG: Math.round((k * 0.15) / 9) };
  return { proteinG: goal.proteinG + extra.proteinG, carbsG: goal.carbsG + extra.carbsG, fatG: goal.fatG + extra.fatG, extra };
}

/** Ziel, das an einem Datum galt (letzte Version mit effectiveFrom ≤ Datum). */
export function goalForDate(goals: GoalVersion[], date: string): GoalVersion | undefined {
  let found: GoalVersion | undefined;
  for (const g of goals) {
    if (g.effectiveFrom <= date && (!found || g.effectiveFrom > found.effectiveFrom || (g.effectiveFrom === found.effectiveFrom && (g.id ?? 0) > (found.id ?? 0)))) found = g;
  }
  return found;
}
