import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { showChest } from '@/stores/battle';
import { armorItemId } from '@/domain/armor';
import { renderSfx } from '@/audio/sfx';
import { ALL_THEMES, renderTheme } from '@/audio/music';
import { HeroFigure, type WornArmor } from '@/components/rpg/Visuals';
import { BODY_TYPES, type BodyTypeId } from '@/domain/bodyType';
import { weaponById } from '@/domain/weapons';

/** Prüfansicht: alle Grundkörper mit einer Ausrüstung (…/#/vorschau?main=waffe-schwert-03&off=waffe-schild-05&set=12). */
export function Vorschau() {
  const [q] = useSearchParams();
  const set = q.get('set');
  const idx = set == null ? null : Number(set);
  const armor: WornArmor = { head: q.get('kopf') === '1' ? idx : null, chest: idx, hands: idx, legs: idx, feet: idx, main: q.get('main'), off: q.get('off') };
  const title = [armor.main, armor.off].map((id) => weaponById(id)?.name).filter(Boolean).join(' + ');
  const chest = q.get('truhe');
  useEffect(() => {
    // Prüfhilfe: Ton offline rendern (Pegel-Test)
    (window as unknown as Record<string, unknown>).__fitcoreAudioTest = { renderSfx, renderTheme, ALL_THEMES };
    if (chest) showChest(DEMO_CHEST[chest] ?? DEMO_CHEST['1']!, 'Truhe am Wegrand', 'Arvernerhöhen');
  }, [chest]);
  return (
    <div className="space-y-2" data-testid="vorschau">
      <div className="text-sm font-semibold">{title || 'Ohne Waffe'}</div>
      <div className="grid grid-cols-4 gap-1">
        {BODY_TYPES.map((b) => (
          <div key={b.id} className="flex flex-col items-center rounded-lg bg-fg/[0.04]">
            <HeroFigure bodyType={b.id as BodyTypeId} armor={armor} look={{}} width={88} />
            <span className="text-[9px] text-muted">{b.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Beispiel-Beute für die Truhen-Vorschau (…/#/vorschau?truhe=1|2|3) */
const DEMO_CHEST: Record<string, Parameters<typeof showChest>[0]> = {
  '1': { loot: [armorItemId(12, 'chest'), 'waffe-schwert-04'], denare: 46, mats: { eisen: 3, silber: 1 }, pity: false },
  '2': { loot: [], denare: 30, mats: { eisen: 2 } },
  '3': { loot: [armorItemId(31, 'head'), 'waffe-boss-01', armorItemId(25, 'legs')], denare: 120, mats: { eisen: 4, silber: 2, gold: 1 }, pity: true },
};
