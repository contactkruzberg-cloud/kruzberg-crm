// Budget d'un projet : dépenses, recettes, aides. Pur.

export type BudgetKind = 'expense' | 'income' | 'grant';
export type GrantStatus = 'a_demander' | 'demandee' | 'obtenue' | 'refusee';

export interface PlanBudgetLine {
  id: string;
  project_id: string;
  kind: BudgetKind;
  label: string;
  funder: string | null;
  status: GrantStatus | null;
  planned: number;
  actual: number | null;
  due_date: string | null;
  notes: string | null;
  created_at: string;
}

export const BUDGET_KINDS: { key: BudgetKind; label: string; hint: string }[] = [
  { key: 'expense', label: 'Dépense', hint: 'Studio, mix, mastering, pressage, clip, promo, transport…' },
  { key: 'income', label: 'Recette', hint: 'Cachets, billetterie, merch, ventes, streaming…' },
  { key: 'grant', label: 'Aide', hint: 'CNM, SACEM, Adami, Spedidam, Région, Ville…' },
];

export const GRANT_STATUS: { key: GrantStatus; label: string; color: string }[] = [
  { key: 'a_demander', label: 'À demander', color: 'hsl(var(--muted-foreground))' },
  { key: 'demandee', label: 'Demandée', color: 'hsl(var(--status-warning))' },
  { key: 'obtenue', label: 'Obtenue', color: 'hsl(var(--stage-confirme))' },
  { key: 'refusee', label: 'Refusée', color: 'hsl(var(--status-urgent))' },
];

/** Funders an emerging band in musiques actuelles usually asks. */
export const FUNDERS = ['CNM', 'SACEM', 'Adami', 'Spedidam', 'FCM', 'Région Auvergne-Rhône-Alpes', 'Ville de Lyon', 'Métropole de Lyon', 'DRAC', 'Département du Rhône'];

export interface BudgetTotals {
  expensePlanned: number;
  expenseActual: number;
  incomePlanned: number;
  incomeActual: number;
  grantsObtained: number;
  /** Asked or still to ask. */
  grantsPending: number;
  /** Planned income + grants obtained − planned expenses. */
  balance: number;
  /** The same if every pending grant comes through. */
  balanceIfGranted: number;
}

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

export function budgetTotals(lines: Pick<PlanBudgetLine, 'kind' | 'status' | 'planned' | 'actual'>[]): BudgetTotals {
  const t = { expensePlanned: 0, expenseActual: 0, incomePlanned: 0, incomeActual: 0, grantsObtained: 0, grantsPending: 0 };
  for (const l of lines) {
    if (l.kind === 'expense') {
      t.expensePlanned += n(l.planned);
      t.expenseActual += n(l.actual);
    } else if (l.kind === 'income') {
      t.incomePlanned += n(l.planned);
      t.incomeActual += n(l.actual);
    } else if (l.status === 'obtenue') t.grantsObtained += l.actual != null ? n(l.actual) : n(l.planned);
    else if (l.status !== 'refusee') t.grantsPending += n(l.planned);
  }
  const balance = t.incomePlanned + t.grantsObtained - t.expensePlanned;
  return { ...t, balance, balanceIfGranted: balance + t.grantsPending };
}

export const euros = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('fr-FR')} €`;
