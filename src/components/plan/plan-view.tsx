'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTasks } from '@/hooks/use-tasks';
import { Check, ClipboardList, Loader2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePersistentState } from '@/lib/persistent-state';
import { PageHeader } from '@/components/layout/page-header';
import { useContacts } from '@/hooks/use-contacts';
import { useDeals } from '@/hooks/use-deals';
import { isPlanSetupError, usePlan, usePlanWrite } from '@/hooks/use-plan';
import { autoDone, daysBetween, isoDay, peopleOf, upcomingSteps, type CrmData } from '@/lib/plan/model';
import type { PlanData } from '@/hooks/use-plan';
import { PeopleFilter, PersonDots, TeamDialog } from './people';
import { cn } from '@/lib/utils';
import { GoalsSection } from './goals';
import { SeasonBudget } from './budget';
import { WeeklyReview } from './review';
import { RoadmapSection } from './roadmap';

const when = (n: number) => (n < 0 ? `${-n} j de retard` : n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} j`);

/** Late steps and the next two weeks, across every project. */
function NextSteps({ data, today }: { data: PlanData; today: string }) {
  const write = usePlanWrite();
  const rows = upcomingSteps(data.projects, data.steps, today, 14);
  if (!rows.length) return null;
  return (
    <section>
      <h2 className="mb-2 text-[19px] font-semibold">Les deux prochaines semaines</h2>
      <div className="divide-y border-y">
        {rows.map(({ step, project, date }) => {
          const n = daysBetween(today, date);
          return (
            <div key={step.id} className="flex items-center gap-3 px-1 py-2.5">
              <button
                type="button"
                onClick={() => write.mutate({ op: 'update', table: 'plan_steps', id: step.id, patch: { done_at: new Date().toISOString() } })}
                className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-muted-foreground/40 text-transparent hover:border-foreground hover:text-muted-foreground"
                aria-label="Marquer fait"
              >
                <Check className="h-3 w-3" strokeWidth={3} />
              </button>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px]">{step.title}</span>
                <span className="block truncate text-[12.5px] text-muted-foreground">{project.title}</span>
              </span>
              <PersonDots ids={peopleOf(step).length ? peopleOf(step) : peopleOf(project)} people={data.people} size={20} />
              <span className={cn('shrink-0 text-[12.5px] tabular-nums', n < 0 ? 'font-medium text-[hsl(var(--status-urgent))]' : n <= 2 ? 'font-medium text-[hsl(var(--status-warning))]' : 'text-muted-foreground')}>{when(n)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function PlanView() {
  const plan = usePlan();
  const { data: deals } = useDeals();
  const { data: contacts } = useContacts();
  const today = isoDay(new Date());
  const crm = useMemo<CrmData>(() => ({ deals: deals ?? [], contacts: contacts ?? [] }), [deals, contacts]);
  const [who, setWho] = usePersistentState<string | null>('objectifs:who', null);
  const [teamOpen, setTeamOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const data = plan.data;
  const { data: tasks } = useTasks();
  const write = usePlanWrite();
  // A date confirmed in the pipeline or a task done ticks the steps linked to it.
  const ticked = useRef(new Set<string>());
  useEffect(() => {
    if (!data?.stepsDetailReady || !deals || !tasks) return;
    for (const s of autoDone(data.steps, deals, tasks)) {
      if (ticked.current.has(s.id)) continue;
      ticked.current.add(s.id);
      write.mutate({ op: 'update', table: 'plan_steps', id: s.id, patch: { done_at: new Date().toISOString(), status: null } });
      toast.success(`« ${s.title} » cochée : ${s.deal_id && deals.some((d) => d.id === s.deal_id && ['confirme', 'termine'].includes(d.stage)) ? 'la date est confirmée' : 'la tâche est faite'}`);
    }
  }, [data, deals, tasks, write]);
  const person = who && data?.people.some((p) => p.id === who) ? who : null;

  // What each person carries: their goals, the steps given to them and the projects they lead.
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    if (!data) return m;
    for (const x of [...data.goals, ...data.steps.filter((s) => !s.done_at)]) for (const id of peopleOf(x)) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [data]);
  const view = useMemo<PlanData | undefined>(() => {
    if (!data || !person) return data;
    const leads = new Set(data.projects.filter((p) => peopleOf(p).includes(person)).map((p) => p.id));
    const steps = data.steps.filter((s) => peopleOf(s).includes(person) || leads.has(s.project_id));
    const projectIds = new Set([...leads, ...steps.map((s) => s.project_id)]);
    return { ...data, goals: data.goals.filter((g) => peopleOf(g).includes(person)), steps, projects: data.projects.filter((p) => projectIds.has(p.id)) };
  }, [data, person]);

  return (
    <div className="mx-auto max-w-4xl space-y-10 pb-16">
      <PageHeader
        title="Objectifs"
        description="Le cap de la saison : qui fait quoi, les chiffres à atteindre et les projets planifiés à rebours."
        actions={
          data?.peopleReady ? (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setReviewOpen(true)}>
                <ClipboardList className="h-4 w-4" /> Point de la semaine
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setTeamOpen(true)}>
                <Users className="h-4 w-4" /> L’équipe
              </Button>
            </div>
          ) : undefined
        }
      />
      {data && !data.peopleReady && (
        <p className="-mt-6 rounded-lg bg-secondary px-3 py-2 text-[13px] text-muted-foreground">
          Pour attribuer les objectifs à Théo, Thomas, Greg et Lou : exécute <code className="rounded bg-background px-1">supabase/migrations/022_plan_people.sql</code> dans Supabase → SQL Editor.
        </p>
      )}
      {data && data.peopleReady && !data.stepsDetailReady && (
        <p className="-mt-6 rounded-lg bg-secondary px-3 py-2 text-[13px] text-muted-foreground">
          Pour le détail des étapes (statut, durée, dépendances, check-list, liens, rattachement au CRM) : exécute <code className="rounded bg-background px-1">supabase/migrations/023_plan_steps_detail.sql</code> dans Supabase → SQL Editor.
        </p>
      )}
      {data && data.stepsDetailReady && !data.lot3Ready && (
        <p className="-mt-6 rounded-lg bg-secondary px-3 py-2 text-[13px] text-muted-foreground">
          Pour le budget par projet, le point d’équipe et « Demander à Claude » : exécute <code className="rounded bg-background px-1">supabase/migrations/025_plan_budget_team_claude.sql</code> dans Supabase → SQL Editor.
        </p>
      )}
      {data?.peopleReady && data.people.length > 0 && <PeopleFilter people={data.people} value={person} onChange={setWho} counts={counts} />}
      {isPlanSetupError(plan.error) ? (
        <div className="rounded-xl border border-dashed p-6 text-[14px]">
          <p className="font-medium">Une dernière étape pour activer les objectifs</p>
          <p className="mt-1 text-muted-foreground">
            Exécute le fichier <code className="rounded bg-secondary px-1">supabase/migrations/021_contact_kind_and_plan.sql</code> dans Supabase → SQL Editor, puis recharge la page.
          </p>
        </div>
      ) : plan.isLoading || !plan.data ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          {plan.error ? <p className="text-[14px]">Impossible de charger le plan : {String((plan.error as Error).message)}</p> : <Loader2 className="h-5 w-5 animate-spin" />}
        </div>
      ) : (
        <>
          <NextSteps data={view!} today={today} />
          <GoalsSection plan={view!} crm={crm} today={today} person={person} />
          <RoadmapSection plan={view!} all={data!} today={today} person={person} />
          {data!.lot3Ready && <SeasonBudget projects={view!.projects} lines={data!.budget} today={today} />}
        </>
      )}
      {data && <TeamDialog open={teamOpen} onClose={() => setTeamOpen(false)} people={data.people} withEmail={data.lot3Ready} />}
      {data && reviewOpen && <WeeklyReview open onClose={() => setReviewOpen(false)} data={data} today={today} onTeam={() => (setReviewOpen(false), setTeamOpen(true))} />}
    </div>
  );
}
