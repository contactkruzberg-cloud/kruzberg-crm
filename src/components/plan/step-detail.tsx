'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Briefcase, Check, CheckSquare, ExternalLink, Link2, MapPin, Plus, User, X } from 'lucide-react';
import { useContacts } from '@/hooks/use-contacts';
import { useDeals } from '@/hooks/use-deals';
import { usePlanWrite } from '@/hooks/use-plan';
import { useTasks } from '@/hooks/use-tasks';
import { useVenues } from '@/hooks/use-venues';
import { normalizeHref } from '@/lib/email/compose';
import { daysBetween, stepDate, stepEnd, type CheckItem, type PlanProject, type PlanStep, type StepLink } from '@/lib/plan/model';
import { cn } from '@/lib/utils';

const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const field = 'h-8 rounded-md border bg-background px-2 text-[13px] outline-none focus:border-primary/60';

export const STATUS_OPTIONS = [
  { key: 'todo', label: 'À faire' },
  { key: 'doing', label: 'En cours' },
  { key: 'blocked', label: 'Bloqué' },
  { key: 'done', label: 'Fait' },
] as const;
export const statusOf = (s: PlanStep) => (s.done_at ? 'done' : (s.status ?? 'todo'));

function Block({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      {children}
      {hint && <p className="text-[11.5px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Search a CRM list and pick one item. */
function EntityPicker<T extends { id: string }>({
  icon: Icon,
  label,
  value,
  items,
  name,
  sub,
  href,
  onChange,
}: {
  icon: typeof User;
  label: string;
  value: string | null | undefined;
  items: T[];
  name: (x: T) => string;
  sub?: (x: T) => string | null | undefined;
  href: (x: T) => string;
  onChange: (id: string | null) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const current = value ? items.find((x) => x.id === value) : null;
  const found = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return items.slice(0, 8);
    return items.filter((x) => `${name(x)} ${sub?.(x) ?? ''}`.toLowerCase().includes(n)).slice(0, 8);
  }, [q, items, name, sub]);

  if (current)
    return (
      <span className="flex items-center gap-1.5 text-[13px]">
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <Link href={href(current)} className="min-w-0 truncate text-primary hover:underline">
          {name(current)}
        </Link>
        {sub?.(current) && <span className="truncate text-muted-foreground">· {sub(current)}</span>}
        <button type="button" onClick={() => onChange(null)} className="ml-auto shrink-0 text-muted-foreground hover:text-foreground" aria-label={`Détacher ${label.toLowerCase()}`}>
          <X className="h-3.5 w-3.5" />
        </button>
      </span>
    );
  return (
    <div className="relative">
      <span className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => (setQ(e.target.value), setOpen(true))}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={label}
          className={cn(field, 'h-7 min-w-0 flex-1')}
        />
      </span>
      {open && found.length > 0 && (
        <div className="absolute left-5 right-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-lg border bg-popover p-1 shadow-pop">
          {found.map((x) => (
            <button
              key={x.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (onChange(x.id), setQ(''), setOpen(false))}
              className="block w-full truncate rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-secondary"
            >
              {name(x)}
              {sub?.(x) && <span className="text-muted-foreground"> · {sub(x)}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Everything about one step, opened under its row. */
export function StepDetail({ p, s, steps, projects }: { p: PlanProject; s: PlanStep; steps: PlanStep[]; projects: PlanProject[] }) {
  const write = usePlanWrite();
  const save = (patch: Record<string, unknown>) => write.mutate({ op: 'update', table: 'plan_steps', id: s.id, patch });
  const { data: deals } = useDeals();
  const { data: contacts } = useContacts();
  const { data: venues } = useVenues();
  const { data: tasks } = useTasks();

  const start = stepDate(p, s);
  const end = stepEnd(p, s);
  const status = statusOf(s);
  const [reason, setReason] = useState(s.blocked_reason ?? '');
  const [notes, setNotes] = useState(s.notes ?? '');
  const [item, setItem] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const checklist: CheckItem[] = s.checklist ?? [];
  const links: StepLink[] = s.links ?? [];
  const deps = (s.depends_on ?? []).map((id) => steps.find((x) => x.id === id)).filter((x): x is PlanStep => !!x);
  const projectOf = (x: PlanStep) => projects.find((q) => q.id === x.project_id);
  // Candidates: every other step, this project first (no step can wait for itself or twice the same).
  const candidates = useMemo(() => {
    const others = steps.filter((x) => x.id !== s.id && !(s.depends_on ?? []).includes(x.id) && projects.some((q) => q.id === x.project_id));
    return [...projects].sort((a, b) => (a.id === p.id ? -1 : b.id === p.id ? 1 : 0)).map((q) => ({ q, list: others.filter((x) => x.project_id === q.id).sort((a, b) => a.offset_days - b.offset_days) })).filter((g) => g.list.length);
  }, [steps, projects, s.id, s.depends_on, p.id]);

  const setStatus = (k: string) => {
    if (k === 'done') return save({ done_at: new Date().toISOString(), status: null });
    save({ done_at: null, status: k === 'todo' ? null : k });
  };
  const addItem = () => item.trim() && (save({ checklist: [...checklist, { text: item.trim(), done: false }] }), setItem(''));
  const addLink = () => {
    const url = normalizeHref(linkUrl);
    if (!url) return;
    save({ links: [...links, { label: linkLabel.trim() || url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), url }] });
    setLinkLabel('');
    setLinkUrl('');
  };

  return (
    <div className="mb-2 ml-[30px] grid gap-x-6 gap-y-4 rounded-xl bg-secondary/50 p-3 sm:grid-cols-2">
      <Block title="Statut">
        <div className="inline-flex rounded-lg bg-background p-0.5 text-[12.5px]">
          {STATUS_OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => setStatus(o.key)}
              className={cn(
                'rounded-md px-2.5 py-1 transition-colors',
                status === o.key ? (o.key === 'blocked' ? 'bg-[hsl(var(--status-urgent))] text-white' : o.key === 'doing' ? 'bg-primary text-primary-foreground' : o.key === 'done' ? 'bg-[hsl(var(--stage-confirme))] text-white' : 'bg-secondary font-medium') : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        {status === 'blocked' && (
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onBlur={() => reason !== (s.blocked_reason ?? '') && save({ blocked_reason: reason.trim() || null })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            placeholder="Bloqué par quoi ? (réponse du distributeur, budget…)"
            className={cn(field, 'w-full')}
            autoFocus={!s.blocked_reason}
          />
        )}
      </Block>

      <Block title="Dates" hint={s.duration_days ? `${s.duration_days + 1} jours, du ${short(start)} au ${short(end)}` : 'Un seul jour : mets une fin pour une étape qui dure (campagne presse…)'}>
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
          Du
          <input
            type="date"
            value={start}
            onChange={(e) => e.target.value && save({ offset_days: daysBetween(p.target_date, e.target.value), duration_days: Math.max(0, daysBetween(e.target.value, end)) })}
            className={field}
          />
          au
          <input type="date" value={end} min={start} onChange={(e) => e.target.value && save({ duration_days: Math.max(0, daysBetween(start, e.target.value)) })} className={field} />
        </div>
      </Block>

      <Block title="Attend que ce soit fini" hint={deps.length ? 'Si l’une prend du retard, le CRM montre ce que ça repousse, jusqu’au jour J.' : undefined}>
        <div className="flex flex-wrap gap-1.5">
          {deps.map((d) => (
            <span key={d.id} className={cn('inline-flex max-w-full items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-[12.5px]', d.done_at && 'text-muted-foreground line-through')}>
              <span className="truncate">
                {d.title}
                {d.project_id !== p.id && <span className="text-muted-foreground"> · {projectOf(d)?.title}</span>}
              </span>
              <button type="button" onClick={() => save({ depends_on: (s.depends_on ?? []).filter((id) => id !== d.id) })} className="shrink-0 text-muted-foreground hover:text-foreground" aria-label="Retirer">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        {candidates.length > 0 && (
          <select value="" onChange={(e) => e.target.value && save({ depends_on: [...(s.depends_on ?? []), e.target.value] })} className={cn(field, 'w-full text-muted-foreground')}>
            <option value="">+ Ajouter une étape à attendre…</option>
            {candidates.map(({ q, list }) => (
              <optgroup key={q.id} label={q.title}>
                {list.map((x) => (
                  <option key={x.id} value={x.id}>
                    {short(stepDate(q, x))} · {x.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </Block>

      <Block title="Lié au CRM" hint="Une opportunité confirmée ou une tâche terminée coche l’étape toute seule.">
        <div className="space-y-1.5">
          <EntityPicker icon={Briefcase} label="Opportunité" value={s.deal_id} items={deals ?? []} name={(d) => d.title || d.venue?.name || 'Opportunité'} sub={(d) => [d.venue?.city, d.concert_date && short(d.concert_date.slice(0, 10))].filter(Boolean).join(' · ')} href={(d) => `/pipeline?deal=${d.id}`} onChange={(id) => save({ deal_id: id })} />
          <EntityPicker icon={User} label="Contact" value={s.contact_id} items={contacts ?? []} name={(c) => c.name} sub={(c) => c.venue?.name} href={(c) => `/venues?contact=${c.id}`} onChange={(id) => save({ contact_id: id })} />
          <EntityPicker icon={MapPin} label="Lieu" value={s.venue_id} items={venues ?? []} name={(v) => v.name} sub={(v) => v.city} href={(v) => `/venues?id=${v.id}`} onChange={(id) => save({ venue_id: id })} />
          <EntityPicker
            icon={CheckSquare}
            label="Tâche"
            value={s.task_id}
            items={(tasks ?? []).filter((t) => !t.completed_at || t.id === s.task_id)}
            name={(t) => t.title}
            sub={(t) => t.due_date && `pour le ${short(t.due_date)}`}
            href={(t) => (t.deal_id ? `/pipeline?deal=${t.deal_id}` : '/')}
            onChange={(id) => save({ task_id: id })}
          />
        </div>
      </Block>

      <Block title={`Check-list${checklist.length ? ` · ${checklist.filter((c) => c.done).length}/${checklist.length}` : ''}`}>
        <div className="space-y-1">
          {checklist.map((c, i) => (
            <div key={i} className="group/item flex items-center gap-2 text-[13px]">
              <button
                type="button"
                onClick={() => save({ checklist: checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })}
                className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border-[1.5px]', c.done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 hover:border-foreground')}
                aria-label={c.done ? 'Décocher' : 'Cocher'}
              >
                {c.done && <Check className="h-3 w-3" strokeWidth={3} />}
              </button>
              <span className={cn('min-w-0 flex-1', c.done && 'text-muted-foreground line-through')}>{c.text}</span>
              <button type="button" onClick={() => save({ checklist: checklist.filter((_, j) => j !== i) })} className="text-muted-foreground opacity-0 hover:text-destructive group-hover/item:opacity-100" aria-label="Supprimer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input value={item} onChange={(e) => setItem(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addItem()} onBlur={addItem} placeholder="Ajouter un point" className={cn(field, 'h-7 min-w-0 flex-1')} />
          </div>
        </div>
      </Block>

      <Block title="Liens">
        <div className="space-y-1">
          {links.map((l, i) => (
            <div key={i} className="group/item flex items-center gap-2 text-[13px]">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <a href={l.url} target="_blank" rel="noreferrer" className="min-w-0 truncate text-primary hover:underline">
                {l.label}
              </a>
              <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
              <button type="button" onClick={() => save({ links: links.filter((_, j) => j !== i) })} className="ml-auto text-muted-foreground opacity-0 hover:text-destructive group-hover/item:opacity-100" aria-label="Supprimer le lien">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder="Nom (Drive, S4A…)" className={cn(field, 'h-7 w-32 min-w-0')} />
            <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addLink()} placeholder="Adresse" className={cn(field, 'h-7 min-w-0 flex-1')} />
            <button type="button" onClick={addLink} disabled={!normalizeHref(linkUrl)} className="h-7 shrink-0 rounded-md border bg-background px-2 text-[12.5px] disabled:opacity-40">
              Ajouter
            </button>
          </div>
        </div>
      </Block>

      <div className="sm:col-span-2">
        <Block title="Notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (s.notes ?? '') && save({ notes: notes.trim() || null })}
            rows={2}
            placeholder="Contexte, décisions, qui relancer…"
            className="w-full resize-y rounded-md border bg-background px-2 py-1.5 text-[13px] outline-none focus:border-primary/60"
          />
        </Block>
      </div>
    </div>
  );
}
