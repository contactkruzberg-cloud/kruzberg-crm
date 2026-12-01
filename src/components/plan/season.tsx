'use client';

import Link from 'next/link';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Ban, CalendarRange, Disc3, TrendingDown, Users } from 'lucide-react';
import { toast } from 'sonner';
import { usePlanWrite } from '@/hooks/use-plan';
import { addDays, daysBetween, jLabel, stepDate, stepEnd, type PlanPerson, type PlanProject, type PlanStep, type Slip } from '@/lib/plan/model';
import { OVERLOAD, seasonSpan, weekStart, whoOf, type Collision, type WorkloadRow } from '@/lib/plan/timeline';
import type { CalEvent } from '@/lib/calendar/events';
import { Avatar, PersonDots } from './people';
import { cn } from '@/lib/utils';

const PX = 4; // pixels per day: a month ≈ 120 px, a week 28 px
const LABEL = 184; // the sticky project names
const ROW = 32;
const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const signed = (n: number) => (n > 0 ? `+${n} j` : `${n} j`);

// ---------- À surveiller ----------

const ALERT_ICON = { slip: TrendingDown, blocked: Ban, release: Disc3, promo_live: CalendarRange, overload: Users } as const;

export function SeasonAlerts({ alerts }: { alerts: Collision[] }) {
  const [all, setAll] = useState(false);
  if (!alerts.length) return null;
  const shown = all ? alerts : alerts.slice(0, 4);
  return (
    <div className="mb-3 rounded-xl border border-[hsl(var(--status-warning))]/40 bg-[hsl(var(--status-warning))]/[0.07] px-3 py-2.5">
      <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
        <AlertTriangle className="h-4 w-4 text-[hsl(var(--status-warning))]" /> À surveiller
      </p>
      <ul className="space-y-1.5">
        {shown.map((a) => {
          const Icon = ALERT_ICON[a.kind];
          return (
            <li key={a.id} className="flex gap-2 text-[13px] leading-snug">
              <Icon className="mt-[2px] h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span>{a.text}</span>
            </li>
          );
        })}
      </ul>
      {alerts.length > 4 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1.5 text-[12.5px] text-primary hover:underline">
          {all ? 'Moins' : `Voir les ${alerts.length - 4} autres`}
        </button>
      )}
    </div>
  );
}

// ---------- La frise de la saison ----------

export function SeasonTimeline({
  projects,
  steps,
  people,
  today,
  colorOf,
  concerts,
  alerts,
  projectSlips,
}: {
  projects: PlanProject[];
  steps: PlanStep[];
  people: PlanPerson[];
  today: string;
  colorOf: (id: string) => string;
  concerts: CalEvent[];
  alerts: Collision[];
  projectSlips: Map<string, Slip>;
}) {
  const write = usePlanWrite();
  const span = useMemo(
    () => seasonSpan([...projects.flatMap((p) => [p.target_date, ...steps.filter((s) => s.project_id === p.id).map((s) => stepEnd(p, s))]), ...concerts.map((c) => c.date)], today),
    [projects, steps, concerts, today],
  );
  const x = (iso: string) => daysBetween(span.start, iso) * PX;
  const width = span.days * PX;
  const color = (id: string) => people.find((p) => p.id === id)?.color;
  const shows = concerts.filter((c) => c.date >= span.start && c.date < span.end);
  const bands = alerts.filter((a) => a.to >= span.start && a.from < span.end);

  // Open on today, a little room on the left.
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = Math.max(0, daysBetween(span.start, today) * PX - 140);
  }, [span.start, today]);

  // Dragging a J day: the whole project slides with it.
  const [drag, setDrag] = useState<{ id: string; from: number; delta: number } | null>(null);
  const move = (p: PlanProject, delta: number) => {
    if (!delta) return;
    const date = addDays(p.target_date, delta);
    const n = steps.filter((s) => s.project_id === p.id).length;
    write.mutate(
      { op: 'update', table: 'plan_projects', id: p.id, patch: { target_date: date, updated_at: new Date().toISOString() } },
      { onSuccess: () => toast.success(`« ${p.title} » : jour J le ${short(date)} (${signed(delta)})${n ? `, les ${n} étapes ont suivi` : ''}`) },
    );
  };

  return (
    <div className="rounded-xl border">
      <div ref={scroller} className="overflow-x-auto overscroll-x-contain">
        <div className="relative" style={{ width: LABEL + width }}>
          {/* Months */}
          <div className="sticky top-0 z-20 flex border-b bg-background text-[11.5px] text-muted-foreground">
            <div className="sticky left-0 z-30 shrink-0 bg-background" style={{ width: LABEL }} />
            {span.months.map((m, i) => {
              const next = span.months[i + 1] ?? span.end;
              return (
                <div key={m} className="shrink-0 border-l py-1.5 pl-1.5 capitalize" style={{ width: daysBetween(m, next) * PX }}>
                  {new Date(`${m}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', ...(m.slice(5, 7) === '01' || i === 0 ? { year: 'numeric' } : {}) })}
                </div>
              );
            })}
          </div>

          <div className="relative py-1">
            {/* Under the rows: month lines, alert bands, today */}
            <div className="pointer-events-none absolute inset-y-0" style={{ left: LABEL, width }}>
              {span.months.slice(1).map((m) => (
                <div key={m} className="absolute inset-y-0 w-px bg-border/70" style={{ left: x(m) }} />
              ))}
              {bands.map((a) => (
                <div
                  key={a.id}
                  className={cn('absolute inset-y-0', a.kind === 'overload' ? 'bg-[hsl(var(--status-warning))]/10' : 'bg-[hsl(var(--status-urgent))]/[0.08]')}
                  style={{ left: x(a.from), width: (daysBetween(a.from, a.to) + 1) * PX }}
                />
              ))}
              <div className="absolute inset-y-0 w-0.5 bg-[hsl(var(--status-urgent))]" style={{ left: x(today) }} />
            </div>
            {shows.length > 0 && (
              <div className="relative flex" style={{ height: ROW - 6 }}>
                <div className="sticky left-0 z-10 flex shrink-0 items-center bg-background pl-3 text-[12px] font-medium text-muted-foreground" style={{ width: LABEL }}>
                  Dates confirmées
                </div>
                <div className="relative" style={{ width }}>
                  {shows.map((c) => (
                    <Link
                      key={c.id}
                      href={c.href}
                      title={`${short(c.date)} · ${c.title}${c.sub ? ` · ${c.sub}` : ''}`}
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] bg-[hsl(var(--stage-confirme))] ring-2 ring-background hover:scale-125"
                      style={{ left: x(c.date) }}
                    />
                  ))}
                </div>
              </div>
            )}

            {projects.map((p) => {
              const shift = drag?.id === p.id ? drag.delta : 0;
              const X = (iso: string) => x(addDays(iso, shift));
              const mine = steps.filter((s) => s.project_id === p.id);
              const dates = [p.target_date, ...mine.flatMap((s) => [stepDate(p, s), stepEnd(p, s)])].sort();
              const c = colorOf(p.id);
              return (
                <div key={p.id} className="group/row relative flex" style={{ height: ROW }}>
                  <button
                    type="button"
                    onClick={() => document.getElementById(`projet-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="sticky left-0 z-10 flex shrink-0 items-center gap-2 bg-background pl-3 pr-2 text-left hover:bg-secondary"
                    style={{ width: LABEL }}
                    title={`${p.title} · jour J le ${short(p.target_date)}`}
                  >
                    <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: c }} />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{p.title}</span>
                    <PersonDots ids={p.people} people={people} size={16} />
                  </button>
                  <div className="relative" style={{ width }}>
                    <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full opacity-20" style={{ left: X(dates[0]), width: Math.max(2, X(dates.at(-1)!) - X(dates[0])), background: c }} />
                    {mine.map((s) => {
                      const date = stepDate(p, s);
                      const end = stepEnd(p, s);
                      const who = whoOf(s, p);
                      const fill = who.length ? color(who[0]) : undefined;
                      const late = !s.done_at && end < today;
                      const blocked = !s.done_at && s.status === 'blocked';
                      const names = who.map((id) => people.find((q) => q.id === id)?.name).filter(Boolean).join(', ');
                      return (
                        <span
                          key={s.id}
                          title={`${jLabel(s.offset_days)} · ${short(date)}${end !== date ? ` → ${short(end)}` : ''} · ${s.title}${names ? ` · ${names}` : ''}${s.done_at ? ' · fait' : blocked ? ` · bloqué${s.blocked_reason ? ` (${s.blocked_reason})` : ''}` : s.status === 'doing' ? ' · en cours' : late ? ' · en retard' : ''}`}
                          className={cn(
                            'absolute top-1/2 h-[10px] -translate-y-1/2 rounded-full border-2',
                            end === date && 'w-[10px] -translate-x-1/2',
                            s.done_at && 'opacity-30',
                            (late || blocked) && 'ring-2 ring-[hsl(var(--status-urgent))] ring-offset-1 ring-offset-background',
                          )}
                          style={{
                            left: end === date ? X(date) : X(date) - 5,
                            width: end === date ? undefined : X(end) - X(date) + 10,
                            borderColor: fill ?? c,
                            background: fill ?? 'hsl(var(--background))',
                          }}
                        />
                      );
                    })}
                    {projectSlips.get(p.id) && !shift && (
                      <span
                        title={`Jour J projeté : ${short(addDays(p.target_date, projectSlips.get(p.id)!.days))} (+${projectSlips.get(p.id)!.days} j, à cause d’une étape en retard)`}
                        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] border-2 border-dashed border-[hsl(var(--status-urgent))]"
                        style={{ left: X(addDays(p.target_date, projectSlips.get(p.id)!.days)) }}
                      />
                    )}
                    {/* The J day: drag it (or ←/→, ⇧ for a week) to slide the project */}
                    <span
                      role="slider"
                      tabIndex={0}
                      aria-label={`Jour J de ${p.title}`}
                      aria-valuenow={shift}
                      aria-valuetext={short(addDays(p.target_date, shift))}
                      title={`Jour J · ${short(p.target_date)} : glisse pour déplacer tout le projet`}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDrag({ id: p.id, from: e.clientX, delta: 0 });
                      }}
                      onPointerMove={(e) => drag?.id === p.id && setDrag({ ...drag, delta: Math.round((e.clientX - drag.from) / PX) })}
                      onPointerUp={() => {
                        if (drag?.id === p.id) move(p, drag.delta);
                        setDrag(null);
                      }}
                      onPointerCancel={() => setDrag(null)}
                      onKeyDown={(e) => {
                        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                        e.preventDefault();
                        move(p, (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 7 : 1));
                      }}
                      className={cn(
                        'absolute top-1/2 z-[5] h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize touch-none rounded-[3px] ring-2 ring-background transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-primary',
                        shift !== 0 && 'scale-125',
                      )}
                      style={{ left: X(p.target_date), background: c }}
                    />
                    {drag?.id === p.id && (
                      <span className="pointer-events-none absolute -top-1 z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-foreground px-1.5 py-0.5 text-[11.5px] font-medium text-background shadow" style={{ left: X(p.target_date) }}>
                        {short(addDays(p.target_date, shift))} {shift !== 0 && `(${signed(shift)})`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-2 text-[11.5px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-foreground/70" /> Jour J : glisse-le pour décaler tout le projet
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#30D158]" /> Étape, à la couleur de son responsable
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-foreground/50" /> Sans responsable
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-[hsl(var(--stage-confirme))]" /> Date confirmée
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-full bg-[#30D158]" /> Étape qui dure
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] border-2 border-dashed border-[hsl(var(--status-urgent))]" /> Jour J menacé
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-[hsl(var(--status-urgent))]" /> Aujourd’hui
        </span>
      </div>
    </div>
  );
}

// ---------- Charge par personne ----------

const alpha = (hex: string, a: number) => `${hex}${Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, '0')}`;

export function Workload({ weeks, rows, people, today, person }: { weeks: string[]; rows: WorkloadRow[]; people: PlanPerson[]; today: string; person: string | null }) {
  const thisWeek = weekStart(today);
  return (
    <div className="mt-6">
      <h3 className="text-[15px] font-semibold">Charge par semaine</h3>
      <p className="mb-2 text-[12.5px] text-muted-foreground">Étapes à faire par responsable (celles du projet quand l’étape n’en a pas). Au-delà de {OVERLOAD - 1} dans la semaine, ça coince.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
          <thead>
            <tr className="text-muted-foreground">
              <th className="w-36 py-1 pr-2 text-left font-normal" />
              <th className="w-16 px-1 py-1 text-center font-normal">En retard</th>
              {weeks.map((w) => (
                <th key={w} className={cn('px-1 py-1 text-center font-normal', w === thisWeek && 'font-semibold text-foreground')}>
                  {w === thisWeek ? 'Cette sem.' : short(w)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const p = r.id ? people.find((q) => q.id === r.id) : null;
              const c = p?.color ?? '#8E8E93';
              return (
                <tr key={r.id ?? 'none'} className={cn('border-t', person && r.id !== person && 'opacity-40')}>
                  <td className="py-1.5 pr-2">
                    <span className="flex items-center gap-2">
                      {p ? <Avatar p={p} size={20} /> : <span className="h-5 w-5 shrink-0 rounded-full border-2 border-dashed border-muted-foreground/50" />}
                      <span className="truncate">{p?.name ?? 'Sans responsable'}</span>
                    </span>
                  </td>
                  <td className={cn('px-1 text-center tabular-nums', r.late ? 'font-semibold text-[hsl(var(--status-urgent))]' : 'text-muted-foreground/50')}>{r.late || '·'}</td>
                  {r.counts.map((n, i) => (
                    <td key={weeks[i]} className="p-0.5">
                      <span
                        className={cn('flex h-7 items-center justify-center rounded-md tabular-nums', n === 0 && 'text-muted-foreground/40', n >= OVERLOAD && 'font-semibold ring-2 ring-inset ring-[hsl(var(--status-urgent))]')}
                        style={n ? { background: alpha(c, 0.18 + (0.67 * Math.min(n, OVERLOAD)) / OVERLOAD), color: n >= 3 ? '#fff' : undefined } : undefined}
                        title={n ? `${p?.name ?? 'Sans responsable'} : ${n} étape${n > 1 ? 's' : ''} la semaine du ${short(weeks[i])}` : undefined}
                      >
                        {n || '·'}
                      </span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
