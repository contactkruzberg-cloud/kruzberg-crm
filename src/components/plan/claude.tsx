'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Loader2, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { usePlanWrite } from '@/hooks/use-plan';
import type { PlanAsk } from '@/lib/plan/model';
import { cn } from '@/lib/utils';

const EXAMPLES = [
  'Sortie d’un single fin mai, avec un clip, et la release party à Lyon',
  'Candidature aux iNOUïS du Printemps de Bourges',
  'Tournée de 8 dates en Auvergne-Rhône-Alpes en octobre',
  'Demande d’aide à la Région pour l’enregistrement de l’EP',
];

export function AskClaudeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (prompt.trim().length < 5 || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/plan/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error || 'Échec');
      toast.success('Claude prépare le projet : il apparaîtra dans le rétroplanning, à garder ou à écarter.');
      setPrompt('');
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ['plan'] });
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Demander à Claude
          </DialogTitle>
          <DialogDescription>Décris le projet en une phrase : Claude regarde la saison (dates confirmées, autres projets, équipe) et propose un rétroplanning daté, que tu gardes ou écartes.</DialogDescription>
        </DialogHeader>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && send()}
          rows={3}
          autoFocus
          placeholder="Ex. : sortie d’un EP en mai, deux singles avant, release party à Lyon"
          className="w-full resize-y rounded-lg border bg-background px-3 py-2 text-[14px] outline-none focus:border-primary/60"
        />
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => setPrompt(x)} className="rounded-full border px-2.5 py-1 text-[12px] text-muted-foreground hover:border-foreground/40 hover:text-foreground">
              {x}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto text-[12px] text-muted-foreground">Compte quelques minutes.</span>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={send} disabled={busy || prompt.trim().length < 5} className="gap-1.5">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Préparer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Requests under way, failed, or answered without a project. */
export function AskList({ asks }: { asks: PlanAsk[] }) {
  const write = usePlanWrite();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const shown = asks.filter((a) => !a.project_id && now - new Date(a.created_at).getTime() < 14 * 864e5);
  if (!shown.length) return null;
  return (
    <div className="mb-3 space-y-2">
      {shown.map((a) => {
        const min = Math.max(0, Math.round((now - new Date(a.created_at).getTime()) / 60e3));
        const stale = !a.done_at && min > 45;
        const pending = !a.done_at && !stale;
        return (
          <div key={a.id} className={cn('rounded-xl border px-3 py-2.5 text-[13px]', a.error || stale ? 'border-[hsl(var(--status-urgent))]/40' : 'border-primary/30 bg-primary/[0.04]')}>
            <div className="flex items-start gap-2">
              {pending ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" /> : <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
              <div className="min-w-0 flex-1">
                <p className="font-medium">« {a.prompt} »</p>
                <p className="text-[12px] text-muted-foreground">
                  {pending ? `Claude prépare le projet · lancé il y a ${min} min` : stale ? 'Pas de réponse depuis plus de 45 min : la session semble bloquée.' : a.error ? `Échec : ${a.error}` : 'Réponse de Claude, sans projet :'}
                  {a.session_url && (
                    <>
                      {' · '}
                      <a href={a.session_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">
                        voir la session <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  )}
                </p>
                {a.answer && <p className="mt-1.5 whitespace-pre-line leading-relaxed">{a.answer}</p>}
              </div>
              {!pending && (
                <button type="button" onClick={() => write.mutate({ op: 'delete', table: 'plan_asks', id: a.id })} className="shrink-0 text-muted-foreground hover:text-foreground" aria-label="Retirer">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
