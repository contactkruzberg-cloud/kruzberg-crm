'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Flag, Link2, ListChecks, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePlanWrite, type PlanData } from '@/hooks/use-plan';
import { TEMPLATES, addDays, checkProgress, daysBetween, jLabel, peopleOf, slips, stepDate, stepEnd, templateInfo, templateRows, axisInfo, type PlanAsk, type PlanGoal, type PlanPerson, type PlanProject, type PlanStep, type Slip } from '@/lib/plan/model';
import { StepDetail, statusOf } from './step-detail';
import { ProjectBudget } from './budget';
import { AskClaudeDialog, AskList } from './claude';
import type { PlanBudgetLine } from '@/lib/plan/budget';
import { AssignMenu, PeoplePicker, PersonDots } from './people';
import { SeasonAlerts, SeasonTimeline, Workload } from './season';
import { useDeals } from '@/hooks/use-deals';
import { buildEvents } from '@/lib/calendar/events';
import { collisions, workload } from '@/lib/plan/timeline';
import { cn } from '@/lib/utils';

const PROJECT_COLORS = ['hsl(211 100% 50%)', 'hsl(340 80% 55%)', 'hsl(28 100% 50%)', 'hsl(250 70% 60%)', 'hsl(175 70% 38%)', 'hsl(140 55% 40%)'];
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const countdown = (n: number) => (n === 0 ? 'aujourd’hui' : n > 0 ? `dans ${n} j` : `il y a ${-n} j`);

// ---------- Un projet et ses étapes ----------

interface Ctx {
  /** Every step and project (dependencies can cross projects). */
  allSteps: PlanStep[];
  projects: PlanProject[];
  slip: Map<string, Slip>;
  detailReady: boolean;
  lot3Ready: boolean;
  goals: PlanGoal[];
  budget: PlanBudgetLine[];
  asks: PlanAsk[];
}

function StepRow({ p, s, today, color, people, ctx }: { p: PlanProject; s: PlanStep; today: string; color: string; people: PlanPerson[]; ctx: Ctx }) {
  const write = usePlanWrite();
  const date = stepDate(p, s);
  const end = stepEnd(p, s);
  const late = !s.done_at && end < today;
  const soon = !s.done_at && !late && daysBetween(today, date) <= 7;
  const [title, setTitle] = useState(s.title);
  const [open, setOpen] = useState(false);
  const status = statusOf(s);
  const check = checkProgress(s);
  const slip = ctx.slip.get(s.id);
  const cause = slip && ctx.allSteps.find((x) => x.id === slip.cause);
  const crm = [s.deal_id, s.contact_id, s.venue_id, s.task_id].filter(Boolean).length + (s.links?.length ?? 0);
  return (
    <div>
      <div className="group flex items-center gap-3 py-2">
        <button
          type="button"
          onClick={() => write.mutate({ op: 'update', table: 'plan_steps', id: s.id, patch: { done_at: s.done_at ? null : new Date().toISOString(), ...(ctx.detailReady && !s.done_at ? { status: null } : {}) } })}
          className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors', s.done_at ? 'border-transparent text-white' : status === 'blocked' ? 'border-[hsl(var(--status-urgent))]' : status === 'doing' ? 'border-primary' : 'border-muted-foreground/40 hover:border-foreground')}
          style={s.done_at ? { background: color } : status === 'doing' ? { background: 'linear-gradient(90deg, hsl(var(--primary)) 50%, transparent 50%)' } : undefined}
          aria-label={s.done_at ? 'Marquer à faire' : 'Marquer fait'}
        >
          {s.done_at && <Check className="h-3 w-3" strokeWidth={3} />}
        </button>
        <span className="w-12 shrink-0 text-[12px] tabular-nums text-muted-foreground">{jLabel(s.offset_days)}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== s.title && write.mutate({ op: 'update', table: 'plan_steps', id: s.id, patch: { title: title.trim() } })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className={cn('min-w-0 bg-transparent text-[14px] outline-none', s.done_at && 'text-muted-foreground line-through', s.offset_days === 0 && 'font-semibold')}
          />
          {(status === 'blocked' || status === 'doing' || slip || check || crm > 0) && (
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-muted-foreground">
              {status === 'blocked' && <span className="font-medium text-[hsl(var(--status-urgent))]">Bloqué{s.blocked_reason ? ` : ${s.blocked_reason}` : ''}</span>}
              {status === 'doing' && <span className="font-medium text-primary">En cours</span>}
              {slip && (
                <span className="font-medium text-[hsl(var(--status-warning))]" title="Ce qu’elle attend est en retard">
                  Repoussée de {slip.days} j{cause ? ` par « ${cause.title} »` : ''}
                </span>
              )}
              {check && (
                <span className={cn('inline-flex items-center gap-1', check.done === check.total && 'text-[hsl(var(--stage-confirme))]')}>
                  <ListChecks className="h-3 w-3" /> {check.done}/{check.total}
                </span>
              )}
              {crm > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Link2 className="h-3 w-3" /> {crm}
                </span>
              )}
            </span>
          )}
        </span>
        {s.phase && <span className="hidden shrink-0 text-[12px] text-muted-foreground sm:inline">{s.phase}</span>}
        <AssignMenu ids={s.people} people={people} onChange={(ids) => write.mutate({ op: 'update', table: 'plan_steps', id: s.id, patch: { people: ids } })} />
        <label className={cn('relative shrink-0 cursor-pointer text-right text-[12.5px] tabular-nums', late ? 'font-medium text-[hsl(var(--status-urgent))]' : soon ? 'font-medium text-[hsl(var(--status-warning))]' : 'text-muted-foreground')}>
          {end !== date ? `${shortDate(date)} → ${shortDate(end)}` : shortDate(date)}
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && write.mutate({ op: 'update', table: 'plan_steps', id: s.id, patch: { offset_days: daysBetween(p.target_date, e.target.value) } })}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Changer la date"
          />
        </label>
        {ctx.detailReady && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className={cn('shrink-0 rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground', open && 'bg-secondary text-foreground')}
            aria-label={open ? 'Fermer le détail' : 'Ouvrir le détail'}
            aria-expanded={open}
            title="Statut, durée, dépendances, check-list, liens"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform', !open && '-rotate-90')} />
          </button>
        )}
        <button type="button" onClick={() => write.mutate({ op: 'delete', table: 'plan_steps', id: s.id })} className="shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100" aria-label="Supprimer l’étape">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {open && <StepDetail p={p} s={s} steps={ctx.allSteps} projects={ctx.projects} />}
    </div>
  );
}

/** A project drafted by Claude: its explanation, then keep it or drop it. */
function Proposal({ p, ask }: { p: PlanProject; ask: PlanAsk | undefined }) {
  const write = usePlanWrite();
  return (
    <div className="mb-2 rounded-xl bg-primary/[0.06] p-3 text-[13px]">
      {ask && <p className="mb-1 text-[12px] text-muted-foreground">Ta demande : « {ask.prompt} »</p>}
      {ask?.answer && <p className="whitespace-pre-line leading-relaxed">{ask.answer}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => write.mutate({ op: 'update', table: 'plan_projects', id: p.id, patch: { proposed_by: null } }, { onSuccess: () => toast.success('Projet gardé') })}>
          Garder ce projet
        </Button>
        <Button size="sm" variant="outline" onClick={() => write.mutate({ op: 'update', table: 'plan_projects', id: p.id, patch: { archived_at: new Date().toISOString() } }, { onSuccess: () => toast.success('Proposition écartée') })}>
          Écarter
        </Button>
        <span className="text-[12px] text-muted-foreground">Modifie les étapes avant de le garder si besoin. Tant qu’il n’est pas gardé, il ne compte ni dans la charge ni dans le point d’équipe.</span>
      </div>
    </div>
  );
}

function ProjectBlock({ p, steps, today, color, defaultOpen, people, person, ctx }: { p: PlanProject; steps: PlanStep[]; today: string; color: string; defaultOpen: boolean; people: PlanPerson[]; person: string | null; ctx: Ctx & { projectSlip?: Slip } }) {
  const write = usePlanWrite();
  const [open, setOpen] = useState(defaultOpen);
  const [newStep, setNewStep] = useState('');
  const [newDate, setNewDate] = useState('');
  const sorted = [...steps].sort((a, b) => a.offset_days - b.offset_days);
  const done = steps.filter((s) => s.done_at).length;
  const late = steps.filter((s) => !s.done_at && stepEnd(p, s) < today).length;
  const blocked = steps.filter((s) => !s.done_at && s.status === 'blocked').length;
  const next = sorted.find((s) => !s.done_at);
  const tpl = templateInfo(p.template);
  const left = daysBetween(today, p.target_date);

  const moveTarget = (d: string) => {
    if (!d || d === p.target_date) return;
    write.mutate({ op: 'update', table: 'plan_projects', id: p.id, patch: { target_date: d, updated_at: new Date().toISOString() } }, { onSuccess: () => toast.success('Toutes les étapes ont suivi la nouvelle date') });
  };
  const addStep = () => {
    if (!newStep.trim()) return;
    write.mutate({ op: 'insert', table: 'plan_steps', rows: [{ project_id: p.id, title: newStep.trim(), offset_days: newDate ? daysBetween(p.target_date, newDate) : 0, ...(person ? { people: [person] } : {}) }] }, { onSuccess: () => (setNewStep(''), setNewDate('')) });
  };

  return (
    <div id={`projet-${p.id}`} className="scroll-mt-4 py-1">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 py-3 text-left">
        <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: color }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-[16px] font-semibold">{p.title}</span>
            {p.proposed_by && <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">Proposé par Claude</span>}
            <PersonDots ids={p.people} people={people} size={18} />
            <span className="shrink-0 text-[12.5px] text-muted-foreground">
              {tpl?.target ?? 'Date cible'} {shortDate(p.target_date)} · {countdown(left)}
            </span>
          </span>
          <span className="block truncate text-[12.5px] text-muted-foreground">
            {ctx.projectSlip && <span className="font-medium text-[hsl(var(--status-urgent))]">Jour J menacé : +{ctx.projectSlip.days} j · </span>}
            {late > 0 && <span className="font-medium text-[hsl(var(--status-urgent))]">{late} en retard · </span>}
            {blocked > 0 && <span className="font-medium text-[hsl(var(--status-urgent))]">{blocked} bloquée{blocked > 1 ? 's' : ''} · </span>}
            {next ? `Prochaine étape : ${next.title} (${shortDate(stepDate(p, next))})` : steps.length ? 'Toutes les étapes sont faites' : 'Aucune étape'}
          </span>
        </span>
        <span className="hidden shrink-0 text-[12.5px] tabular-nums text-muted-foreground sm:block">
          {done}/{steps.length}
        </span>
        {open ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
      </button>
      {open && (
        <div className="mb-3 ml-4 border-l pl-4">
          {p.proposed_by && <Proposal p={p} ask={ctx.asks.find((a) => a.project_id === p.id)} />}
          <div className="divide-y">
            {sorted.map((s) => (
              <StepRow key={s.id} p={p} s={s} today={today} color={color} people={people} ctx={ctx} />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input value={newStep} onChange={(e) => setNewStep(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addStep()} placeholder="Ajouter une étape" className="h-8 min-w-[12rem] flex-1 text-[13.5px]" />
            <Input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="h-8 w-40 text-[13px]" title="Date (sinon le jour J)" />
            <Button size="sm" variant="outline" onClick={addStep} disabled={!newStep.trim()}>
              Ajouter
            </Button>
          </div>
          {people.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
              Responsables
              <PeoplePicker value={peopleOf(p)} onChange={(ids) => write.mutate({ op: 'update', table: 'plan_projects', id: p.id, patch: { people: ids } })} people={people} />
            </div>
          )}
          {ctx.lot3Ready && ctx.goals.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted-foreground">
              Fait avancer
              {ctx.goals.map((g) => {
                const on = (p.goal_ids ?? []).includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => write.mutate({ op: 'update', table: 'plan_projects', id: p.id, patch: { goal_ids: on ? (p.goal_ids ?? []).filter((x) => x !== g.id) : [...(p.goal_ids ?? []), g.id] } })}
                    className={cn('rounded-full border px-2 py-0.5 transition-colors', on ? 'border-transparent text-white' : 'hover:border-foreground/40 hover:text-foreground')}
                    style={on ? { background: axisInfo(g.axis).color } : undefined}
                  >
                    {g.title}
                  </button>
                );
              })}
            </div>
          )}
          {ctx.lot3Ready && <ProjectBudget project={p} lines={ctx.budget.filter((l) => l.project_id === p.id)} />}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground">
            <label className="flex items-center gap-2">
              Déplacer le jour J
              <Input type="date" defaultValue={p.target_date} onBlur={(e) => moveTarget(e.target.value)} className="h-7 w-40 text-[12.5px]" />
            </label>
            <button
              type="button"
              className="hover:text-foreground"
              onClick={() => write.mutate({ op: 'update', table: 'plan_projects', id: p.id, patch: { archived_at: new Date().toISOString() } }, { onSuccess: () => toast.success('Projet archivé') })}
            >
              Archiver le projet
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Nouveau projet ----------

function NewProjectDialog({ open, onClose, today, person, detailReady }: { open: boolean; onClose: () => void; today: string; person: string | null; detailReady: boolean }) {
  const write = usePlanWrite();
  const [tplKey, setTplKey] = useState<string>('sortie');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const tpl = templateInfo(tplKey);

  const create = async () => {
    if (!title.trim() || !date) return toast.error('Un nom et une date cible');
    const [proj] = await write.mutateAsync({ op: 'insert', table: 'plan_projects', rows: [{ title: title.trim(), template: tpl?.key ?? null, target_date: date, ...(person ? { people: [person] } : {}) }] });
    // With migration 023 the steps come already chained (depends_on).
    if (proj && tpl?.steps.length) await write.mutateAsync({ op: 'insert', table: 'plan_steps', rows: templateRows(tpl, proj.id, detailReady) });
    const first = tpl?.steps[0] ? addDays(date, tpl.steps[0].offset) : null;
    toast.success(first && first < today ? `Projet créé : certaines étapes sont déjà en retard (dès le ${shortDate(first)})` : 'Projet créé');
    setTitle('');
    setDate('');
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nouveau projet</DialogTitle>
          <DialogDescription>Choisis un modèle : les étapes se placent toutes seules en remontant depuis la date cible.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="divide-y border-y">
            {[...TEMPLATES, { key: 'vide', label: 'Projet vide', target: 'Date cible', hint: 'Tu ajoutes tes propres étapes', steps: [] }].map((t) => (
              <button key={t.key} type="button" onClick={() => setTplKey(t.key)} className="flex w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-secondary/60">
                <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px]', tplKey === t.key ? 'border-primary bg-primary' : 'border-muted-foreground/40')}>
                  {tplKey === t.key && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium">{t.label}</span>
                  <span className="block text-[12px] text-muted-foreground">
                    {t.hint}
                    {t.steps.length ? ` · ${t.steps.length} étapes dès ${jLabel(t.steps[0].offset)}` : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div className="space-y-1.5">
              <Label>Nom</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tplKey === 'tournee' ? 'Tournée printemps' : tplKey === 'aide' ? 'Aide CNM' : 'Nom du projet'} />
            </div>
            <div className="space-y-1.5">
              <Label>{tpl?.target ?? 'Date cible'}</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button onClick={create} disabled={write.isPending || !title.trim() || !date}>
              Créer le rétroplanning
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RoadmapSection({ plan, all, today, person }: { plan: PlanData; all: PlanData; today: string; person: string | null }) {
  const people = useMemo(() => (plan.peopleReady ? plan.people : []), [plan.peopleReady, plan.people]);
  const { data: deals } = useDeals();
  const concerts = useMemo(() => buildEvents({ deals }).filter((e) => e.kind === 'concert'), [deals]);
  // Collisions and workload over the whole team, whatever the filter.
  const season = useMemo(() => ({ projects: all.projects.filter((x) => !x.proposed_by), steps: all.steps, people, concerts: concerts.map((c) => c.date) }), [all, people, concerts]);
  const alerts = useMemo(() => collisions(season, today).filter((a) => !person || a.kind !== 'overload' || a.person === person), [season, today, person]);
  const load = useMemo(() => workload(season, today), [season, today]);
  const slip = useMemo(() => slips(all.projects, all.steps, today), [all, today]);
  const ctx = useMemo<Ctx>(
    () => ({ allSteps: all.steps, projects: all.projects, slip: slip.steps, detailReady: all.stepsDetailReady, lot3Ready: all.lot3Ready, goals: all.goals, budget: all.budget, asks: all.asks }),
    [all, slip],
  );
  const [creating, setCreating] = useState(false);
  const [asking, setAsking] = useState(false);
  const projects = plan.projects;
  const colorOf = (id: string) => PROJECT_COLORS[Math.max(0, projects.findIndex((p) => p.id === id)) % PROJECT_COLORS.length];
  // The next project to land is open by default.
  const nextId = projects.find((p) => p.target_date >= today)?.id ?? projects[0]?.id;

  return (
    <section>
      <div className="mb-2 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold">Rétroplanning</h2>
          {projects.length > 0 && <p className="text-[12.5px] text-muted-foreground">Chaque étape est placée à J-x de la date cible : déplacer le jour J déplace tout.</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {all.lot3Ready && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAsking(true)}>
              <Sparkles className="h-4 w-4 text-primary" /> Demander à Claude
            </Button>
          )}
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Projet
          </Button>
        </div>
      </div>
      {all.lot3Ready && <AskList asks={all.asks} />}
      {projects.length === 0 && person ? (
        <p className="border-y py-4 text-[14px] text-muted-foreground">
          Aucune étape ni aucun projet pour {people.find((x) => x.id === person)?.name}. Survole une étape pour l’attribuer, ou choisis les responsables d’un projet.
        </p>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={Flag}
          title="Planifie à rebours"
          hint="Sortie d’EP, tournée, candidature, demande d’aide, clip, résidence : choisis une date cible, le CRM pose les étapes."
          action={<Button size="sm" onClick={() => setCreating(true)}>Créer un projet</Button>}
        />
      ) : (
        <>
          <SeasonAlerts alerts={alerts} />
          <SeasonTimeline projects={projects} steps={plan.steps} people={people} today={today} colorOf={colorOf} concerts={concerts} alerts={alerts} projectSlips={slip.projects} />
          {people.length > 0 && <Workload weeks={load.weeks} rows={load.rows} people={people} today={today} person={person} />}
          <div className="mt-6 divide-y border-y">
            {projects.map((p) => (
              <ProjectBlock key={p.id} p={p} steps={plan.steps.filter((s) => s.project_id === p.id)} today={today} color={colorOf(p.id)} defaultOpen={p.id === nextId || !!person} people={people} person={person} ctx={{ ...ctx, projectSlip: slip.projects.get(p.id) }} />
            ))}
          </div>
        </>
      )}
      <AskClaudeDialog open={asking} onClose={() => setAsking(false)} />
      <NewProjectDialog open={creating} onClose={() => setCreating(false)} today={today} person={person} detailReady={all.stepsDetailReady} />
    </section>
  );
}
