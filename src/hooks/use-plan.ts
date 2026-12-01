'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useSupabase } from './use-supabase';
import { SAVE_META } from '@/lib/save-status';
import type { PlanAsk, PlanGoal, PlanPerson, PlanProject, PlanReading, PlanStep } from '@/lib/plan/model';
import type { PlanBudgetLine } from '@/lib/plan/budget';

export interface PlanData {
  goals: PlanGoal[];
  readings: PlanReading[];
  projects: PlanProject[];
  steps: PlanStep[];
  people: PlanPerson[];
  /** Migration 022 (the team) not run yet: no people, no assignment. */
  peopleReady: boolean;
  /** Migration 023 (status, duration, dependencies… on steps) run. */
  stepsDetailReady: boolean;
  budget: PlanBudgetLine[];
  asks: PlanAsk[];
  /** Migration 025 (goals ↔ projects, budget, team emails, Claude) run. */
  lot3Ready: boolean;
}

/** Migration 021 not run yet. */
export const isPlanSetupError = (e: unknown) => {
  const m = String((e as { message?: string })?.message ?? e);
  return /plan_/.test(m) && /does not exist|could not find|schema cache/i.test(m);
};

const KEY = ['plan'];
type Table = 'plan_goals' | 'plan_readings' | 'plan_projects' | 'plan_steps' | 'plan_people' | 'plan_budget' | 'plan_asks';
type Row = Record<string, unknown>;

export function usePlan() {
  const supabase = useSupabase();
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<PlanData> => {
      const [g, r, p, s] = await Promise.all([
        supabase.from('plan_goals').select('*').is('archived_at', null).order('created_at'),
        supabase.from('plan_readings').select('*').order('measured_at'),
        supabase.from('plan_projects').select('*').is('archived_at', null).order('target_date'),
        supabase.from('plan_steps').select('*').order('offset_days'),
      ]);
      // The team (migration 022): optional, the page works without it.
      const [pp, b, a] = await Promise.all([
        supabase.from('plan_people').select('*').order('sort').order('created_at'),
        // Migration 025: optional too.
        supabase.from('plan_budget').select('*').order('created_at'),
        supabase.from('plan_asks').select('*').order('created_at', { ascending: false }).limit(20),
      ]);
      const err = g.error ?? r.error ?? p.error ?? s.error;
      if (err) throw new Error(err.message);
      // Migration 023: a column it adds answers, or the select fails.
      const detailReady = async () => (s.data?.length ? 'duration_days' in s.data[0] : !(await supabase.from('plan_steps').select('duration_days').limit(1)).error);
      const num = <T extends Row>(rows: T[], keys: string[]) => rows.map((x) => ({ ...x, ...Object.fromEntries(keys.map((k) => [k, Number(x[k])])) }));
      return {
        goals: num(g.data ?? [], ['baseline', 'target']) as PlanGoal[],
        readings: num(r.data ?? [], ['value']) as PlanReading[],
        projects: (p.data ?? []) as PlanProject[],
        steps: (s.data ?? []) as PlanStep[],
        people: pp.error ? [] : ((pp.data ?? []) as PlanPerson[]),
        peopleReady: !pp.error,
        stepsDetailReady: await detailReady(),
        budget: b.error ? [] : (num(b.data ?? [], ['planned']).map((x) => ({ ...x, actual: x.actual == null ? null : Number(x.actual) })) as PlanBudgetLine[]),
        asks: a.error ? [] : ((a.data ?? []) as PlanAsk[]),
        lot3Ready: !b.error && !a.error,
      };
    },
    retry: (n, e) => !isPlanSetupError(e) && n < 2,
    // While Claude prepares a project (under an hour), look again every 20 s.
    refetchInterval: (q) => (q.state.data?.asks.some((a) => !a.done_at && Date.now() - new Date(a.created_at).getTime() < 3600e3) ? 20_000 : false),
  });
}

type Op =
  | { op: 'insert'; table: Table; rows: Row[] }
  | { op: 'update'; table: Table; id: string; patch: Row }
  | { op: 'delete'; table: Table; id: string };

/** One mutation for every plan write; the list refreshes after each. */
export function usePlanWrite() {
  const supabase = useSupabase();
  const qc = useQueryClient();
  return useMutation({
    meta: SAVE_META,
    mutationFn: async (o: Op) => {
      if (o.op === 'insert') {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Not authenticated');
        const { data, error } = await supabase.from(o.table).insert(o.rows.map((r) => ({ ...r, user_id: user.id }))).select('id');
        if (error) throw new Error(error.message);
        return (data ?? []) as { id: string }[];
      }
      const q = o.op === 'update' ? supabase.from(o.table).update(o.patch).eq('id', o.id) : supabase.from(o.table).delete().eq('id', o.id);
      const { error } = await q;
      if (error) throw new Error(error.message);
      return [];
    },
    onMutate: async (o) => {
      // Optimistic: checkboxes and dates move at once.
      if (o.op === 'insert') return;
      await qc.cancelQueries({ queryKey: KEY });
      const prev = qc.getQueryData<PlanData>(KEY);
      if (prev) {
        const key = ({ plan_goals: 'goals', plan_readings: 'readings', plan_projects: 'projects', plan_steps: 'steps', plan_people: 'people', plan_budget: 'budget', plan_asks: 'asks' } as const)[o.table];
        const list = prev[key] as unknown as Row[];
        const next = o.op === 'update' ? list.map((x) => (x.id === o.id ? { ...x, ...o.patch } : x)) : list.filter((x) => x.id !== o.id);
        qc.setQueryData(KEY, { ...prev, [key]: next });
      }
      return { prev };
    },
    onError: (e, _o, ctx) => {
      if (ctx && 'prev' in ctx && ctx.prev) qc.setQueryData(KEY, ctx.prev);
      const m = String((e as Error)?.message ?? e);
      toast.error(
        /plan_budget|plan_asks|goal_ids|proposed_by|email/.test(m) && /does not exist|could not find|schema cache|column/i.test(m)
          ? 'Lance la migration 025 dans Supabase pour activer le budget, le point d’équipe et Claude.'
          : /status|blocked_reason|duration_days|depends_on|checklist|links|deal_id|contact_id|venue_id|task_id/.test(m) && /does not exist|could not find|schema cache|column/i.test(m)
          ? 'Lance la migration 023 dans Supabase pour activer le détail des étapes.'
          : /plan_people|people/.test(m) && /does not exist|could not find|schema cache|column/i.test(m)
          ? 'Lance la migration 022 dans Supabase pour activer l’équipe.'
          : isPlanSetupError(e)
            ? 'Lance la migration 021 dans Supabase pour activer les objectifs.'
            : 'Échec de l’enregistrement',
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
