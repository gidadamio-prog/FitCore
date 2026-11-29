// Talentbaum: Start in der Mitte, sechs Klassenrichtungen. Knoten planen, dann übernehmen; Fähigkeiten in Plätze legen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, Coins, Lock, Minus, Plus, RotateCcw, Undo2, X, Crosshair, Sparkles } from 'lucide-react';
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
  talentPoints,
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

const pct = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 1000) / 10} %`;

const KIND_LABEL: Record<TalentNode['kind'], string> = {
  start: 'Ursprung',
  klein: 'Talent',
  bruecke: 'Brücke',
  notable: 'Großes Talent',
  faehigkeit: 'Fähigkeit',
  schlussstein: 'Schlussstein',
};

const nodeColor = (n: TalentNode) => (n.cls.length ? talentClass(n.cls[0]!).color : '#d4a64a');

export function TalentTab({ game }: { game: GameState }) {
  const { hero, purchases } = useSettings();
  const level = game.level.level;
  const saved = useMemo(() => (hero ? heroTalents(hero, level) : null), [hero, level]);
  const [draft, setDraft] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!hero || !saved) return <p className="text-sm text-muted">Erschaffe zuerst deinen Helden – dann wächst mit jeder Stufe dein Talentbaum.</p>;
  const all = [...saved.talents, ...draft];
  const points = talentPoints(level);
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
      toast(r.newSkills.length ? `Gelernt! Neue Fähigkeit: ${r.newSkills.map((x) => skillById(x)!.name).join(', ')}` : `${r.learned} Talent${r.learned === 1 ? '' : 'e'} gelernt`, 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    const ok = await confirmDialog({
      title: 'Talente neu verteilen?',
      text: `Alle ${saved.talents.length} Knoten werden zurückgesetzt, die Punkte bekommst du zurück. ${resetPrice ? `Kosten: ${resetPrice} Denare (du hast ${fmt(coins)}).` : 'Das erste Mal ist kostenlos.'}`,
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
          <div className="shrink-0 text-right">
            <div className="font-brand text-2xl font-bold tabular-nums" data-testid="talent-points">
              {free}
            </div>
            <div className="text-[11px] text-muted">
              Punkte frei
              <br />
              {all.length}/{points} vergeben
            </div>
          </div>
        </div>
        <TalentSummary ids={all} />
      </Card>

      <Card className="p-0">
        <TreeView all={all} saved={saved.talents} draft={draft} level={level} sel={sel} onSelect={setSel} />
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
          onAdd={(id) => {
            setDraft((d) => [...d, id]);
            sfx('item');
          }}
          onRemove={(id) => setDraft((d) => d.filter((x) => x !== id))}
        />
      </Card>

      <SkillSlots game={game} talents={saved.talents} skills={saved.skills} level={level} />

      <Card className="flex items-center justify-between gap-3">
        <div className="text-sm">
          <div className="font-semibold">Neu verteilen</div>
          <div className="text-xs text-muted">{resetPrice ? `${resetPrice} Denare (10 je Knoten)` : 'Das erste Mal kostenlos'}</div>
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

function TalentSummary({ ids }: { ids: string[] }) {
  const m = sumMods(ids);
  const keys = MOD_KEYS.filter((k) => m[k]);
  if (!keys.length) return <p className="mt-2 text-xs text-muted">Jede Stufe bringt einen Talentpunkt. Tippe im Baum auf einen leuchtenden Knoten neben der Mitte.</p>;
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

// ---------------------------------------------------------------------------
// Baum mit Verschieben und Zoomen
// ---------------------------------------------------------------------------

const EDGES = (() => {
  const out: [TalentNode, TalentNode][] = [];
  for (const n of TALENT_TREE) for (const l of n.links) if (n.id < l) out.push([n, talentById(l)!]);
  return out;
})();

type NodeState = 'learned' | 'draft' | 'open' | 'level' | 'closed';

function TreeView({ all, saved, draft, level, sel, onSelect }: { all: string[]; saved: string[]; draft: string[]; level: number; sel: string | null; onSelect: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, w: 560 });
  const [aspect, setAspect] = useState(1.1);
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const pinch = useRef<{ d: number; w: number } | null>(null);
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
  const stateOf = (n: TalentNode): NodeState => {
    if (n.kind === 'start' || saved.includes(n.id)) return 'learned';
    if (draft.includes(n.id)) return 'draft';
    if (!n.links.some((l) => have.has(l))) return 'closed';
    return n.minLevel > level ? 'level' : 'open';
  };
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
          {TALENT_CLASSES.map((c) => {
            const t = (c.angle * Math.PI) / 180;
            const I = CLASS_ICON[c.id];
            return (
              <g key={c.id} opacity={0.9}>
                <I x={Math.cos(t) * 820 - 16} y={Math.sin(t) * 820 - 34} width={32} height={32} color={c.color} />
                <text x={Math.cos(t) * 820} y={Math.sin(t) * 820 + 18} textAnchor="middle" className="font-brand" fontSize={22} fontWeight={700} fill={c.color}>
                  {c.name}
                </text>
              </g>
            );
          })}
          {EDGES.map(([a, b]) => {
            const on = have.has(a.id) && have.has(b.id);
            const near = have.has(a.id) || have.has(b.id);
            return <line key={`${a.id}-${b.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? '#e8c26a' : near ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.12)'} strokeWidth={on ? 5 : 3} strokeLinecap="round" />;
          })}
          {TALENT_TREE.map((n) => (
            <NodeShape
              key={n.id}
              n={n}
              st={stateOf(n)}
              sel={sel === n.id}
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

function NodeShape({ n, st, sel, onClick }: { n: TalentNode; st: NodeState; sel: boolean; onClick: () => void }) {
  const color = nodeColor(n);
  const on = st === 'learned' || st === 'draft';
  const r = n.kind === 'start' ? 22 : n.kind === 'schlussstein' ? 24 : n.kind === 'faehigkeit' ? 19 : n.kind === 'notable' ? 15 : 10;
  const fill = on ? color : st === 'open' ? '#3a3346' : '#221d2b';
  const stroke = sel ? '#ffffff' : st === 'draft' ? '#ffe39a' : on ? '#e8c26a' : st === 'open' ? color : 'rgba(255,255,255,0.25)';
  const Icon = n.skill ? SKILL_ICON[n.skill] : n.keystone ? KEYSTONE_ICON[n.keystone] : n.kind === 'start' ? Sparkles : null;
  const shape =
    n.kind === 'faehigkeit' ? (
      <rect x={n.x - r * 0.8} y={n.y - r * 0.8} width={r * 1.6} height={r * 1.6} rx={5} transform={`rotate(45 ${n.x} ${n.y})`} fill={fill} stroke={stroke} strokeWidth={sel ? 4 : 3} />
    ) : (
      <circle cx={n.x} cy={n.y} r={r} fill={fill} stroke={stroke} strokeWidth={sel ? 4 : n.kind === 'schlussstein' ? 4 : 3} strokeDasharray={st === 'draft' ? '5 3' : undefined} />
    );
  return (
    <g onClick={onClick} className="cursor-pointer" data-testid={`talent-node-${n.id}`} data-state={st} role="button" aria-label={`${n.name} (${KIND_LABEL[n.kind]})`}>
      {st === 'open' && <circle cx={n.x} cy={n.y} r={r + 7} fill="none" stroke={color} strokeOpacity={0.45} strokeWidth={2} className="talent-pulse" />}
      {n.kind === 'schlussstein' && <circle cx={n.x} cy={n.y} r={r + 6} fill="none" stroke={on ? '#e8c26a' : 'rgba(255,255,255,0.2)'} strokeWidth={2} />}
      {shape}
      {Icon && <Icon x={n.x - r * 0.55} y={n.y - r * 0.55} width={r * 1.1} height={r * 1.1} color={on ? '#fff' : 'rgba(255,255,255,0.55)'} strokeWidth={2.2} />}
      {st === 'level' && !Icon && <Lock x={n.x - 6} y={n.y - 6} width={12} height={12} color="rgba(255,255,255,0.5)" />}
    </g>
  );
}

function NodeDetail({ id, all, saved, draft, level, onAdd, onRemove }: { id: string | null; all: string[]; saved: string[]; draft: string[]; level: number; onAdd: (id: string) => void; onRemove: (id: string) => void }) {
  const n = id ? talentById(id) : undefined;
  if (!n) return <p className="px-4 py-3 text-xs text-muted">Tippe auf einen Knoten für Details. Ziehen verschiebt, zwei Finger zoomen. Leuchtende Knoten kannst du lernen.</p>;
  const skill = n.skill ? skillById(n.skill) : undefined;
  const ks = n.keystone ? keystoneById(n.keystone) : undefined;
  const can = canAllocate(n.id, all, level);
  const inDraft = draft.includes(n.id);
  return (
    <div className="space-y-1.5 px-4 py-3" data-testid="talent-detail">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: nodeColor(n) }} />
        <span className="font-semibold">{n.name}</span>
        <Badge>{KIND_LABEL[n.kind]}</Badge>
        {n.cls.map((c) => (
          <span key={c} className="text-xs text-muted">
            {talentClass(c).name}
          </span>
        ))}
      </div>
      {skill && <p className="text-sm">{skill.text}</p>}
      {ks && <p className="text-sm">{ks.text}</p>}
      {skill && <p className="text-xs text-muted">Aktive Fähigkeit – lege sie in einen Platz, dann löst sie im Kampf aus.</p>}
      {!skill && !ks && n.kind !== 'start' && <p className="text-sm">{modsText(n.mods)}</p>}
      {n.kind === 'start' && <p className="text-sm text-muted">Hier beginnt jeder Held. Von hier geht es in sechs Richtungen.</p>}
      {n.minLevel > 1 && <p className={cn('text-xs', n.minLevel > level ? 'text-danger' : 'text-muted')}>Ab Heldenstufe {n.minLevel}</p>}
      <div className="flex gap-2 pt-1">
        {saved.includes(n.id) || n.kind === 'start' ? (
          <Badge tone="accent">Gelernt</Badge>
        ) : inDraft ? (
          <Button size="sm" variant="secondary" disabled={!canRemove(n.id, all)} onClick={() => onRemove(n.id)}>
            <X className="h-4 w-4" /> Aus der Planung
          </Button>
        ) : can.ok ? (
          <Button size="sm" onClick={() => onAdd(n.id)} data-testid="talent-add">
            <Plus className="h-4 w-4" /> Lernen
          </Button>
        ) : (
          <span className="text-xs text-muted">{can.reason}</span>
        )}
      </div>
    </div>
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
