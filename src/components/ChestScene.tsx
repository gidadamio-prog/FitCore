// Truhe öffnen: Truhe fällt herab, ruckelt, Deckel springt auf – Licht, Funken, Münzen – dann erscheint die Beute Stück für Stück.
import { useEffect, useMemo, useState } from 'react';
import { Coins, Hammer, Sparkles } from 'lucide-react';
import { Button, cn, fmt } from './ui';
import { useBattle, type BattleScene } from '@/stores/battle';
import { useReducedMotion } from '@/hooks/motion';
import { matText } from '@/domain/forge';
import { RARITIES, RARITY_COLOR, RARITY_LABEL, itemById, itemRarity, type Rarity } from '@/domain/equipment';
import { RecipeFound } from './rpg/RecipeFound';
import { ItemIcon } from './rpg/Visuals';
import { sfx } from '@/audio/sfx';

type Scene = Extract<BattleScene, { kind: 'chest' }>;

/** Zeitplan (ms): fallen → ruckeln → aufspringen → Beute nacheinander */
const T_RATTLE = 650;
const T_OPEN = 1550;
const T_FIRST = 2150;
const T_EACH = 650;

export function ChestStage({ scene }: { scene: Scene }) {
  const close = useBattle((s) => s.close);
  const reduced = useReducedMotion();
  const { loot, denare, mats, pity, recipe } = scene.result;
  const items = useMemo(() => loot.map((id) => ({ id, def: itemById(id), rarity: itemRarity(id) })).filter((x) => x.def), [loot]);
  const best: Rarity = items.map((i) => i.rarity).sort((a, b) => RARITIES.indexOf(b) - RARITIES.indexOf(a))[0] ?? 'common';
  // Reihenfolge: Gegenstände, dann Denare/Material
  const total = items.length + 1;
  const [phase, setPhase] = useState<'drop' | 'rattle' | 'open'>(reduced ? 'open' : 'drop');
  const [shown, setShown] = useState(reduced ? total : 0);
  const done = shown >= total;
  const glow = RARITY_COLOR[best];

  useEffect(() => {
    if (reduced) {
      sfx('open');
      return;
    }
    const ts = [
      window.setTimeout(() => {
        setPhase('rattle');
        sfx('creak');
      }, T_RATTLE),
      window.setTimeout(() => {
        setPhase('open');
        sfx('open');
        navigator.vibrate?.([20, 30, 60]);
      }, T_OPEN),
    ];
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, [reduced]);

  useEffect(() => {
    if (reduced || phase !== 'open' || done) return;
    const t = window.setTimeout(
      () => {
        const next = items[shown];
        if (next) sfx('item', next.rarity);
        else if (denare > 0) sfx('coins', Math.min(10, 3 + denare / 15));
        setShown((s) => s + 1);
      },
      shown === 0 ? T_FIRST - T_OPEN : T_EACH,
    );
    return () => window.clearTimeout(t);
  }, [phase, shown, done, reduced, items, denare]);

  const skip = () => {
    setPhase('open');
    setShown(total);
  };

  // Funken und Münzen (einmal zufällig verteilt)
  const sparks = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        dx: `${Math.round((Math.random() - 0.5) * 320)}px`,
        dy: `${Math.round(-60 - Math.random() * 260)}px`,
        d: `${(Math.random() * 0.35).toFixed(2)}s`,
        t: `${(0.9 + Math.random() * 0.8).toFixed(2)}s`,
        s: 3 + Math.round(Math.random() * 5),
        gold: i % 3 !== 0,
      })),
    [],
  );
  const coins = useMemo(
    () =>
      Array.from({ length: denare > 0 ? Math.min(14, 4 + Math.round(denare / 12)) : 0 }, () => ({
        dx: `${Math.round((Math.random() - 0.5) * 300)}px`,
        dy: `${Math.round(-120 - Math.random() * 160)}px`,
        d: `${(0.05 + Math.random() * 0.4).toFixed(2)}s`,
        t: `${(1.2 + Math.random() * 0.6).toFixed(2)}s`,
      })),
    [denare],
  );
  const open = phase === 'open';

  return (
    <div className="battle fixed inset-0 z-[75] flex flex-col overflow-hidden text-white" role="dialog" aria-modal="true" aria-label={`Truhe: ${scene.title}`} data-testid="chest-scene" onClick={() => !done && skip()}>
      <div className="battle-bg absolute inset-0" aria-hidden />
      <div className="absolute inset-0 bg-black/40" aria-hidden />
      <div className="relative z-10 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="text-[11px] uppercase tracking-[0.2em] text-gold">{scene.regionName} · Truhe</div>
        <div className="font-brand text-2xl font-bold">{scene.title}</div>
        {!done && (
          <button className="mt-1 text-xs text-white/70 underline-offset-2 hover:underline" onClick={skip}>
            Überspringen
          </button>
        )}
      </div>

      {/* Truhe */}
      <div className={cn('relative z-10 mx-auto mt-[15vh] flex w-[min(62vw,260px)] flex-col items-center transition-transform duration-700', done && items.length > 1 && 'scale-90')}>
        {open && (
          <>
            <div
              className="chest-rays pointer-events-none absolute left-1/2 top-[45%] h-[150vmax] w-[150vmax]"
              style={{ background: `repeating-conic-gradient(from 0deg, ${glow}55 0deg 5deg, transparent 5deg 22deg)`, maskImage: 'radial-gradient(circle, black 0%, transparent 28%)', WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 28%)', transform: 'translate(-50%, -50%)' }}
              aria-hidden
            />
            {!reduced && <div className="chest-flash pointer-events-none absolute left-1/2 top-[40%] -ml-20 -mt-20 h-40 w-40 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${glow} 35%, transparent 70%)` }} aria-hidden />}
          </>
        )}
        <div className={cn('relative w-full', phase === 'drop' && 'chest-drop', phase === 'rattle' && 'chest-rattle')}>
          {/* Licht aus der offenen Truhe */}
          {open && <div className="chest-glow pointer-events-none absolute inset-x-[8%] top-[-6%] z-[5] h-[34%] rounded-[50%] blur-md" style={{ background: 'radial-gradient(ellipse at 50% 60%, #fff6d0 0%, #ffc14a 45%, transparent 75%)', mixBlendMode: 'screen' }} aria-hidden />}
          <div className="relative">
            <ChestBody open={open} />
            {/* Deckel liegt auf der Öffnung, Scharnier rechts */}
            <div className={cn('chest-lid absolute inset-x-0 z-10', open && 'is-open')} style={{ bottom: `${100 - (OPENING_Y / BODY_H) * 100}%` }}>
              <ChestLid />
            </div>
          </div>
          {open && !reduced && (
            <div className="pointer-events-none absolute left-1/2 top-[45%]" aria-hidden>
              {sparks.map((p, i) => (
                <span key={i} className="chest-spark absolute rounded-full" style={{ ['--dx' as string]: p.dx, ['--dy' as string]: p.dy, ['--d' as string]: p.d, ['--t' as string]: p.t, width: p.s, height: p.s, background: p.gold ? '#ffd65a' : glow, boxShadow: `0 0 ${p.s * 2}px ${p.gold ? '#ffb800' : glow}` }} />
              ))}
              {coins.map((p, i) => (
                <span key={`c${i}`} className="chest-coin absolute -ml-2 h-4 w-4 rounded-full border border-yellow-700 bg-gradient-to-br from-yellow-200 via-yellow-400 to-yellow-700" style={{ ['--dx' as string]: p.dx, ['--dy' as string]: p.dy, ['--d' as string]: p.d, ['--t' as string]: p.t }} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Beute */}
      <div className="relative z-10 mt-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" data-testid="chest-loot">
        <div className="flex min-h-[132px] flex-wrap items-end justify-center gap-3">
          {items.slice(0, shown).map(({ id, def, rarity }) => (
            <div key={id} className="loot-rise flex w-24 flex-col items-center gap-1" data-testid={`chest-item-${id}`}>
              <div className="relative flex h-20 w-20 items-center justify-center">
                <span className="rarity-rays" style={{ ['--rc' as string]: RARITY_COLOR[rarity], inset: '-25%', opacity: 0.45 }} />
                <ItemIcon item={def!} rarity={rarity} size={72} />
              </div>
              <span className="text-center text-[11px] font-semibold leading-tight">{def!.name}</span>
              <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: RARITY_COLOR[rarity] }}>
                {RARITY_LABEL[rarity]}
              </span>
            </div>
          ))}
        </div>
        {shown > items.length && (
          <div className="loot-rise mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm" data-testid="chest-extra">
            {denare > 0 && (
              <span className="flex items-center gap-1 font-semibold text-gold">
                <Coins className="h-4 w-4" /> +{fmt(denare)} Denare
              </span>
            )}
            {mats && matText(mats) && (
              <span className="flex items-center gap-1">
                <Hammer className="h-4 w-4 text-gold" /> {matText(mats)}
              </span>
            )}
            {pity && (
              <span className="flex items-center gap-1 text-gold">
                <Sparkles className="h-4 w-4" /> Glück des Tapferen
              </span>
            )}
          </div>
        )}
        {recipe && shown > items.length && <RecipeFound id={recipe} />}
        {items.length === 0 && shown > 0 && <p className="mt-1 text-center text-xs text-white/70">Diesmal keine Ausrüstung – aber gut gefüllte Beutel.</p>}
        <Button className={cn('mt-4 w-full transition-opacity', done ? 'opacity-100' : 'pointer-events-none opacity-0')} onClick={close} data-testid="chest-close" tabIndex={done ? 0 : -1}>
          Weiter
        </Button>
      </div>
    </div>
  );
}

/** Deckel: gewölbtes Holz mit Eisenbändern */
function ChestLid() {
  return (
    <svg viewBox="0 0 200 64" className="block w-full drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden>
      <defs>
        <linearGradient id="lidWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9a5a2c" />
          <stop offset="0.55" stopColor="#7a4220" />
          <stop offset="1" stopColor="#5a2f16" />
        </linearGradient>
        <linearGradient id="iron" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9c9cf" />
          <stop offset="0.5" stopColor="#7b7b85" />
          <stop offset="1" stopColor="#4a4a52" />
        </linearGradient>
      </defs>
      <path d="M8 62 L8 34 Q8 4 100 4 Q192 4 192 34 L192 62 Z" fill="url(#lidWood)" stroke="#3a1d0c" strokeWidth="2" />
      {[18, 30, 44].map((y) => (
        <path key={y} d={`M10 ${y + 2} Q100 ${y - 14} 190 ${y + 2}`} fill="none" stroke="#4a260f" strokeWidth="1.2" opacity="0.6" />
      ))}
      {[30, 170].map((x) => (
        <rect key={x} x={x - 8} y="6" width="16" height="57" rx="2" fill="url(#iron)" stroke="#2c2c31" />
      ))}
      <rect x="6" y="54" width="188" height="9" rx="2" fill="url(#iron)" stroke="#2c2c31" />
      {[30, 170].flatMap((x) => [16, 30, 44].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#e9e9ef" opacity="0.8" />))}
    </svg>
  );
}

const BODY_H = 124;
/** Unterkante des Deckels im Körper (viewBox-Einheiten) */
const OPENING_Y = 28;

/** Truhenkörper mit goldenem Schloss; offen: dunkles Inneres voller Gold */
function ChestBody({ open }: { open: boolean }) {
  return (
    <svg viewBox={`0 0 200 ${BODY_H}`} className="relative block w-full drop-shadow-[0_10px_12px_rgba(0,0,0,0.6)]" aria-hidden>
      <defs>
        <linearGradient id="bodyWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a4e26" />
          <stop offset="1" stopColor="#4e2912" />
        </linearGradient>
        <linearGradient id="iron2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9c9cf" />
          <stop offset="0.5" stopColor="#7b7b85" />
          <stop offset="1" stopColor="#4a4a52" />
        </linearGradient>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2a8" />
          <stop offset="0.45" stopColor="#e0a92e" />
          <stop offset="1" stopColor="#8a5a10" />
        </linearGradient>
      </defs>
      {open && (
        <g>
          {/* Inneres: dunkle Öffnung, randvoll mit Münzen */}
          <path d="M14 30 L22 6 H178 L186 30 Z" fill="#1c0e05" stroke="#3a1d0c" strokeWidth="1.5" />
          {[
            [36, 22], [58, 18], [80, 21], [102, 16], [124, 20], [146, 17], [166, 22], [48, 26], [92, 26], [136, 26], [70, 13], [114, 12], [156, 13],
          ].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="9" ry="5" fill="url(#gold)" stroke="#7a4a08" strokeWidth="0.8" />
          ))}
        </g>
      )}
      <rect x="8" y="26" width="184" height="94" rx="4" fill="url(#bodyWood)" stroke="#3a1d0c" strokeWidth="2" />
      {[50, 72, 94].map((y) => (
        <line key={y} x1="10" y1={y} x2="190" y2={y} stroke="#3e1f0b" strokeWidth="1.2" opacity="0.6" />
      ))}
      {[30, 170].map((x) => (
        <rect key={x} x={x - 8} y="26" width="16" height="94" rx="2" fill="url(#iron2)" stroke="#2c2c31" />
      ))}
      <rect x="6" y="25" width="188" height="9" rx="2" fill="url(#iron2)" stroke="#2c2c31" />
      <rect x="6" y="112" width="188" height="9" rx="2" fill="url(#iron2)" stroke="#2c2c31" />
      {/* Schloss */}
      <path d="M84 34 h32 v26 q0 12 -16 16 q-16 -4 -16 -16 z" fill="url(#gold)" stroke="#6b4308" strokeWidth="1.5" />
      <circle cx="100" cy="50" r="4" fill="#3a2205" />
      <path d="M98 51 h4 l1 9 h-6 z" fill="#3a2205" />
      {[30, 170].flatMap((x) => [44, 68, 92].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#e9e9ef" opacity="0.8" />))}
    </svg>
  );
}
