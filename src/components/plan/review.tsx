'use client';

import { useMemo, useState } from 'react';
import { Copy, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { PlanData } from '@/hooks/use-plan';
import { recapText, weeklyReview, type ReviewItem } from '@/lib/plan/review';
import { Avatar } from './people';
import { cn } from '@/lib/utils';

const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

const GROUPS = [
  { key: 'done', label: 'Fait', tone: 'text-[hsl(var(--stage-confirme))]' },
  { key: 'late', label: 'En retard', tone: 'text-[hsl(var(--status-urgent))]' },
  { key: 'blocked', label: 'Bloqué', tone: 'text-[hsl(var(--status-urgent))]' },
  { key: 'week', label: 'Cette semaine', tone: 'text-foreground' },
] as const;

function Items({ items, kind }: { items: ReviewItem[]; kind: (typeof GROUPS)[number]['key'] }) {
  return (
    <ul className="space-y-0.5">
      {items.map((i) => (
        <li key={i.step.id} className={cn('text-[13px] leading-snug', kind === 'done' && 'text-muted-foreground')}>
          {i.step.title}
          <span className="text-muted-foreground">
            {' '}
            · {i.project.title}
            {kind === 'blocked' && i.step.blocked_reason ? ` · ${i.step.blocked_reason}` : kind !== 'done' ? ` · ${short(i.date)}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Who did what this week, and the recap Greg sends himself. */
export function WeeklyReview({ open, onClose, data, today, onTeam }: { open: boolean; onClose: () => void; data: PlanData; today: string; onTeam: () => void }) {
  const review = useMemo(() => weeklyReview(data.projects, data.steps, data.people, today), [data, today]);
  const recap = useMemo(() => recapText(review), [review]);
  const [body, setBody] = useState<string | null>(null);
  const text = body ?? recap.body;
  const emails = data.people.map((p) => p.email?.trim()).filter((e): e is string => !!e);
  const mailto = `mailto:${emails.map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(recap.subject)}&body=${encodeURIComponent(text)}`;

  return (
    <Dialog open={open} onOpenChange={(o) => (!o && onClose(), setBody(null))}>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Point de la semaine</DialogTitle>
          <DialogDescription>
            Du {short(review.from)} au {short(review.to)} : ce que chacun a fini ces 7 derniers jours, ce qui coince et ce qui arrive.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {review.rows.map((r) => {
            const empty = GROUPS.every((g) => !r[g.key].length);
            return (
              <div key={r.person?.id ?? 'none'} className="rounded-xl border p-3">
                <p className="mb-2 flex items-center gap-2 text-[14px] font-semibold">
                  {r.person ? <Avatar p={r.person} size={22} /> : <span className="h-[22px] w-[22px] rounded-full border-2 border-dashed border-muted-foreground/50" />}
                  {r.person?.name ?? 'Sans responsable'}
                </p>
                {empty ? (
                  <p className="text-[13px] text-muted-foreground">Rien cette semaine.</p>
                ) : (
                  <div className="space-y-2">
                    {GROUPS.map((g) =>
                      r[g.key].length ? (
                        <div key={g.key}>
                          <p className={cn('text-[11.5px] font-semibold uppercase tracking-wide', g.tone)}>
                            {g.label} · {r[g.key].length}
                          </p>
                          <Items items={r[g.key]} kind={g.key} />
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="space-y-2 border-t pt-3">
          <p className="text-[13px] font-semibold">Le récap à envoyer</p>
          <textarea value={text} onChange={(e) => setBody(e.target.value)} rows={10} className="w-full resize-y rounded-lg border bg-background px-3 py-2 font-mono text-[12.5px] leading-relaxed outline-none focus:border-primary/60" />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => navigator.clipboard.writeText(`${recap.subject}\n\n${text}`).then(() => toast.success('Récap copié'))}>
              <Copy className="h-4 w-4" /> Copier
            </Button>
            <Button size="sm" className="gap-1.5" asChild>
              <a href={mailto}>
                <Mail className="h-4 w-4" /> Ouvrir dans Mail
              </a>
            </Button>
            <span className="text-[12px] text-muted-foreground">
              {emails.length ? `Le brouillon s’ouvre adressé à ${emails.length} personne${emails.length > 1 ? 's' : ''} : tu relis et tu envoies.` : (
                <>
                  Aucun email dans l’équipe :{' '}
                  <button type="button" onClick={onTeam} className="text-primary hover:underline">
                    ajoute-les
                  </button>{' '}
                  pour que le brouillon soit déjà adressé.
                </>
              )}
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
