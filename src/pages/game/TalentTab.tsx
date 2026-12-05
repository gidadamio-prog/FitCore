// Talentbaum: Start in der Mitte, sechs Klassenrichtungen. Knoten planen, dann übernehmen; Fähigkeiten in Plätze legen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, Coins, Crown, Lock, Map as MapIcon, Minus, Plus, Route, RotateCcw, TrendingUp, Undo2, X, Crosshair, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, CardTitle, cn, fmt } from '@/components/ui';
import { useSettings } from '@/hooks/data';
import { denare } from '@/domain/rpg';
import type { GameState } from '@/domain/gamification';
import { heroTalents } from '@/domain/gear';
import {
  MOD_KEYS,
  MOD_LABEL,
  SLOT_LEVEL4,
  START_TALENT,
  TALENT_CLASSES,
  TALENT_TREE,
  TIER_LEVEL,
  canAllocate,
  canRemove,
  combatClass,
  keystoneById,
  respecCost,
  skillById,
  skillSlots,
  sumMods,
  talentById,
  talentClass,
  talentBudget,
  talentPoints,
  pathTo,
  rankCounts,
  SKILL_RANK_BONUS,
  unlockedSkills,
  activeKeystones,
  modsText,
  type SkillId,
  type TalentNode,
} from '@/domain/talents';
import { extraPrices, learnTalents, resetTalents, setSkills, talentResets } from '@/data/arena';
import { confirmDialog, toast } from '@/stores/ui';
import { sfx } from '@/audio/sfx';
import { CLASS_ICON, KEYSTONE_ICON, SKILL_ICON } from '@/components/rpg/talentIcons';
import { REGIONS } from '@/domain/world';
import { TRIAL_NODES, regionTrials, trialProgress } from '@/domain/trials';
import { TrialArt } from '@/components/rpg/TrialArt';
import { today } from '@/domain/dates';

const pct = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 1000) / 10} %`;

const KIND_LABEL: Record<TalentNode['kind'], string> = {
  start: 'Ursprung',
  klein: 'Talent',
  bruecke: 'Brücke',
  notable: 'Großes Talent',
  faehigkeit: 'Fähigkeit',
  meister: 'Meisterschaft',
  schlussstein: 'Schlussstein',
};

const nodeColor = (n: TalentNode) => (n.cls.length ? talentClass(n.cls[0]!).color : '#d4a64a');

export function TalentTab({ game }: { game: GameState }) {
  const { hero, purchases } = useSettings();
  const level = game.level.level;
  const bonus = game.talentBonus;
  const saved = useMemo(() => (hero ? heroTalents(hero, level, bonus.total) : null), [hero, level, bonus.total]);
  const [draft, setDraft] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [jump, setJump] = useState<{ x: number; y: number; w: number; n: number } | null>(null);
  if (!hero || !saved) return <p className="text-sm text-muted">Erschaffe zuerst deinen Helden – dann wächst mit jeder Stufe dein Talentbaum.</p>;
  const all = [...saved.talents, ...draft];
  const points = talentBudget(level, bonus.total);
  const free = points - all.length;
  const cls = combatClass(all);
  const coins = denare(game.xp, purchases, game.bonusDenare, extraPrices(purchases)).balance;
  const resetPrice = respecCost(saved.talents.length, talentResets(purchases));

  const commit = async () => {
    setBusy(true);
    try {
      const r = await learnTalents(draft, game);
      setDraft([]);
      sfx('celebrate');
      toast(r.newSkills.length ? `Gelernt! Neue Fähigkeit: ${r.newSkills.map((x) => skillById(x)!.name).join(', ')}` : `${r.learned} Punkt${r.learned === 1 ? '' : 'e'} vergeben`, 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    const ok = await confirmDialog({
      title: 'Talente neu verteilen?',
      text: `Alle ${saved.talents.length} Punkte werden zurückgesetzt und kommen zurück. ${resetPrice ? `Kosten: ${resetPrice} Denare (du hast ${fmt(coins)}).` : 'Das erste Mal ist kostenlos.'}`,
      confirmLabel: 'Neu verteilen',
      danger: true,
    });
    if (!ok) return;
    try {
      await resetTalents(game);
      setDraft([]);
      toast('Talentbaum zurückgesetzt', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <Card data-testid="talent-head">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-muted">Kampfklasse</div>
            <div className="flex items-center gap-2 font-brand text-xl font-bold" data-testid="combat-class">
              {cls.main && (() => {
                const I = CLASS_ICON[cls.main];
                return <I className="h-5 w-5" style={{ color: talentClass(cls.main).color }} />;
              })()}
              {cls.name}
            </div>
            <div className="text-xs text-muted">{cls.main ? talentClass(cls.main).motto : 'Wähle eine Richtung im Baum – daraus wird deine Kampfklasse.'}</div>
          </div>
          <div className={cn('shrink-0 rounded-2xl px-3 py-1.5 text-center', free > 0 ? 'bg-gold/15 ring-1 ring-gold/40' : 'bg-fg/[0.05]')}>
            <div className={cn('font-brand text-2xl font-bold tabular-nums', free > 0 && 'text-gold')} data-testid="talent-points">
              {free}
            </div>
            <div className="text-[11px] text-muted">Punkte frei</div>
          </div>
        </div>
        <PointSources level={level} boss={bonus.boss} trials={bonus.trials} used={all.length} total={points} />
        <ClassBar counts={cls.counts} onJump={(id) => {
          const c = talentClass(id);
          const t = (c.angle * Math.PI) / 180;
          setJump({ x: Math.cos(t) * 400, y: Math.sin(t) * 400, w: 720, n: Date.now() });
        }} />
        <TalentSummary ids={all} />
      </Card>

      <Card className="p-0">
        <TreeView all={all} saved={saved.talents} draft={draft} level={level} sel={sel} onSelect={setSel} jump={jump} />
        <Legend />
        {draft.length > 0 && (
          <div className="flex items-center gap-2 border-t bg-gold/[0.06] px-3 py-2" data-testid="talent-draft">
            <span className="flex-1 text-sm">
              <b>{draft.length}</b> geplant
            </span>
            <Button size="sm" variant="ghost" onClick={() => setDraft([])}>
              <Undo2 className="h-4 w-4" /> Verwerfen
            </Button>
            <Button size="sm" disabled={busy} onClick={commit} data-testid="talent-commit">
              <Check className="h-4 w-4" /> Übernehmen
            </Button>
          </div>
        )}
        <NodeDetail
          id={sel}
          all={all}
          saved={saved.talents}
          draft={draft}
          level={level}
          bonus={bonus.total}
          free={free}
          onAdd={(ids) => {
            setDraft((d) => [...d, ...ids]);
            sfx('item');
          }}
          onRemove={(id) =>
            setDraft((d) => {
              const i = d.lastIndexOf(id);
              return i < 0 ? d : [...d.slice(0, i), ...d.slice(i + 1)];
            })
          }
        />
      </Card>

      <SkillSlots game={game} talents={saved.talents} skills={saved.skills} level={level} />

      <TrialsOverview game={game} />

      <Card className="flex items-center justify-between gap-3">
        <div className="text-sm">
          <div className="font-semibold">Neu verteilen</div>
          <div className="text-xs text-muted">{resetPrice ? `${resetPrice} Denare (10 je Punkt)` : 'Das erste Mal kostenlos'}</div>
        </div>
        <Button size="sm" variant="secondary" disabled={!saved.talents.length} onClick={reset} data-testid="talent-reset">
          <RotateCcw className="h-4 w-4" /> Zurücksetzen
          {resetPrice > 0 && (
            <span className="ml-1 flex items-center gap-0.5 text-xs">
              <Coins className="h-3 w-3 text-gold" />
              {resetPrice}
            </span>
          )}
        </Button>
      </Card>
    </div>
  );
}

/** Woher die Punkte kommen: Stufen, Bosse, Prüfungen – und wie viele vergeben sind */
function PointSources({ level, boss, trials, used, total }: { level: number; boss: number; trials: number; used: number; total: number }) {
  const items = [
    { icon: TrendingUp, label: 'Stufen', value: talentPoints(level), hint: `Stufe ${level} + 1` },
    { icon: Crown, label: 'Bosse', value: boss, hint: '2 je Hauptstadt' },
    { icon: Sparkles, label: 'Prüfungen', value: trials, hint: `${trials}/${TRIAL_NODES.size} auf der Karte` },
  ];
  return (
    <div className="mt-3" data-testid="talent-sources">
      <div className="grid grid-cols-3 gap-1.5">
        {items.map(({ icon: I, label, value, hint }) => (
          <div key={label} className="rounded-xl bg-fg/[0.04] px-2 py-1.5" data-testid={`talent-source-${label.toLowerCase()}`}>
            <div className="flex items-center gap-1 text-[11px] text-muted">
              <I className="h-3.5 w-3.5 text-gold" /> {label}
            </div>
            <div className="font-brand text-lg font-bold tabular-nums">+{value}</div>
            <div className="truncate text-[10px] text-muted">{hint}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fg/10">
          <div className="h-full bg-gold" style={{ width: `${Math.min(100, (used / Math.max(1, total)) * 100)}%` }} />
        </div>
        <span className="tabular-nums">
          {used}/{total} vergeben
        </span>
      </div>
    </div>
  );
}

/** Sechs Richtungen mit investierten Punkten – antippen springt im Baum dorthin */
function ClassBar({ counts, onJump }: { counts: Record<string, number>; onJump: (id: TalentNode['cls'][number]) => void }) {
  const max = Math.max(1, ...Object.values(counts));
  return (
    <div className="mt-3 grid grid-cols-6 gap-1" data-testid="talent-classes">
      {TALENT_CLASSES.map((c) => {
        const I = CLASS_ICON[c.id];
        const n = counts[c.id] ?? 0;
        return (
          <button key={c.id} type="button" onClick={() => onJump(c.id)} className="flex flex-col items-center gap-0.5 rounded-lg py-1 hover:bg-fg/[0.05]" aria-label={`${c.name} im Baum zeigen`} data-testid={`talent-jump-${c.id}`}>
            <I className="h-4 w-4" style={{ color: c.color }} />
            <div className="h-1 w-full overflow-hidden rounded-full bg-fg/10">
              <div className="h-full" style={{ width: `${(n / max) * 100}%`, background: c.color }} />
            </div>
            <span className="text-[9px] leading-tight tracking-tight text-muted">{c.id === 'hexer' ? 'Hexer' : c.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function TalentSummary({ ids }: { ids: string[] }) {
  const m = sumMods(ids);
  const keys = MOD_KEYS.filter((k) => m[k]);
  if (!keys.length) return <p className="mt-2 text-xs text-muted">Tippe im Baum auf einen leuchtenden Knoten neben der Mitte – oder auf ein fernes Ziel und lass dir den Weg planen.</p>;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" data-testid="talent-summary">
      {keys.map((k) => (
        <Badge key={k} tone="accent">
          {pct(m[k])} {MOD_LABEL[k]}
        </Badge>
      ))}
    </div>
  );
}

function Legend() {
  const sw = 'h-3.5 w-3.5 shrink-0';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-3 py-1.5 text-[10px] text-muted" data-testid="talent-legend">
      <span className="flex items-center gap-1"><svg viewBox="0 0 14 14" className={sw}><circle cx="7" cy="7" r="4" fill="#3a3346" stroke="#aaa" strokeWidth="1.5" /></svg>Talent</span>
      <span className="flex items-center gap-1"><svg viewBox="0 0 14 14" className={sw}><circle cx="7" cy="7" r="6" fill="#3a3346" stroke="#aaa" strokeWidth="1.5" /></svg>Großes Talent</span>
      <span className="flex items-center gap-1"><svg viewBox="0 0 14 14" className={sw}><rect x="3" y="3" width="8" height="8" transform="rotate(45 7 7)" fill="#3a3346" stroke="#aaa" strokeWidth="1.5" /></svg>Fähigkeit (bis 3 Ränge)</span>
      <span className="flex items-center gap-1"><svg viewBox="0 0 14 14" className={sw}><path d={hexPath(7, 7, 6)} fill="#3a3346" stroke="#aaa" strokeWidth="1.5" /></svg>Meisterschaft (bis 5)</span>
      <span className="flex items-center gap-1"><svg viewBox="0 0 14 14" className={sw}><circle cx="7" cy="7" r="5" fill="#3a3346" stroke="#aaa" strokeWidth="1.5" /><circle cx="7" cy="7" r="6.5" fill="none" stroke="#aaa" strokeWidth="0.8" /></svg>Schlussstein</span>
    </div>
  );
}

const hexPath = (x: number, y: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${i ? 'L' : 'M'}${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ') + ' Z';

// ---------------------------------------------------------------------------
// Baum mit Verschieben und Zoomen
// ---------------------------------------------------------------------------

const EDGES = (() => {
  const out: [TalentNode, TalentNode][] = [];
  for (const n of TALENT_TREE) for (const l of n.links) if (n.id < l) out.push([n, talentById(l)!]);
  return out;
})();

/** Ringe der Mindeststufen (Tiefe × 46) */
const RINGS = [
  { r: 8 * 46, label: `ab Stufe ${TIER_LEVEL[2]}` },
  { r: 12 * 46, label: `ab Stufe ${TIER_LEVEL[3]}` },
  { r: 16 * 46, label: `ab Stufe ${TIER_LEVEL.keystone}` },
];

const wedge = (angle: number, r0: number, r1: number) => {
  const a = ((angle - 30) * Math.PI) / 180;
  const b = ((angle + 30) * Math.PI) / 180;
  const p = (r: number, t: number) => `${(Math.cos(t) * r).toFixed(0)} ${(Math.sin(t) * r).toFixed(0)}`;
  return `M${p(r0, a)} L${p(r1, a)} A${r1} ${r1} 0 0 1 ${p(r1, b)} L${p(r0, b)} A${r0} ${r0} 0 0 0 ${p(r0, a)} Z`;
};

type NodeState = 'learned' | 'draft' | 'open' | 'level' | 'closed';

function TreeView({ all, saved, draft, level, sel, onSelect, jump }: { all: string[]; saved: string[]; draft: string[]; level: number; sel: string | null; onSelect: (id: string) => void; jump: { x: number; y: number; w: number; n: number } | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, w: 560 });
  const [aspect, setAspect] = useState(1.1);
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const pinch = useRef<{ d: number; w: number } | null>(null);
  useEffect(() => {
    if (jump) setView({ x: clampXY(jump.x), y: clampXY(jump.y), w: clampW(jump.w) });
  }, [jump]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAspect(el.clientHeight / Math.max(1, el.clientWidth)));
    ro.observe(el);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => ({ ...v, w: clampW(v.w * (e.deltaY > 0 ? 1.12 : 0.89)) }));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', wheel);
    };
  }, []);
  const have = useMemo(() => new Set([START_TALENT, ...all]), [all]);
  const ranks = useMemo(() => rankCounts(all), [all]);
  const savedSet = useMemo(() => new Set(saved), [saved]);
  const draftSet = useMemo(() => new Set(draft), [draft]);
  const stateOf = (n: TalentNode): NodeState => {
    if (n.kind === 'start' || savedSet.has(n.id)) return 'learned';
    if (draftSet.has(n.id)) return 'draft';
    if (!n.links.some((l) => have.has(l))) return 'closed';
    return n.minLevel > level ? 'level' : 'open';
  };
  // Weg zum gewählten Knoten (Vorschau)
  const preview = useMemo(() => {
    if (!sel || have.has(sel)) return new Set<string>();
    const p = pathTo(sel, all, level);
    return new Set(p ?? []);
  }, [sel, all, level, have]);
  const labels = view.w <= 1000;
  const h = view.w * aspect;
  const scale = () => view.w / Math.max(1, box.current?.clientWidth ?? 1);
  return (
    <div className="relative">
      <div
        ref={box}
        className="relative h-[58vh] max-h-[560px] min-h-[340px] touch-none select-none overflow-hidden rounded-t-2xl bg-[radial-gradient(circle_at_center,#2a2238_0%,#15121c_70%)]"
        data-testid="talent-tree"
        onPointerDown={(e) => {
          try {
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          } catch {
            // ohne Capture geht es auch
          }
          ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          moved.current = 0;
          if (ptrs.current.size === 2) {
            const [a, b] = [...ptrs.current.values()];
            pinch.current = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), w: view.w };
          }
        }}
        onPointerMove={(e) => {
          const p = ptrs.current.get(e.pointerId);
          if (!p) return;
          const dx = e.clientX - p.x;
          const dy = e.clientY - p.y;
          ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          moved.current += Math.abs(dx) + Math.abs(dy);
          if (ptrs.current.size === 2 && pinch.current) {
            const [a, b] = [...ptrs.current.values()];
            const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
            // Werte jetzt lesen: der Updater läuft später, dann kann der Pinch schon vorbei sein
            const w = clampW((pinch.current.w * pinch.current.d) / Math.max(1, d));
            setView((v) => ({ ...v, w }));
          } else if (ptrs.current.size === 1 && !pinch.current) {
            const s = scale();
            setView((v) => ({ ...v, x: clampXY(v.x - dx * s), y: clampXY(v.y - dy * s) }));
          }
        }}
        onPointerUp={(e) => {
          ptrs.current.delete(e.pointerId);
          if (ptrs.current.size < 2) pinch.current = null;
        }}
        onPointerCancel={(e) => {
          ptrs.current.delete(e.pointerId);
          if (ptrs.current.size < 2) pinch.current = null;
        }}
      >
        <svg viewBox={`${view.x - view.w / 2} ${view.y - h / 2} ${view.w} ${h}`} className="h-full w-full" role="img" aria-label="Talentbaum">
          {/* Klassenfelder */}
          {TALENT_CLASSES.map((c) => (
            <path key={`w-${c.id}`} d={wedge(c.angle, 40, 860)} fill={c.color} opacity={0.07} />
          ))}
          {/* Stufen-Ringe */}
          {RINGS.map((g) => (
            <g key={g.r} pointerEvents="none">
              <circle r={g.r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={2} strokeDasharray="6 10" />
              <text x={g.r + 6} y={-6} fontSize={14} fill="rgba(255,255,255,0.4)">
                {g.label}
              </text>
            </g>
          ))}
          {TALENT_CLASSES.map((c) => {
            const t = (c.angle * Math.PI) / 180;
            const I = CLASS_ICON[c.id];
            return (
              <g key={c.id} opacity={0.9} pointerEvents="none">
                <I x={Math.cos(t) * 820 - 16} y={Math.sin(t) * 820 - 34} width={32} height={32} color={c.color} />
                <text x={Math.cos(t) * 820} y={Math.sin(t) * 820 + 18} textAnchor="middle" className="font-brand" fontSize={22} fontWeight={700} fill={c.color}>
                  {c.name}
                </text>
              </g>
            );
          })}
          {EDGES.map(([a, b]) => {
            const on = have.has(a.id) && have.has(b.id);
            const planned = on && (draftSet.has(a.id) || draftSet.has(b.id)) && !(savedSet.has(a.id) && savedSet.has(b.id));
            const path = (preview.has(a.id) || have.has(a.id)) && (preview.has(b.id) || have.has(b.id)) && (preview.has(a.id) || preview.has(b.id));
            const near = have.has(a.id) || have.has(b.id);
            return (
              <line
                key={`${a.id}-${b.id}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={path ? '#9fd3ff' : planned ? '#ffe39a' : on ? '#e8c26a' : near ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.12)'}
                strokeWidth={on || path ? 5 : 3}
                strokeDasharray={path || planned ? '8 6' : undefined}
                strokeLinecap="round"
              />
            );
          })}
          {TALENT_TREE.map((n) => (
            <NodeShape
              key={n.id}
              n={n}
              st={stateOf(n)}
              rank={ranks.get(n.id) ?? 0}
              sel={sel === n.id}
              onPath={preview.has(n.id)}
              label={labels}
              onClick={() => {
                if (moved.current > 8) return;
                onSelect(n.id);
              }}
            />
          ))}
        </svg>
      </div>
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <Button size="icon" variant="secondary" className="bg-black/40 text-white" aria-label="Hineinzoomen" onClick={() => setView((v) => ({ ...v, w: clampW(v.w * 0.75) }))}>
          <Plus className="h-4 w-4" />
        </Button>
        <Button size="icon" variant="secondary" className="bg-black/40 text-white" aria-label="Herauszoomen" onClick={() => setView((v) => ({ ...v, w: clampW(v.w * 1.33) }))}>
          <Minus className="h-4 w-4" />
        </Button>
        <Button size="icon" variant="secondary" className="bg-black/40 text-white" aria-label="Zur Mitte" onClick={() => setView({ x: 0, y: 0, w: 560 })}>
          <Crosshair className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

const clampW = (w: number) => Math.max(220, Math.min(1900, w));
const clampXY = (v: number) => Math.max(-900, Math.min(900, v));

function NodeShape({ n, st, rank, sel, onPath, label, onClick }: { n: TalentNode; st: NodeState; rank: number; sel: boolean; onPath: boolean; label: boolean; onClick: () => void }) {
  const color = nodeColor(n);
  const on = st === 'learned' || st === 'draft';
  const r = n.kind === 'start' ? 22 : n.kind === 'schlussstein' ? 24 : n.kind === 'faehigkeit' ? 19 : n.kind === 'meister' ? 16 : n.kind === 'notable' ? 15 : 10;
  const fill = on ? color : st === 'open' ? '#3a3346' : '#221d2b';
  const stroke = sel ? '#ffffff' : onPath ? '#9fd3ff' : st === 'draft' ? '#ffe39a' : on ? '#e8c26a' : st === 'open' ? color : 'rgba(255,255,255,0.25)';
  const Icon = n.skill ? SKILL_ICON[n.skill] : n.keystone ? KEYSTONE_ICON[n.keystone] : n.kind === 'start' ? Sparkles : null;
  const sw = sel ? 4 : n.kind === 'schlussstein' ? 4 : 3;
  const shape =
    n.kind === 'faehigkeit' ? (
      <rect x={n.x - r * 0.8} y={n.y - r * 0.8} width={r * 1.6} height={r * 1.6} rx={5} transform={`rotate(45 ${n.x} ${n.y})`} fill={fill} stroke={stroke} strokeWidth={sw} />
    ) : n.kind === 'meister' ? (
      <path d={hexPath(n.x, n.y, r)} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={st === 'draft' ? '5 3' : undefined} />
    ) : (
      <circle cx={n.x} cy={n.y} r={r} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={st === 'draft' ? '5 3' : undefined} />
    );
  const named = n.kind === 'notable' || n.kind === 'faehigkeit' || n.kind === 'meister' || n.kind === 'schlussstein';
  return (
    <g onClick={onClick} className="cursor-pointer" data-testid={`talent-node-${n.id}`} data-state={st} data-rank={rank} role="button" aria-label={`${n.name} (${KIND_LABEL[n.kind]})`}>
      {st === 'open' && <circle cx={n.x} cy={n.y} r={r + 7} fill="none" stroke={color} strokeOpacity={0.45} strokeWidth={2} className="talent-pulse" />}
      {n.kind === 'schlussstein' && <circle cx={n.x} cy={n.y} r={r + 6} fill="none" stroke={on ? '#e8c26a' : 'rgba(255,255,255,0.2)'} strokeWidth={2} />}
      {shape}
      {Icon && <Icon x={n.x - r * 0.55} y={n.y - r * 0.55} width={r * 1.1} height={r * 1.1} color={on ? '#fff' : 'rgba(255,255,255,0.55)'} strokeWidth={2.2} />}
      {n.kind === 'meister' && (
        <text x={n.x} y={n.y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={800} fill={on ? '#fff' : 'rgba(255,255,255,0.6)'}>
          {rank}/{n.maxRank}
        </text>
      )}
      {n.kind === 'faehigkeit' && n.maxRank > 1 && (
        <g pointerEvents="none">
          {Array.from({ length: n.maxRank }, (_, i) => (
            <circle key={i} cx={n.x + (i - (n.maxRank - 1) / 2) * 9} cy={n.y + r + 8} r={3} fill={i < rank ? '#ffe39a' : 'rgba(255,255,255,0.18)'} stroke="#15121c" strokeWidth={1} />
          ))}
        </g>
      )}
      {st === 'level' && !Icon && n.kind !== 'meister' && <Lock x={n.x - 6} y={n.y - 6} width={12} height={12} color="rgba(255,255,255,0.5)" />}
      {label && named && (
        <text x={n.x} y={n.y + r + (n.kind === 'faehigkeit' && n.maxRank > 1 ? 24 : 15)} textAnchor="middle" fontSize={12} fontWeight={600} fill={on ? '#f5e6c0' : 'rgba(255,255,255,0.55)'} stroke="#15121c" strokeWidth={3} paintOrder="stroke" pointerEvents="none">
          {n.name}
        </text>
      )}
    </g>
  );
}

function NodeDetail({ id, all, saved, draft, level, bonus, free, onAdd, onRemove }: { id: string | null; all: string[]; saved: string[]; draft: string[]; level: number; bonus: number; free: number; onAdd: (ids: string[]) => void; onRemove: (id: string) => void }) {
  const n = id ? talentById(id) : undefined;
  if (!n) return <p className="px-4 py-3 text-xs text-muted">Tippe auf einen Knoten für Details – auch auf ferne Ziele, dann plant der Baum den Weg dorthin. Ziehen verschiebt, zwei Finger zoomen.</p>;
  const skill = n.skill ? skillById(n.skill) : undefined;
  const ks = n.keystone ? keystoneById(n.keystone) : undefined;
  const can = canAllocate(n.id, all, level, bonus);
  const rank = all.filter((x) => x === n.id).length;
  const savedRank = saved.filter((x) => x === n.id).length;
  const inDraft = draft.includes(n.id);
  const adjacent = n.links.some((l) => l === START_TALENT || all.includes(l));
  const path = !all.includes(n.id) && !adjacent && !can.ok ? pathTo(n.id, all, level) : null;
  return (
    <div className="space-y-1.5 border-t px-4 py-3" data-testid="talent-detail" style={{ borderTopColor: nodeColor(n) }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: nodeColor(n) }} />
        <span className="font-semibold">{n.name}</span>
        <Badge>{KIND_LABEL[n.kind]}</Badge>
        {n.maxRank > 1 && (
          <span className="flex items-center gap-0.5" data-testid="talent-rank" aria-label={`Rang ${rank} von ${n.maxRank}`}>
            {Array.from({ length: n.maxRank }, (_, i) => (
              <span key={i} className={cn('h-2 w-2 rounded-full', i < savedRank ? 'bg-gold' : i < rank ? 'bg-gold/50' : 'bg-fg/15')} />
            ))}
            <span className="ml-1 text-xs tabular-nums text-muted">
              {rank}/{n.maxRank}
            </span>
          </span>
        )}
        {n.cls.map((c) => (
          <span key={c} className="text-xs text-muted">
            {talentClass(c).name}
          </span>
        ))}
      </div>
      {skill && <p className="text-sm">{skill.text}</p>}
      {skill && n.maxRank > 1 && (
        <p className="text-xs text-gold" data-testid="talent-rank-effect">
          Ränge: {Array.from({ length: n.maxRank - 1 }, (_, i) => `Rang ${i + 2}: +${Math.round(SKILL_RANK_BONUS * (i + 1) * 100)} % Schaden`).join(' · ')}
          {rank > 1 ? ` – jetzt +${Math.round(SKILL_RANK_BONUS * (rank - 1) * 100)} %` : ''}
        </p>
      )}
      {ks && <p className="text-sm">{ks.text}</p>}
      {skill && <p className="text-xs text-muted">Aktive Fähigkeit – lege sie in einen Platz, dann löst sie im Kampf aus.</p>}
      {!skill && !ks && n.kind !== 'start' && (
        <p className="text-sm">
          {modsText(n.mods)}
          {n.maxRank > 1 && <span className="text-muted"> je Punkt</span>}
        </p>
      )}
      {n.kind === 'meister' && rank > 0 && (
        <p className="text-xs text-gold">
          Jetzt ({rank}/{n.maxRank}): {modsText(Object.fromEntries(MOD_KEYS.filter((k) => n.mods[k]).map((k) => [k, n.mods[k]! * rank])))}
        </p>
      )}
      {n.kind === 'start' && <p className="text-sm text-muted">Hier beginnt jeder Held. Von hier geht es in sechs Richtungen.</p>}
      {n.minLevel > 1 && <p className={cn('text-xs', n.minLevel > level ? 'text-danger' : 'text-muted')}>Ab Heldenstufe {n.minLevel}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        {can.ok ? (
          <Button size="sm" onClick={() => onAdd([n.id])} data-testid="talent-add">
            <Plus className="h-4 w-4" /> {rank > 0 ? `Rang ${rank + 1} lernen` : 'Lernen'}
          </Button>
        ) : path && path.length > 0 ? (
          path.length <= free ? (
            <Button size="sm" variant="secondary" onClick={() => onAdd(path)} data-testid="talent-path">
              <Route className="h-4 w-4" /> Weg planen · {path.length} Punkte
            </Button>
          ) : (
            <span className="text-xs text-muted" data-testid="talent-path-short">
              Weg dorthin: {path.length} Punkte – frei sind {free}.
            </span>
          )
        ) : rank >= n.maxRank && n.kind !== 'start' ? (
          <Badge tone="accent">{n.maxRank > 1 ? 'Voll ausgebaut' : 'Gelernt'}</Badge>
        ) : n.kind === 'start' ? (
          <Badge tone="accent">Gelernt</Badge>
        ) : (
          <span className="text-xs text-muted">{can.reason}</span>
        )}
        {inDraft && (
          <Button size="sm" variant="ghost" disabled={!canRemove(n.id, all) || all.lastIndexOf(n.id) < saved.length} onClick={() => onRemove(n.id)}>
            <X className="h-4 w-4" /> Aus der Planung
          </Button>
        )}
      </div>
    </div>
  );
}

/** Prüfungen auf der Karte: was offen ist, was schon klappt, was bestanden ist */
function TrialsOverview({ game }: { game: GameState }) {
  const nav = useNavigate();
  const w = game.world.state;
  if (!w.started) return null;
  const regions = REGIONS.filter((r) => [...w.visited].some((id) => id.startsWith(`${r.id}-`)));
  const list = regions.flatMap((r) => regionTrials(w, r.id).map((t) => ({ ...t, region: r.name })));
  if (!list.length) return null;
  const d = today();
  return (
    <Card data-testid="trials-overview">
      <CardTitle>
        Prüfungen <span className="font-normal text-muted">· je +1 Talentpunkt</span>
      </CardTitle>
      <p className="mb-2 text-xs text-muted">Feste Schreine in jeder Region. Erfülle die Aufgabe im echten Leben, reise hin und lege die Prüfung ab ({2} AP).</p>
      <ul className="space-y-1.5">
        {list.map((t) => {
          const p = trialProgress(t.def, game.facts, d);
          return (
            <li key={t.node} className={cn('flex items-center gap-2 rounded-xl border p-1.5', t.done && 'border-gold/40 bg-gold/[0.07]')} data-testid={`trial-row-${t.node}`}>
              <TrialArt id={t.def.id} size={40} done={t.done} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{t.def.name}</span>
                <span className="block truncate text-[11px] text-muted">
                  {t.region} · {t.def.text}
                </span>
              </span>
              <span className={cn('shrink-0 text-xs font-semibold tabular-nums', t.done ? 'text-gold' : p.met ? 'text-success' : 'text-muted')}>
                {t.done ? '✓' : p.met ? 'bereit' : `${p.progress}/${p.need}`}
              </span>
            </li>
          );
        })}
      </ul>
      <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={() => nav('/karte')}>
        <MapIcon className="h-4 w-4" /> Zur Karte
      </Button>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Fähigkeiten-Plätze
// ---------------------------------------------------------------------------

function SkillSlots({ game, talents, skills, level }: { game: GameState; talents: string[]; skills: SkillId[]; level: number }) {
  const slots = skillSlots(level);
  const known = unlockedSkills(talents);
  const spare = known.filter((s) => !skills.includes(s));
  const keystones = activeKeystones(talents);
  const save = async (next: string[]) => {
    try {
      await setSkills(next, game);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  return (
    <Card data-testid="skill-slots">
      <CardTitle>
        Fähigkeiten <span className="font-normal text-muted">· {skills.length}/{slots} Plätze{slots < 4 ? ` (4. Platz ab Stufe ${SLOT_LEVEL4})` : ''}</span>
      </CardTitle>
      <p className="mb-2 text-xs text-muted">Ausgerüstete Fähigkeiten lösen im Kampf automatisch aus – die obere zuerst, wenn zwei gleichzeitig bereit sind.</p>
      <ul className="space-y-2">
        {Array.from({ length: slots }, (_, i) => {
          const id = skills[i];
          const s = id ? skillById(id) : undefined;
          const I = id ? SKILL_ICON[id] : null;
          return (
            <li key={i} className={cn('flex items-center gap-3 rounded-xl border p-2', !s && 'border-dashed')} data-testid={`skill-slot-${i}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style={{ background: s ? talentClass(s.cls).color : 'transparent' }}>
                {I ? <I className="h-5 w-5 text-white" /> : <span className="text-xs text-muted">{i + 1}</span>}
              </span>
              {s ? (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{s.name}</span>
                    <span className="block text-xs text-muted">{s.text}</span>
                  </span>
                  {i > 0 && (
                    <Button size="icon" variant="ghost" aria-label="Nach oben" onClick={() => save([...skills.slice(0, i - 1), skills[i]!, skills[i - 1]!, ...skills.slice(i + 1)])}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" aria-label={`${s.name} ablegen`} onClick={() => save(skills.filter((x) => x !== id))}>
                    <X className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <span className="flex-1 text-sm text-muted">{known.length ? 'Leer – wähle unten eine gelernte Fähigkeit.' : `Lerne eine Fähigkeit im Baum (Rauten, ab Stufe ${TIER_LEVEL[1]}).`}</span>
              )}
            </li>
          );
        })}
      </ul>
      {spare.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 text-xs font-semibold text-muted">Gelernt, nicht ausgerüstet</div>
          <div className="flex flex-wrap gap-2">
            {spare.map((id) => {
              const I = SKILL_ICON[id];
              return (
                <Button key={id} size="sm" variant="outline" disabled={skills.length >= slots} onClick={() => save([...skills, id])} data-testid={`skill-equip-${id}`}>
                  <I className="h-4 w-4" /> {skillById(id)!.name}
                </Button>
              );
            })}
          </div>
          {skills.length >= slots && <p className="mt-1 text-xs text-muted">Alle Plätze belegt – lege zuerst eine Fähigkeit ab.</p>}
        </div>
      )}
      {keystones.length > 0 && (
        <div className="mt-3 space-y-1">
          <div className="text-xs font-semibold text-muted">Schlusssteine (immer aktiv)</div>
          {keystones.map((k) => (
            <p key={k} className="text-sm">
              <b>{keystoneById(k)!.name}:</b> {keystoneById(k)!.text}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
