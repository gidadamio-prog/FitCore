// Fund-Anzeige eines Schmiede-Rezepts (Truhe, Kampf, Boss)
import { recipeName, recipeStat, affixById } from '@/domain/affixes';
import { RecipeScroll } from './RecipeScroll';

export function RecipeFound({ id }: { id: string }) {
  const stat = recipeStat(id);
  if (!stat) return null;
  return (
    <div className="loot-rise mt-3 flex items-center justify-center gap-3 rounded-2xl bg-gold/10 p-2 ring-1 ring-gold/40" data-testid="recipe-found">
      <RecipeScroll stat={stat} size={72} />
      <div className="text-left">
        <div className="text-[10px] uppercase tracking-[0.2em] text-gold">Rezept gefunden</div>
        <div className="font-brand text-base font-bold">{recipeName(id)}</div>
        <div className="text-xs opacity-80">Schmied kann jetzt auf {affixById(stat)!.label} umschmieden</div>
      </div>
    </div>
  );
}
