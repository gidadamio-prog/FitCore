// Station „Obstkorb“: mindestens eine Portion Obst am Tag. Obst aus dem Tagebuch zählt automatisch;
// Schnell-Buttons buchen ein Stück als Snack, „Anderes Obst“ zählt ohne Tagebuch-Eintrag.
import { useLiveQuery } from 'dexie-react-hooks';
import { Apple, Minus, Plus } from 'lucide-react';
import { Button, Progress, fmt } from '@/components/ui';
import { SceneCard, SceneValue, StationTile } from './Lager';
import type { StationState } from '@/domain/lager';
import { db } from '@/data/db';
import { addEntry } from '@/data/nutritionRepo';
import { setSetting } from '@/data/profileRepo';
import { BASIC_BY_ID } from '@/data/basicFoods';
import { fruitByDay } from '@/domain/fruit';
import { toast } from '@/stores/ui';
import { sfx } from '@/audio/sfx';
import type { StreakInfo } from '@/domain/gamification';

/** Häufiges Obst zum schnellen Buchen (eine übliche Portion) */
const QUICK: { id: string; label: string; emoji: string }[] = [
  { id: 'basic:apfel', label: 'Apfel', emoji: '🍎' },
  { id: 'basic:banane', label: 'Banane', emoji: '🍌' },
  { id: 'basic:mandarine', label: 'Mandarine', emoji: '🍊' },
  { id: 'basic:heidelbeeren', label: 'Beeren', emoji: '🫐' },
];

const mealNow = () => {
  const h = new Date().getHours();
  return h < 10 ? 'breakfast' : 'snack';
};

export function useFruitToday(date: string) {
  return useLiveQuery(async () => {
    const [entries, rec] = await Promise.all([db.diary.where('date').equals(date).toArray(), db.recovery.get(date)]);
    return fruitByDay(entries, rec ? [rec] : []).get(date) ?? { auto: 0, manual: 0, total: 0, foods: [] };
  }, [date]);
}

async function setManual(date: string, delta: number) {
  const cur = (await db.recovery.get(date)) ?? { id: date, date };
  await db.recovery.put({ ...cur, fruit: Math.max(0, (cur.fruit ?? 0) + delta) });
}

async function quickAdd(date: string, id: string, label: string) {
  const food = BASIC_BY_ID.get(id);
  const sv = food?.servings[0];
  if (!food || !sv) return;
  await addEntry({ date, meal: mealNow(), food, amount: 1, unit: 'serving', servingLabel: sv.label, servingGrams: sv.grams });
  sfx('item', 'common');
  toast(`${label} gebucht (${Math.round(sv.grams)} g)`, 'success');
}

export function FruitStation({ date, goal, st, open, onToggle, streak }: { date: string; goal: number; st: StationState; open: boolean; onToggle: (o: boolean) => void; streak?: StreakInfo }) {
  const f = useFruitToday(date);
  const total = f?.total ?? 0;
  const hit = total >= goal;
  const sub = hit ? '✓ Obst-Ziel erreicht' : total ? `noch ${goal - total} Portion${goal - total === 1 ? '' : 'en'}` : 'Noch kein Obst heute';
  if (!open)
    return (
      <StationTile
        st={st}
        onOpen={() => onToggle(true)}
        testId="station-obst"
        value={
          <>
            <span data-testid="fruit-today">{total}</span>/{goal}
          </>
        }
        sub={sub}
        action={
          <Button size="sm" variant="secondary" className="w-full" aria-label="Apfel buchen" onClick={() => void quickAdd(date, 'basic:apfel', 'Apfel')}>
            <Apple className="h-4 w-4" /> Apfel
          </Button>
        }
      />
    );
  return (
    <SceneCard
      st={st}
      onClose={() => onToggle(false)}
      className="col-span-2 md:col-span-3"
      testId="station-obst"
      overlay={<SceneValue value={String(total)} unit={`von ${goal} Portion${goal === 1 ? '' : 'en'}`} sub={sub} testId="fruit-today" />}
    >
      <Progress value={Math.min(total, goal)} max={goal} label="Obst-Ziel" />
      {f && f.foods.length > 0 && <p className="mt-2 text-xs text-muted">Aus dem Tagebuch: {f.foods.join(', ')}</p>}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {QUICK.map((q) => (
          <Button key={q.id} variant="secondary" className="flex-col gap-0 px-1 py-2 text-xs" style={{ height: 'auto' }} onClick={() => void quickAdd(date, q.id, q.label)} aria-label={`${q.label} buchen`}>
            <span className="text-xl" aria-hidden>
              {q.emoji}
            </span>
            {q.label}
          </Button>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl border p-2">
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-medium">Anderes Obst gegessen</div>
          <div className="text-xs text-muted">zählt ohne Tagebuch-Eintrag ({f?.manual ?? 0} heute)</div>
        </div>
        <Button size="icon" variant="ghost" aria-label="Anderes Obst: eine Portion weniger" disabled={!f?.manual} onClick={() => void setManual(date, -1)}>
          <Minus className="h-4 w-4" />
        </Button>
        <Button size="icon" variant="secondary" aria-label="Anderes Obst: eine Portion mehr" onClick={() => void setManual(date, 1)} data-testid="fruit-manual-plus">
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted">
        <span>
          Tagesziel:{' '}
          <Button size="sm" variant="ghost" aria-label="Obst-Ziel verringern" disabled={goal <= 1} onClick={() => void setSetting('fruitGoal', Math.max(1, goal - 1))}>
            −
          </Button>
          <b className="text-fg" data-testid="fruit-goal">
            {goal}
          </b>
          <Button size="sm" variant="ghost" aria-label="Obst-Ziel erhöhen" disabled={goal >= 5} onClick={() => void setSetting('fruitGoal', Math.min(5, goal + 1))}>
            +
          </Button>
          Portion{goal === 1 ? '' : 'en'}
        </span>
        {streak && streak.current > 0 && <span data-testid="fruit-streak">🍎 {fmt(streak.current)} {streak.current === 1 ? 'Tag' : 'Tage'} in Folge</span>}
      </div>
      <p className="mt-2 text-[11px] text-muted">Obst aus dem Tagebuch zählt automatisch (ab 50 g, eine Portion ≈ eine Handvoll). Saft, Kuchen oder Fruchtjoghurt zählen nicht.</p>
    </SceneCard>
  );
}
