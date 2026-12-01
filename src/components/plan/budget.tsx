'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { usePlanWrite } from '@/hooks/use-plan';
import { BUDGET_KINDS, FUNDERS, GRANT_STATUS, budgetTotals, euros, type BudgetKind, type PlanBudgetLine } from '@/lib/plan/budget';
import { daysBetween, type PlanProject } from '@/lib/plan/model';
import { cn } from '@/lib/utils';

const field = 'h-7 rounded-md border border-transparent bg-transparent px-1.5 text-[13px] outline-none hover:border-border focus:border-primary/60 focus:bg-background';
const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/\s/g, '').replace(',', '.')));

function Totals({ lines }: { lines: PlanBudgetLine[] }) {
  const t = budgetTotals(lines);
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12.5px]">
      <span>
        Dépenses <b className="tabular-nums">{euros(t.expensePlanned)}</b>
        {t.expenseActual > 0 && <span className="text-muted-foreground"> ({euros(t.expenseActual)} payées)</span>}
      </span>
      <span>
        Recettes <b className="tabular-nums">{euros(t.incomePlanned)}</b>
        {t.incomeActual > 0 && <span className="text-muted-foreground"> ({euros(t.incomeActual)} encaissées)</span>}
      </span>
      <span>
        Aides <b className="tabular-nums">{euros(t.grantsObtained)}</b> obtenues
        {t.grantsPending > 0 && <span className="text-muted-foreground"> (+{euros(t.grantsPending)} en attente)</span>}
      </span>
      <span className={cn('font-semibold', t.balance < 0 ? 'text-[hsl(var(--status-urgent))]' : 'text-[hsl(var(--stage-confirme))]')}>
        Solde {euros(t.balance)}
        {t.grantsPending > 0 && <span className="font-normal text-muted-foreground"> ({euros(t.balanceIfGranted)} si les aides passent)</span>}
      </span>
    </div>
  );
}

function LineRow({ l }: { l: PlanBudgetLine }) {
  const write = usePlanWrite();
  const save = (patch: Record<string, unknown>) => write.mutate({ op: 'update', table: 'plan_budget', id: l.id, patch });
  const [label, setLabel] = useState(l.label);
  const [funder, setFunder] = useState(l.funder ?? '');
  const [planned, setPlanned] = useState(String(l.planned || ''));
  const [actual, setActual] = useState(l.actual == null ? '' : String(l.actual));
  const grant = l.kind === 'grant';
  return (
    <tr className="group border-t">
      <td className="py-0.5 pr-1">
        <input value={label} onChange={(e) => setLabel(e.target.value)} onBlur={() => label.trim() && label !== l.label && save({ label: label.trim() })} className={cn(field, 'w-full')} />
      </td>
      <td className="py-0.5 pr-1">
        {grant && (
          <input value={funder} onChange={(e) => setFunder(e.target.value)} onBlur={() => funder !== (l.funder ?? '') && save({ funder: funder.trim() || null })} list="plan-funders" placeholder="Organisme" className={cn(field, 'w-full')} />
        )}
      </td>
      <td className="py-0.5 pr-1">
        {grant && (
          <select value={l.status ?? 'a_demander'} onChange={(e) => save({ status: e.target.value })} className={cn(field, 'w-full')} style={{ color: GRANT_STATUS.find((g) => g.key === (l.status ?? 'a_demander'))?.color }}>
            {GRANT_STATUS.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
        )}
      </td>
      <td className="py-0.5 pr-1">
        {grant && <input type="date" value={l.due_date ?? ''} onChange={(e) => save({ due_date: e.target.value || null })} className={cn(field, 'w-[8.5rem]')} title="Date limite de dépôt" />}
      </td>
      <td className="py-0.5 pr-1">
        <input inputMode="decimal" value={planned} onChange={(e) => setPlanned(e.target.value)} onBlur={() => num(planned) !== l.planned && save({ planned: num(planned) ?? 0 })} className={cn(field, 'w-24 text-right tabular-nums')} placeholder="0" />
      </td>
      <td className="py-0.5 pr-1">
        <input inputMode="decimal" value={actual} onChange={(e) => setActual(e.target.value)} onBlur={() => num(actual) !== l.actual && save({ actual: num(actual) })} className={cn(field, 'w-24 text-right tabular-nums')} placeholder="—" />
      </td>
      <td className="w-6 py-0.5">
        <button type="button" onClick={() => write.mutate({ op: 'delete', table: 'plan_budget', id: l.id })} className="text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100" aria-label="Supprimer la ligne">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </td>
    </tr>
  );
}

/** The budget of one project, inside its block. */
export function ProjectBudget({ project, lines }: { project: PlanProject; lines: PlanBudgetLine[] }) {
  const write = usePlanWrite();
  const [kind, setKind] = useState<BudgetKind>('expense');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const add = () => {
    if (!label.trim()) return;
    write.mutate(
      { op: 'insert', table: 'plan_budget', rows: [{ project_id: project.id, kind, label: label.trim(), planned: num(amount) ?? 0, ...(kind === 'grant' ? { status: 'a_demander', funder: FUNDERS.find((f) => label.toLowerCase().includes(f.toLowerCase())) ?? null } : {}) }] },
      { onSuccess: () => (setLabel(''), setAmount('')) },
    );
  };
  return (
    <div className="mt-4 space-y-2">
      <p className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">Budget</p>
      {lines.length > 0 && <Totals lines={lines} />}
      <datalist id="plan-funders">
        {FUNDERS.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      {BUDGET_KINDS.map((k) => {
        const mine = lines.filter((l) => l.kind === k.key);
        if (!mine.length) return null;
        return (
          <div key={k.key} className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[12px]">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="w-[34%] px-1.5 font-medium">{k.label}s</th>
                  <th className="px-1.5 font-normal">{k.key === 'grant' ? 'Organisme' : ''}</th>
                  <th className="px-1.5 font-normal">{k.key === 'grant' ? 'Où en est-on' : ''}</th>
                  <th className="px-1.5 font-normal">{k.key === 'grant' ? 'Date limite' : ''}</th>
                  <th className="px-1.5 text-right font-normal">Prévu</th>
                  <th className="px-1.5 text-right font-normal">{k.key === 'expense' ? 'Payé' : k.key === 'income' ? 'Encaissé' : 'Accordé'}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {mine.map((l) => (
                  <LineRow key={l.id} l={l} />
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-1.5">
        <select value={kind} onChange={(e) => setKind(e.target.value as BudgetKind)} className="h-8 rounded-md border bg-background px-2 text-[13px]">
          {BUDGET_KINDS.map((k) => (
            <option key={k.key} value={k.key}>
              {k.label}
            </option>
          ))}
        </select>
        <input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={BUDGET_KINDS.find((k) => k.key === kind)!.hint} className="h-8 min-w-[12rem] flex-1 rounded-md border bg-background px-2 text-[13px] outline-none focus:border-primary/60" />
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Montant €" className="h-8 w-28 rounded-md border bg-background px-2 text-right text-[13px] outline-none focus:border-primary/60" />
        <button type="button" onClick={add} disabled={!label.trim()} className="flex h-8 items-center gap-1 rounded-md border bg-background px-2.5 text-[13px] disabled:opacity-40">
          <Plus className="h-3.5 w-3.5" /> Ajouter
        </button>
      </div>
    </div>
  );
}

/** Every project's budget and the grants to follow, for the season. */
export function SeasonBudget({ projects, lines, today }: { projects: PlanProject[]; lines: PlanBudgetLine[]; today: string }) {
  const live = projects.filter((p) => !p.proposed_by);
  const mine = lines.filter((l) => live.some((p) => p.id === l.project_id));
  if (!mine.length) return null;
  const grants = mine
    .filter((l) => l.kind === 'grant' && (l.status === 'a_demander' || l.status === 'demandee' || !l.status))
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'));
  return (
    <section>
      <h2 className="mb-1 text-[19px] font-semibold">Budget de la saison</h2>
      <Totals lines={mine} />
      <div className="mt-3 divide-y border-y">
        {live.map((p) => {
          const l = mine.filter((x) => x.project_id === p.id);
          if (!l.length) return null;
          const t = budgetTotals(l);
          return (
            <button key={p.id} type="button" onClick={() => document.getElementById(`projet-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="flex w-full items-center gap-3 px-1 py-2 text-left text-[13.5px] hover:bg-secondary/60">
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              <span className="tabular-nums text-muted-foreground">−{euros(t.expensePlanned)}</span>
              <span className="tabular-nums text-muted-foreground">+{euros(t.incomePlanned + t.grantsObtained)}</span>
              <span className={cn('w-24 text-right font-semibold tabular-nums', t.balance < 0 ? 'text-[hsl(var(--status-urgent))]' : 'text-[hsl(var(--stage-confirme))]')}>{euros(t.balance)}</span>
            </button>
          );
        })}
      </div>
      {grants.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-[13px] font-semibold">Aides à suivre</p>
          <div className="divide-y border-y">
            {grants.map((g) => {
              const n = g.due_date ? daysBetween(today, g.due_date) : null;
              const st = GRANT_STATUS.find((x) => x.key === (g.status ?? 'a_demander'))!;
              return (
                <div key={g.id} className="flex items-center gap-3 px-1 py-2 text-[13px]">
                  <span className="min-w-0 flex-1 truncate">
                    {g.funder ? <b className="font-medium">{g.funder}</b> : null}
                    {g.funder ? ' · ' : ''}
                    {g.label}
                    <span className="text-muted-foreground"> · {live.find((p) => p.id === g.project_id)?.title}</span>
                  </span>
                  <span className="tabular-nums">{euros(g.planned)}</span>
                  <span className="w-20 text-[12px] font-medium" style={{ color: st.color }}>
                    {st.label}
                  </span>
                  <span className={cn('w-28 text-right text-[12.5px] tabular-nums', n !== null && g.status !== 'demandee' && n < 0 ? 'font-medium text-[hsl(var(--status-urgent))]' : n !== null && g.status !== 'demandee' && n <= 14 ? 'font-medium text-[hsl(var(--status-warning))]' : 'text-muted-foreground')}>
                    {g.due_date ? `${short(g.due_date)} · ${n! < 0 ? `il y a ${-n!} j` : n === 0 ? 'aujourd’hui' : `J-${n}`}` : 'sans date'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
