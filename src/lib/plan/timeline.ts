// La saison vue d'en haut : semaines, collisions entre projets et charge de
// chaque personne. Pur : pas de React, pas de Supabase.
import { addDays, daysBetween, isoDay, peopleOf, slips, stepDate, type PlanPerson, type PlanProject, type PlanStep } from './model';

/** Monday of the week holding this day. */
export function weekStart(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  return addDays(iso.slice(0, 10), -((day + 6) % 7));
}

/** Who carries a step: its own people, else the project's. */
export const whoOf = (s: PlanStep, p: PlanProject | undefined) => (peopleOf(s).length ? peopleOf(s) : p ? peopleOf(p) : []);

/** Projects whose J day is a release: two of them close together compete for attention. */
export const RELEASES = ['sortie', 'single', 'clip'];
/** Steps that need the band's time and the public's attention: hard to do on the road. */
export const PROMO_PHASES = ['Promo', 'Presse', 'Sortie', 'Com', 'Dossier'];
/** Releases closer than this (days) clash. */
export const RELEASE_GAP = 14;
/** Open steps for one person in one week beyond which it jams. */
export const OVERLOAD = 4;

export interface Collision {
  id: string;
  kind: 'slip' | 'blocked' | 'release' | 'promo_live' | 'overload';
  /** Span to highlight on the timeline. */
  from: string;
  to: string;
  text: string;
  /** Person concerned (overload). */
  person?: string;
}

const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const list = (xs: string[], max = 2) => (xs.length <= max ? xs.join(', ') : `${xs.slice(0, max).join(', ')}… (+${xs.length - max})`);

export interface SeasonInput {
  projects: PlanProject[];
  steps: PlanStep[];
  people: PlanPerson[];
  /** Dates confirmed in the pipeline (YYYY-MM-DD). */
  concerts: string[];
}

/** Open steps with their date and who carries them; late ones count in the current week. */
function openSteps({ projects, steps }: SeasonInput, today: string) {
  const byId = new Map(projects.filter((p) => !p.archived_at).map((p) => [p.id, p]));
  return steps
    .filter((s) => !s.done_at && byId.has(s.project_id))
    .map((s) => {
      const p = byId.get(s.project_id)!;
      const date = stepDate(p, s);
      return { s, p, date, week: weekStart(date < today ? today : date), who: whoOf(s, p) };
    });
}

/** What will jam in the coming months, soonest first. */
export function collisions(input: SeasonInput, today: string, horizonDays = 365): Collision[] {
  const out: Collision[] = [];
  const end = addDays(today, horizonDays);
  const thisWeek = weekStart(today);

  // 1. Two releases too close together.
  const releases = input.projects
    .filter((p) => !p.archived_at && RELEASES.includes(p.template ?? '') && p.target_date >= today && p.target_date <= end)
    .sort((a, b) => a.target_date.localeCompare(b.target_date));
  for (let i = 0; i < releases.length; i++)
    for (let j = i + 1; j < releases.length; j++) {
      const a = releases[i];
      const b = releases[j];
      const gap = daysBetween(a.target_date, b.target_date);
      if (gap > RELEASE_GAP) break;
      out.push({
        id: `release-${a.id}-${b.id}`,
        kind: 'release',
        from: a.target_date,
        to: b.target_date,
        text: gap === 0 ? `« ${a.title} » et « ${b.title} » sortent le même jour (${short(a.target_date)}) : elles vont se faire de l’ombre.` : `« ${a.title} » et « ${b.title} » sortent à ${gap} jours d’écart (${short(a.target_date)}, ${short(b.target_date)}) : espace-les d’au moins ${RELEASE_GAP + 1} jours.`,
      });
    }

  // 0. A J day that will slide: late steps upstream (dependencies).
  const live = input.projects.filter((p) => !p.archived_at);
  const stepById = new Map(input.steps.map((s) => [s.id, s]));
  for (const [pid, slip] of slips(live, input.steps, today).projects) {
    const p = live.find((x) => x.id === pid)!;
    out.push({
      id: `slip-${pid}`,
      kind: 'slip',
      from: p.target_date,
      to: addDays(p.target_date, slip.days),
      text: `« ${p.title} » : le jour J (${short(p.target_date)}) risque de glisser de ${slip.days} jour${slip.days > 1 ? 's' : ''}, à cause de « ${stepById.get(slip.cause)?.title ?? '?'} » en retard.`,
    });
  }

  const open = openSteps(input, today).filter((x) => x.week <= end);

  // Blocked steps, whatever their date.
  for (const x of open)
    if (x.s.status === 'blocked')
      out.push({
        id: `blocked-${x.s.id}`,
        kind: 'blocked',
        from: x.date,
        to: x.date,
        text: `Bloqué : « ${x.s.title} » (${x.p.title})${x.s.blocked_reason ? `, ${x.s.blocked_reason}` : ''}.`,
      });

  // 2. Promo or a dossier to write in a week on the road.
  const shows = new Map<string, number>();
  for (const c of input.concerts) if (c >= thisWeek && c <= end) shows.set(weekStart(c), (shows.get(weekStart(c)) ?? 0) + 1);
  for (const [week, n] of [...shows].sort(([a], [b]) => a.localeCompare(b))) {
    if (n < 2) continue;
    const promo = open.filter((x) => x.week === week && PROMO_PHASES.includes(x.s.phase ?? ''));
    if (!promo.length) continue;
    out.push({
      id: `live-${week}`,
      kind: 'promo_live',
      from: week,
      to: addDays(week, 6),
      text: `Semaine du ${short(week)} : ${n} concerts et ${promo.length} étape${promo.length > 1 ? 's' : ''} de promo ou de dossier (${list(promo.map((x) => x.s.title))}). Avance-les ou décale-les.`,
    });
  }

  // 3. Someone with too much in one week.
  const load = new Map<string, typeof open>();
  for (const x of open) for (const id of x.who) load.set(`${id}|${x.week}`, [...(load.get(`${id}|${x.week}`) ?? []), x]);
  for (const [key, xs] of load) {
    if (xs.length < OVERLOAD) continue;
    const [id, week] = key.split('|');
    const who = input.people.find((p) => p.id === id);
    if (!who) continue;
    out.push({
      id: `load-${key}`,
      kind: 'overload',
      from: week,
      to: addDays(week, 6),
      person: id,
      text: `${who.name} : ${xs.length} étapes ${week === thisWeek ? 'cette semaine (retards compris)' : `la semaine du ${short(week)}`}. Répartis-en quelques-unes.`,
    });
  }

  const rank = (c: Collision) => (c.kind === 'slip' ? 0 : c.kind === 'blocked' ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b) || a.from.localeCompare(b.from) || a.kind.localeCompare(b.kind));
}

export interface WorkloadRow {
  /** Person id, or null for steps nobody carries. */
  id: string | null;
  late: number;
  /** Open steps per week, aligned with `weeks`. */
  counts: number[];
}

/** Open steps per person and per week, from this week on; late ones apart. */
export function workload(input: SeasonInput, today: string, nWeeks = 8): { weeks: string[]; rows: WorkloadRow[] } {
  const first = weekStart(today);
  const weeks = Array.from({ length: nWeeks }, (_, i) => addDays(first, i * 7));
  const ids: (string | null)[] = [...input.people.map((p) => p.id), null];
  const rows = ids.map((id) => ({ id, late: 0, counts: weeks.map(() => 0) }));
  const row = new Map(rows.map((r) => [r.id, r]));
  for (const x of openSteps(input, today)) {
    const known = x.who.filter((w) => row.has(w));
    for (const id of known.length ? known : [null]) {
      const r = row.get(id)!;
      if (x.date < today) r.late++;
      else {
        const i = weeks.indexOf(weekStart(x.date));
        if (i >= 0) r.counts[i]++;
      }
    }
  }
  // Nobody-carries row only when it has something.
  return { weeks, rows: rows.filter((r) => r.id !== null || r.late || r.counts.some(Boolean)) };
}

/** Days shown on the timeline: from a month before today (or the first open step) to the last date. */
export function seasonSpan(dates: string[], today: string) {
  const floor = addDays(today, -90);
  const min = [addDays(today, -30), ...dates.filter((d) => d >= floor)].sort()[0];
  const max = [addDays(today, 150), ...dates].sort().at(-1)!;
  const start = `${min.slice(0, 7)}-01`;
  const [y, m] = max.slice(0, 7).split('-').map(Number);
  const end = isoDay(new Date(y, m, 1)); // first day of the month after max
  const months: string[] = [];
  for (let d = start; d < end; ) {
    months.push(d);
    const [yy, mm] = d.split('-').map(Number);
    d = isoDay(new Date(yy, mm, 1));
  }
  return { start, end, days: daysBetween(start, end), months };
}
