import { describe, expect, test } from 'vitest';
import { budgetTotals, euros } from '../budget';
import { recapText, weeklyReview } from '../review';
import type { PlanPerson, PlanProject, PlanStep } from '../model';

describe('budget', () => {
  test('totals and balance, refused grants left out', () => {
    const t = budgetTotals([
      { kind: 'expense', status: null, planned: 3000, actual: 2800 },
      { kind: 'expense', status: null, planned: 500, actual: null },
      { kind: 'income', status: null, planned: 1200, actual: 400 },
      { kind: 'grant', status: 'obtenue', planned: 2000, actual: 1500 },
      { kind: 'grant', status: 'demandee', planned: 800, actual: null },
      { kind: 'grant', status: 'a_demander', planned: 300, actual: null },
      { kind: 'grant', status: 'refusee', planned: 5000, actual: null },
    ]);
    expect(t).toEqual({ expensePlanned: 3500, expenseActual: 2800, incomePlanned: 1200, incomeActual: 400, grantsObtained: 1500, grantsPending: 1100, balance: -800, balanceIfGranted: 300 });
    expect(euros(-800)).toMatch(/^−800\s€$/);
  });
});

describe('weekly review', () => {
  const people: PlanPerson[] = [{ id: 'greg', name: 'Greg', color: '#30D158', sort: 0 }, { id: 'lou', name: 'Lou', color: '#FF375F', sort: 1 }];
  const p: PlanProject = { id: 'p', title: 'Single', template: 'single', target_date: '2027-03-20', notes: null, archived_at: null, created_at: '2027-01-01', people: ['lou'] };
  const draft: PlanProject = { ...p, id: 'd', title: 'Proposé', proposed_by: 'claude' };
  const st = (id: string, offset_days: number, o: Partial<PlanStep> = {}): PlanStep => ({ id, project_id: 'p', title: id, phase: null, offset_days, done_at: null, notes: null, ...o });
  const today = '2027-03-03'; // Wednesday

  test('done in the last 7 days, late, blocked, this week; per person', () => {
    const steps = [
      st('mixé', -20, { done_at: '2027-02-28T10:00:00Z', people: ['greg'] }),
      st('ancien', -30, { done_at: '2027-02-10T10:00:00Z', people: ['greg'] }),
      st('pitch', -19, { people: ['greg'] }), // 1 Mar: late
      st('presse', -16), // 4 Mar → Lou (project lead), this week
      st('teasers', -10, { status: 'blocked', blocked_reason: 'pas de visuel', people: ['greg'] }),
      st('plus tard', -5, { people: ['greg'] }),
      { ...st('x', -16, { people: ['greg'] }), project_id: 'd' },
    ];
    const r = weeklyReview([p, draft], steps, people, today);
    expect([r.from, r.to]).toEqual(['2027-03-01', '2027-03-07']);
    const greg = r.rows.find((x) => x.person?.id === 'greg')!;
    expect([greg.done, greg.late, greg.blocked, greg.week].map((l) => l.map((i) => i.step.id))).toEqual([['mixé'], ['pitch'], ['teasers'], []]);
    expect(r.rows.find((x) => x.person?.id === 'lou')!.week.map((i) => i.step.id)).toEqual(['presse']);
    expect(r.rows.some((x) => x.person === null)).toBe(false);

    const { subject, body } = recapText(r);
    expect(subject).toBe('Point de la semaine du 1 mars');
    expect(body).toContain('— Greg —\n✅ Fait\n  - mixé (Single)\n⏰ En retard\n  - pitch (Single, prévu lun. 1 mars)\n⛔ Bloqué\n  - teasers (Single : pas de visuel)');
    expect(body).toContain('— Lou —\n📅 Cette semaine\n  - presse (Single, jeu. 4 mars)');
  });
});
