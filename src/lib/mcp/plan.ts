// Objectifs pour Claude : lire le plan de la saison, proposer un projet en
// rétroplanning (que Greg garde ou écarte), répondre à une demande du CRM.
import { randomUUID } from 'node:crypto';
import { TEMPLATES, addDays, daysBetween, isoDay } from '@/lib/plan/model';
import { ToolError } from './service';
import { selectAll, type Row, type Store } from './store';

interface Deps {
  store: Store;
}

const CONFIRMED = ['confirme', 'termine'];

export async function planOverview({ store }: Deps) {
  const today = isoDay(new Date());
  const [projects, steps, people, goals, deals, venues] = await Promise.all([
    selectAll(store, 'plan_projects', { filters: [{ col: 'archived_at', op: 'is_null' }] }),
    selectAll(store, 'plan_steps'),
    selectAll(store, 'plan_people'),
    selectAll(store, 'plan_goals', { filters: [{ col: 'archived_at', op: 'is_null' }] }),
    selectAll(store, 'deals', { filters: [{ col: 'stage', op: 'in', value: CONFIRMED }, { col: 'concert_date', op: 'gte', value: today }] }),
    selectAll(store, 'venues'),
  ]);
  const name = new Map(people.map((p) => [String(p.id), String(p.name)]));
  const venue = new Map(venues.map((v) => [String(v.id), v]));
  return {
    today,
    team: people.map((p) => p.name),
    templates: TEMPLATES.map((t) => ({ key: t.key, label: t.label, target: t.target, steps: t.steps.map((s, i) => ({ i, offset_days: s.offset, phase: s.phase, title: s.title, after: s.after ?? [] })) })),
    projects: projects.map((p) => {
      const mine = steps.filter((s) => s.project_id === p.id);
      return {
        id: p.id,
        title: p.title,
        template: p.template,
        target_date: p.target_date,
        proposed_by: p.proposed_by ?? null,
        people: ((p.people as string[]) ?? []).map((id) => name.get(id)).filter(Boolean),
        steps: mine.length,
        done: mine.filter((s) => s.done_at).length,
        first_step: mine.map((s) => addDays(String(p.target_date), Number(s.offset_days))).sort()[0] ?? null,
      };
    }),
    goals: goals.map((g) => ({ id: g.id, title: g.title, target: g.target, unit: g.unit, deadline: g.deadline })),
    confirmed_dates: deals
      .map((d) => ({ date: String(d.concert_date).slice(0, 10), venue: (venue.get(String(d.venue_id))?.name as string) ?? d.title, city: venue.get(String(d.venue_id))?.city ?? null }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export interface NewStep {
  title: string;
  phase?: string;
  date: string;
  end_date?: string;
  after?: number[];
  people?: string[];
  checklist?: string[];
}
export interface NewProject {
  ask_id?: string;
  title: string;
  template?: string;
  target_date: string;
  notes?: string;
  people?: string[];
  goal_ids?: string[];
  steps: NewStep[];
  answer: string;
}

export async function planCreateProject({ store }: Deps, a: NewProject) {
  const people = await selectAll(store, 'plan_people');
  const idOf = (names: string[] | undefined) =>
    (names ?? []).map((n) => {
      const hit = people.find((p) => String(p.name).toLowerCase() === n.trim().toLowerCase());
      if (!hit) throw new ToolError(`Personne inconnue : « ${n} ». L’équipe : ${people.map((p) => p.name).join(', ')}.`);
      return String(hit.id);
    });
  a.steps.forEach((s, i) => {
    for (const j of s.after ?? []) if (j < 0 || j >= a.steps.length || j === i) throw new ToolError(`Étape ${i} : « after » doit lister d’autres étapes (indices de 0 à ${a.steps.length - 1}).`);
    if (s.end_date && s.end_date < s.date) throw new ToolError(`Étape ${i} : end_date avant date.`);
  });
  if (a.template && !TEMPLATES.some((t) => t.key === a.template)) throw new ToolError(`Modèle inconnu : ${a.template}. Modèles : ${TEMPLATES.map((t) => t.key).join(', ')}.`);
  // Everything checked before the first write: a refused call leaves nothing behind.
  const projectPeople = idOf(a.people);
  const stepPeople = a.steps.map((s) => idOf(s.people));

  const project = await store.insert('plan_projects', {
    title: a.title,
    template: a.template ?? null,
    target_date: a.target_date,
    notes: a.notes ?? null,
    people: projectPeople,
    goal_ids: a.goal_ids ?? [],
    proposed_by: 'claude',
  });
  const ids = a.steps.map(() => randomUUID());
  await store.insertMany(
    'plan_steps',
    a.steps.map((s, i): Row => ({
      id: ids[i],
      project_id: project.id,
      title: s.title,
      phase: s.phase ?? null,
      offset_days: daysBetween(a.target_date, s.date),
      duration_days: s.end_date ? daysBetween(s.date, s.end_date) : 0,
      depends_on: (s.after ?? []).map((j) => ids[j]),
      people: stepPeople[i],
      checklist: (s.checklist ?? []).map((text) => ({ text, done: false })),
    })),
  );
  if (a.ask_id) await store.update('plan_asks', [{ col: 'id', op: 'eq', value: a.ask_id }], { answer: a.answer, project_id: project.id, done_at: new Date().toISOString(), error: null });
  return { project_id: project.id, steps: ids.length, note: 'Projet proposé : Greg le voit dans Objectifs → Rétroplanning, avec ta réponse, et le garde ou l’écarte.' };
}

export async function planAnswerAsk({ store }: Deps, a: { ask_id: string; answer?: string; error?: string }) {
  const rows = await store.update('plan_asks', [{ col: 'id', op: 'eq', value: a.ask_id }], { answer: a.answer ?? null, error: a.error ?? null, done_at: new Date().toISOString() });
  if (!rows.length) throw new ToolError(`Demande inconnue : ${a.ask_id}.`);
  return { ok: true };
}
