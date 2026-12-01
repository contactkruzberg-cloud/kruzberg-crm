// Le point d'équipe de la semaine : ce que chacun a fini, ce qui est en
// retard, bloqué ou prévu, et le récap à envoyer. Pur.
import { addDays, stepDate, stepEnd, type PlanPerson, type PlanProject, type PlanStep } from './model';
import { weekStart, whoOf } from './timeline';

export interface ReviewItem {
  step: PlanStep;
  project: PlanProject;
  date: string;
}
export interface ReviewRow {
  /** Null: steps nobody carries. */
  person: PlanPerson | null;
  done: ReviewItem[];
  late: ReviewItem[];
  blocked: ReviewItem[];
  week: ReviewItem[];
}

/** One row per person (and one for steps without anyone), for the week of `today`. */
export function weeklyReview(projects: PlanProject[], steps: PlanStep[], people: PlanPerson[], today: string): { from: string; to: string; rows: ReviewRow[] } {
  const from = weekStart(today);
  const to = addDays(from, 6);
  const since = addDays(today, -7);
  const live = new Map(projects.filter((p) => !p.archived_at && !p.proposed_by).map((p) => [p.id, p]));
  const rows: ReviewRow[] = [...people.map((p) => p as PlanPerson | null), null].map((person) => ({ person, done: [], late: [], blocked: [], week: [] }));
  const byId = new Map(rows.map((r) => [r.person?.id ?? null, r]));
  for (const s of steps) {
    const p = live.get(s.project_id);
    if (!p) continue;
    const item = { step: s, project: p, date: stepDate(p, s) };
    const known = whoOf(s, p).filter((id) => byId.has(id));
    for (const id of known.length ? known : [null]) {
      const r = byId.get(id)!;
      if (s.done_at) {
        if (s.done_at.slice(0, 10) > since) r.done.push(item);
      } else if (s.status === 'blocked') r.blocked.push(item);
      else if (stepEnd(p, s) < today) r.late.push(item);
      else if (item.date <= to) r.week.push(item);
    }
  }
  for (const r of rows) for (const k of ['done', 'late', 'blocked', 'week'] as const) r[k].sort((a, b) => a.date.localeCompare(b.date));
  return { from, to, rows: rows.filter((r) => r.person || r.done.length + r.late.length + r.blocked.length + r.week.length) };
}

const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const line = (i: ReviewItem, extra = '') => `  - ${i.step.title} (${i.project.title}${extra})`;

/** The recap mail, plain text: Greg reads it, edits it if he wants, and sends it himself. */
export function recapText(review: ReturnType<typeof weeklyReview>): { subject: string; body: string } {
  const head = new Date(`${review.from}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const out: string[] = ['Salut l’équipe,', '', `Le point de la semaine du ${head} :`];
  for (const r of review.rows) {
    const parts: string[] = [];
    if (r.done.length) parts.push('✅ Fait', ...r.done.map((i) => line(i)));
    if (r.late.length) parts.push('⏰ En retard', ...r.late.map((i) => line(i, `, prévu ${short(i.date)}`)));
    if (r.blocked.length) parts.push('⛔ Bloqué', ...r.blocked.map((i) => line(i, i.step.blocked_reason ? ` : ${i.step.blocked_reason}` : '')));
    if (r.week.length) parts.push('📅 Cette semaine', ...r.week.map((i) => line(i, `, ${short(i.date)}`)));
    if (!parts.length) continue;
    out.push('', `— ${r.person?.name ?? 'Sans responsable'} —`, ...parts);
  }
  if (out.length === 3) out.push('', 'Rien de prévu ni en retard cette semaine.');
  out.push('', 'Bonne semaine !');
  return { subject: `Point de la semaine du ${head}`, body: out.join('\n') };
}
