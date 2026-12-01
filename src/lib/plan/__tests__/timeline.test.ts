import { describe, expect, test } from 'vitest';
import { collisions, seasonSpan, weekStart, workload } from '../timeline';
import type { PlanPerson, PlanProject, PlanStep } from '../model';

const proj = (id: string, target_date: string, template: string | null = null, people: string[] = []): PlanProject => ({
  id, title: id.toUpperCase(), template, target_date, people, notes: null, archived_at: null, created_at: '2027-01-01',
});
let n = 0;
const step = (project_id: string, offset_days: number, o: Partial<PlanStep> = {}): PlanStep => ({
  id: `s${n++}`, project_id, title: `étape ${n}`, phase: null, offset_days, done_at: null, notes: null, ...o,
});
const people: PlanPerson[] = [
  { id: 'greg', name: 'Greg', color: '#30D158', sort: 0 },
  { id: 'lou', name: 'Lou', color: '#FF375F', sort: 1 },
];
const today = '2027-03-03'; // a Wednesday

describe('timeline', () => {
  test('weeks start on Monday', () => {
    expect(weekStart('2027-03-03')).toBe('2027-03-01');
    expect(weekStart('2027-03-07')).toBe('2027-03-01'); // Sunday
    expect(weekStart('2027-03-08')).toBe('2027-03-08');
  });

  test('two releases too close clash, far apart do not', () => {
    const c = collisions({ projects: [proj('a', '2027-05-10', 'single'), proj('b', '2027-05-17', 'sortie'), proj('c', '2027-07-01', 'single'), proj('t', '2027-05-12', 'tournee')], steps: [], people, concerts: [] }, today);
    expect(c.map((x) => x.id)).toEqual(['release-a-b']);
    expect(c[0].text).toContain('7 jours');
  });

  test('promo in a week with two confirmed shows', () => {
    const projects = [proj('a', '2027-04-20', 'single')];
    const steps = [step('a', -7, { phase: 'Promo', title: 'Teasers' }), step('a', -8, { phase: 'Admin' })];
    const c = collisions({ projects, steps, people, concerts: ['2027-04-14', '2027-04-16'] }, today);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ kind: 'promo_live', from: '2027-04-12' });
    expect(c[0].text).toContain('Teasers');
    // One show only: no alert.
    expect(collisions({ projects, steps, people, concerts: ['2027-04-14'] }, today)).toHaveLength(0);
  });

  test('overload: a step counts for its own people, else the project lead; late ones land this week', () => {
    const projects = [proj('a', '2027-03-20', null, ['lou'])];
    const steps = [step('a', -1, { people: ['greg'] }), step('a', -2, { people: ['greg'] }), step('a', -3, { people: ['greg'] }), step('a', -40, { people: ['greg'] }), step('a', -1)];
    // 3 steps the week of 15 March + 1 late (this week) for Greg; Lou gets the unassigned one.
    expect(collisions({ projects, steps, people, concerts: [] }, today)).toHaveLength(0);
    steps.push(step('a', -4, { people: ['greg'] }));
    const c = collisions({ projects, steps, people, concerts: [] }, today);
    expect(c.map((x) => [x.kind, x.person, x.from])).toEqual([['overload', 'greg', '2027-03-15']]);
    const w = workload({ projects, steps, people, concerts: [] }, today, 4);
    expect(w.weeks).toEqual(['2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22']);
    expect(w.rows).toEqual([
      { id: 'greg', late: 1, counts: [0, 0, 4, 0] },
      { id: 'lou', late: 0, counts: [0, 0, 1, 0] },
    ]);
  });

  test('done steps and archived projects do not count; nobody-carries row appears when needed', () => {
    const projects = [proj('a', '2027-03-20'), { ...proj('z', '2027-03-20'), archived_at: '2027-01-01' }];
    const steps = [step('a', 0), step('a', 0, { done_at: '2027-03-01' }), step('z', 0, { people: ['greg'] })];
    const w = workload({ projects, steps, people, concerts: [] }, today, 3);
    expect(w.rows.at(-1)).toEqual({ id: null, late: 0, counts: [0, 0, 1] });
    expect(w.rows[0].counts).toEqual([0, 0, 0]);
  });

  test('season span covers the dates, whole months', () => {
    const s = seasonSpan(['2027-09-12', '2026-01-01'], today);
    expect(s.start).toBe('2027-02-01'); // a date too old is left out (90 days floor), a month before today kept
    expect(s.months.at(-1)).toBe('2027-09-01');
    expect(s.end).toBe('2027-10-01');
  });

  test('a threatened J day and blocked steps come first', () => {
    const projects = [proj('a', '2027-03-10', 'single')];
    const steps = [step('a', -10, { id: 'late', title: 'Master' }), step('a', 0, { depends_on: ['late'] }), step('a', 2, { status: 'blocked', blocked_reason: 'en attente du distributeur', title: 'Pitch' })];
    const c = collisions({ projects, steps, people, concerts: [] }, '2027-03-12');
    expect(c.map((x) => x.kind)).toEqual(['slip', 'blocked']);
    expect(c[0].text).toContain('« Master »');
    expect(c[1].text).toContain('en attente du distributeur');
  });
});
