import { describe, expect, test } from 'vitest';
import { TEMPLATES, addDays, autoDone, checkProgress, templateInfo, templateRows, computeAuto, currentValue, pace, slips, stepDate, stepEnd, upcomingSteps, type PlanGoal, type PlanStep } from '../model';
import { contactKind, kindFromRole, roleLine } from '../../contacts/roles';

const goal = (o: Partial<PlanGoal>): PlanGoal => ({
  id: 'g', axis: 'live', title: 't', metric: 'manual', unit: 'dates', baseline: 0, target: 20,
  start_date: '2027-01-01', deadline: '2027-12-31', notes: null, archived_at: null, created_at: '2027-01-01', ...o,
});

describe('plan', () => {
  test('dates relative to the target', () => {
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(stepDate({ target_date: '2027-05-15' }, { offset_days: -56 })).toBe('2027-03-20');
  });

  test('auto metrics from deals', () => {
    const data = {
      deals: [
        { stage: 'termine', concert_date: '2027-02-10', fee: 300, first_contact_at: '2026-11-01', created_at: '2026-11-01', venue: { city: 'Lyon', type: 'salle' } },
        { stage: 'confirme', concert_date: '2027-06-10', fee: 500, first_contact_at: '2027-01-05', created_at: '2027-01-05', venue: { city: 'Grenoble', type: 'festival' } },
        { stage: 'refuse', concert_date: null, fee: null, first_contact_at: '2027-01-10', created_at: '2027-01-10', venue: null },
        { stage: 'contacte', concert_date: null, fee: null, first_contact_at: '2027-01-12', created_at: '2027-01-12', venue: null },
      ],
      contacts: [],
    };
    const c = (m: string) => computeAuto(m, data, '2027-01-01', '2027-12-31', '2027-04-01');
    expect(c('auto:dates_jouees')).toBe(1);
    expect(c('auto:dates_confirmees')).toBe(2);
    expect(c('auto:hors_lyon')).toBe(1);
    expect(c('auto:festivals')).toBe(1);
    expect(c('auto:cachets')).toBe(800);
    expect(c('auto:cachet_moyen')).toBe(400);
    expect(c('auto:demarches')).toBe(3);
    expect(c('auto:taux_reponse')).toBe(67);
  });

  test('pace against a straight line', () => {
    const g = goal({});
    expect(pace(g, 10, '2027-07-01').state).toBe('on_track');
    expect(pace(g, 2, '2027-07-01').state).toBe('behind');
    expect(pace(g, 16, '2027-07-01').state).toBe('ahead');
    expect(pace(g, 20, '2027-07-01').state).toBe('done');
    expect(pace(g, 5, '2028-01-05').state).toBe('missed');
  });

  test('manual value = latest reading', () => {
    const g = goal({ metric: 'manual', baseline: 800 });
    const empty = { deals: [], contacts: [] };
    expect(currentValue(g, [], empty, '2027-03-01')).toBe(800);
    expect(currentValue(g, [{ id: '1', goal_id: 'g', value: 900, measured_at: '2027-02-01' }, { id: '2', goal_id: 'g', value: 1200, measured_at: '2027-03-01' }], empty, '2027-03-01')).toBe(1200);
  });

  test('upcoming steps skip done and far ones', () => {
    const p = { id: 'p', title: 'EP', template: null, target_date: '2027-03-01', notes: null, archived_at: null, created_at: '' };
    const steps = [
      { id: 'a', project_id: 'p', title: 'late', phase: null, offset_days: -30, done_at: null, notes: null },
      { id: 'b', project_id: 'p', title: 'done', phase: null, offset_days: -25, done_at: 'x', notes: null },
      { id: 'c', project_id: 'p', title: 'far', phase: null, offset_days: 0, done_at: null, notes: null },
    ];
    expect(upcomingSteps([p], steps, '2027-02-05').map((x) => x.step.id)).toEqual(['a']);
  });
});

describe('contact roles', () => {
  test('guessed from the title', () => {
    expect(kindFromRole('Directeur / Programmateur')).toBe('programmateur');
    expect(kindFromRole('Association programmatrice')).toBe('promoteur');
    expect(kindFromRole('Booking')).toBe('booker');
    expect(kindFromRole('Producteur / label')).toBe('label');
    expect(kindFromRole('Co-gérant / Directeur artistique')).toBe('programmateur');
    expect(kindFromRole('Président / Programmateur')).toBe('programmateur');
    expect(kindFromRole('Direction')).toBe('direction');
    expect(kindFromRole('Accompagnateur')).toBe('accompagnement');
    expect(kindFromRole('Contact')).toBeNull();
  });
  test('saved kind wins, else role, else venue type', () => {
    expect(contactKind({ kind: 'manager', role: 'Programmateur' })).toEqual({ kind: 'manager', sure: true });
    expect(contactKind({ role: 'Contact', venue: { type: 'festival' } })).toEqual({ kind: 'organisateur', sure: false });
    expect(roleLine({ kind: 'programmateur', role: 'Programmateur' })).toBe('Programmateur·rice');
    expect(roleLine({ kind: 'direction', role: 'Directeur / Programmateur' })).toBe('Direction · Directeur / Programmateur');
  });
});

describe('steps: dependencies and CRM ticks', () => {
  const p = { id: 'p', title: 'Single', template: 'single', target_date: '2027-05-01', notes: null, archived_at: null, created_at: '2027-01-01' };
  const st = (id: string, offset_days: number, o: Partial<PlanStep> = {}): PlanStep => ({ id, project_id: 'p', title: id, phase: null, offset_days, done_at: null, notes: null, ...o });

  test('a late step pushes what waits for it, as far as the chain goes', () => {
    // master due 1 Apr, still open on 10 Apr: ends 10 Apr at best.
    const steps = [
      st('master', -30),
      st('distrib', -25, { depends_on: ['master'], duration_days: 3 }), // 6→9 Apr, can't start before 10 Apr: +4, ends 13 Apr
      st('pitch', -20, { depends_on: ['distrib'] }), // 11 Apr, needs 13 Apr: +2
      st('presse', -14, { depends_on: ['pitch'] }), // 17 Apr: room enough
      st('free', -20),
    ];
    const r = slips([p], steps, '2027-04-10');
    expect(r.steps.get('distrib')).toEqual({ days: 4, cause: 'master' });
    expect(r.steps.get('pitch')).toEqual({ days: 2, cause: 'master' });
    expect(r.steps.has('presse')).toBe(false);
    expect(r.steps.has('free')).toBe(false);
    expect(r.projects.size).toBe(0);
  });

  test('the J day threatened; done steps and loops do not push', () => {
    const steps = [st('late', -2), st('sortie', 0, { depends_on: ['late', 'done'] }), st('done', -1, { done_at: '2027-04-01' }), st('a', 5, { depends_on: ['b'] }), st('b', 5, { depends_on: ['a'] })];
    const r = slips([p], steps, '2027-05-03');
    expect(r.projects.get('p')).toEqual({ days: 2, cause: 'late' });
    expect(r.steps.has('a')).toBe(false);
  });

  test('end of a step that lasts, CRM ticks, checklist progress', () => {
    expect(stepEnd(p, { offset_days: -21, duration_days: 20 })).toBe('2027-04-30');
    const steps = [st('a', 0, { deal_id: 'd1' }), st('b', 0, { deal_id: 'd2' }), st('c', 0, { task_id: 't1' }), st('d', 0, { deal_id: 'd1', done_at: '2027-01-01' })];
    expect(autoDone(steps, [{ id: 'd1', stage: 'confirme' }, { id: 'd2', stage: 'negociation' }], [{ id: 't1', completed_at: '2027-02-02' }]).map((s) => s.id)).toEqual(['a', 'c']);
    expect(checkProgress({ checklist: [{ text: 'x', done: true }, { text: 'y', done: false }] })).toEqual({ done: 1, total: 2 });
    expect(checkProgress({ checklist: [] })).toBeNull();
  });
});

describe('templates come chained', () => {
  test('dependencies point at sibling steps, earlier in the template', () => {
    for (const t of TEMPLATES) for (const [i, s] of t.steps.entries()) for (const j of s.after ?? []) expect(j).toBeLessThan(i);
    let n = 0;
    const rows = templateRows(templateInfo('candidature')!, 'p', true, () => `id${n++}`);
    expect(rows.map((r) => r.depends_on)).toEqual([[], ['id0'], ['id1'], ['id2'], ['id3'], ['id4']]);
    expect(templateRows(templateInfo('candidature')!, 'p', false)[1]).not.toHaveProperty('depends_on');
  });
});
