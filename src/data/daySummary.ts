// Tageszusammenfassung: verbindet Ernährung, Ziele und Training zu einer gemeinsamen Energiebilanz.
import { db } from './db';
import { goalForDate, trainingEnergyItems, creditTrainingEnergy, dayBudget, trainingDayMacros, stepsEnergyItem, weightAt, type CreditResult, type DayBudget, type MacroTargets, type StepsProfile, type TrainingEnergyItem } from '@/domain/balance';
import { sumEntries, type NutrientSum } from '@/domain/nutrition';
import type { CardioSession, DiaryEntry, GoalVersion, Profile, Workout } from '@/domain/types';

export interface DaySummary {
  date: string;
  goal?: GoalVersion;
  entries: DiaryEntry[];
  sum: NutrientSum;
  workouts: Workout[];
  cardio: CardioSession[];
  training: TrainingEnergyItem[];
  credit: CreditResult;
  budget: DayBudget | null;
  /** Makroziele inkl. Trainingszuschlag (null = kein Ziel) */
  macros: MacroTargets | null;
  waterMl: number;
}

export function buildDaySummary(
  date: string,
  profile: (Pick<Profile, 'trainingCreditPct' | 'activityIncludesTraining' | 'includedTrainingKcal'> & Partial<StepsProfile>) | undefined,
  goals: GoalVersion[],
  entries: DiaryEntry[],
  workouts: Workout[],
  cardio: CardioSession[],
  waterMl = 0,
  steps?: { steps?: number; weightKg?: number },
): DaySummary {
  const goal = goalForDate(goals, date);
  const sum = sumEntries(entries);
  const stepItem = profile?.activityLevel && profile.heightCm ? stepsEnergyItem(steps?.steps, profile as StepsProfile, steps?.weightKg) : null;
  const training = [...trainingEnergyItems(workouts, cardio), ...(stepItem ? [stepItem] : [])];
  const credit = creditTrainingEnergy(training, {
    creditPct: profile?.trainingCreditPct ?? 0,
    activityIncludesTraining: profile?.activityIncludesTraining ?? false,
    includedTrainingKcal: profile?.includedTrainingKcal ?? 0,
  });
  return {
    date,
    goal,
    entries,
    sum,
    workouts,
    cardio,
    training,
    credit,
    budget: goal ? dayBudget(goal.calorieTarget, sum.totals.kcal, credit.creditedKcal) : null,
    macros: goal ? trainingDayMacros(goal, credit.creditedKcal) : null,
    waterMl,
  };
}

/** Schritte und Gewicht eines Tages für die Schritt-Anrechnung */
export async function loadStepsInput(date: string): Promise<{ steps?: number; weightKg?: number }> {
  const [rec, measurements] = await Promise.all([db.recovery.get(date), db.measurements.toArray()]);
  return { steps: rec?.steps, weightKg: weightAt(measurements, date) };
}

export async function loadDaySummary(date: string): Promise<DaySummary> {
  const [profile, goals, entries, workouts, cardio, water, steps] = await Promise.all([
    db.profile.get('me'),
    db.goals.toArray(),
    db.diary.where('date').equals(date).toArray(),
    db.workouts.where('date').equals(date).toArray(),
    db.cardio.where('date').equals(date).toArray(),
    db.water.where('date').equals(date).toArray(),
    loadStepsInput(date),
  ]);
  return buildDaySummary(date, profile, goals, entries, workouts, cardio, water.reduce((a, w) => a + w.ml, 0), steps);
}
