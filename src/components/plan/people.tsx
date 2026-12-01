'use client';

import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { usePlanWrite } from '@/hooks/use-plan';
import { PERSON_COLORS, type PlanPerson } from '@/lib/plan/model';
import { cn } from '@/lib/utils';

const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** A person's round badge, in their colour. */
export function Avatar({ p, size = 20, className }: { p: PlanPerson; size?: number; className?: string }) {
  return (
    <span
      title={p.name}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-background', className)}
      style={{ width: size, height: size, background: p.color, fontSize: Math.round(size * 0.45) }}
    >
      {initials(p.name)}
    </span>
  );
}

/** The people carrying something, overlapped. */
export function PersonDots({ ids, people, size = 20 }: { ids: string[] | undefined; people: PlanPerson[]; size?: number }) {
  const list = (ids ?? []).map((id) => people.find((p) => p.id === id)).filter((p): p is PlanPerson => !!p);
  if (!list.length) return null;
  return (
    <span className="inline-flex items-center -space-x-1.5" title={list.map((p) => p.name).join(', ')}>
      {list.map((p) => (
        <Avatar key={p.id} p={p} size={size} />
      ))}
    </span>
  );
}

/** Choose who carries it (several possible). */
export function PeoplePicker({ value, onChange, people }: { value: string[]; onChange: (ids: string[]) => void; people: PlanPerson[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {people.map((p) => {
        const on = value.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])}
            className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] transition-colors', on ? 'border-transparent text-white' : 'text-muted-foreground hover:bg-secondary hover:text-foreground')}
            style={on ? { background: p.color } : undefined}
          >
            {!on && <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />}
            {p.name}
          </button>
        );
      })}
    </div>
  );
}

/** Compact assignment menu (on a step): the avatars, or a "+" when nobody. */
export function AssignMenu({ ids, people, onChange }: { ids: string[] | undefined; people: PlanPerson[]; onChange: (ids: string[]) => void }) {
  const value = ids ?? [];
  if (!people.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex shrink-0 items-center rounded-full p-0.5 hover:bg-secondary" aria-label="Attribuer">
          {value.length ? (
            <PersonDots ids={value} people={people} size={18} />
          ) : (
            <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-dashed border-muted-foreground/50 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
              <Plus className="h-3 w-3" />
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {people.map((p) => {
          const on = value.includes(p.id);
          return (
            <DropdownMenuItem
              key={p.id}
              onSelect={(e) => {
                e.preventDefault();
                onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id]);
              }}
              className="gap-2"
            >
              <Avatar p={p} size={18} />
              <span className="flex-1">{p.name}</span>
              {on && <Check className="h-3.5 w-3.5 text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Tout le monde · Théo · Thomas…": shows what each person carries. */
export function PeopleFilter({ people, value, onChange, counts }: { people: PlanPerson[]; value: string | null; onChange: (id: string | null) => void; counts: Map<string, number> }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(null)}
        className={cn('rounded-full border px-3 py-1 text-[13px] transition-colors', !value ? 'border-transparent bg-foreground text-background' : 'text-muted-foreground hover:bg-secondary')}
      >
        Tout le monde
      </button>
      {people.map((p) => {
        const on = value === p.id;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(on ? null : p.id)}
            className={cn('inline-flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-[13px] transition-colors', on ? 'border-transparent text-white' : 'hover:bg-secondary')}
            style={on ? { background: p.color } : undefined}
          >
            <Avatar p={p} size={20} className={on ? 'ring-0' : undefined} />
            {p.name}
            {!!counts.get(p.id) && <span className={on ? 'text-white/80' : 'text-muted-foreground'}>{counts.get(p.id)}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Add, rename, recolour or remove people. */
export function TeamDialog({ open, onClose, people, withEmail = false }: { open: boolean; onClose: () => void; people: PlanPerson[]; withEmail?: boolean }) {
  const write = usePlanWrite();
  const [name, setName] = useState('');
  const nextColor = PERSON_COLORS.find((c) => !people.some((p) => p.color.toLowerCase() === c.toLowerCase())) ?? PERSON_COLORS[people.length % PERSON_COLORS.length];

  const add = () => {
    const n = name.trim();
    if (!n) return;
    write.mutate(
      { op: 'insert', table: 'plan_people', rows: [{ name: n, color: nextColor, sort: people.length }] },
      { onSuccess: () => (setName(''), toast.success(`${n} ajouté·e à l’équipe`)) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={withEmail ? "max-w-xl" : "max-w-md"}>
        <DialogHeader>
          <DialogTitle>L’équipe</DialogTitle>
          <DialogDescription>Chaque personne a sa couleur, reprise sur les objectifs et les étapes qu’elle porte.</DialogDescription>
        </DialogHeader>
        <div className="divide-y border-y">
          {people.map((p) => (
            <PersonRow key={p.id} p={p} withEmail={withEmail} />
          ))}
        </div>
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Ajouter une personne" />
          <Button onClick={add} disabled={!name.trim() || write.isPending} className="gap-1.5">
            <Plus className="h-4 w-4" /> Ajouter
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PersonRow({ p, withEmail }: { p: PlanPerson; withEmail: boolean }) {
  const write = usePlanWrite();
  const [name, setName] = useState(p.name);
  const [email, setEmail] = useState(p.email ?? '');
  return (
    <div className="group flex items-center gap-2.5 py-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Changer la couleur" className="rounded-full">
            <Avatar p={{ ...p, name }} size={26} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="grid w-auto grid-cols-5 gap-1.5 p-2">
          {PERSON_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => write.mutate({ op: 'update', table: 'plan_people', id: p.id, patch: { color: c } })}
              className={cn('h-6 w-6 rounded-full ring-offset-2 ring-offset-background', p.color.toLowerCase() === c.toLowerCase() && 'ring-2 ring-foreground')}
              style={{ background: c }}
              aria-label={c}
            />
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name.trim() !== p.name && write.mutate({ op: 'update', table: 'plan_people', id: p.id, patch: { name: name.trim() } })}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="min-w-0 flex-1 bg-transparent text-[14.5px] outline-none"
      />
      {withEmail && (
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => email.trim() !== (p.email ?? '') && write.mutate({ op: 'update', table: 'plan_people', id: p.id, patch: { email: email.trim() || null } })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          placeholder="email (pour le récap)"
          className="w-48 min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-[13px] text-muted-foreground outline-none hover:border-border focus:border-primary/60"
        />
      )}
      <button
        type="button"
        onClick={() => {
          if (confirm(`Retirer ${p.name} de l’équipe ? Ses objectifs et étapes restent, sans cette personne.`)) write.mutate({ op: 'delete', table: 'plan_people', id: p.id });
        }}
        className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
        aria-label={`Retirer ${p.name}`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

