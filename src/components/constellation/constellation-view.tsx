'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link2, ListOrdered, Loader2, MessageCircle, Orbit, Sparkles, Trophy, Users } from 'lucide-react';
import { toast } from 'sonner';
import { AskClaude } from '@/components/shared/ask-claude';
import { bandLinks, entityLinks, entityPairs } from '@/lib/constellation/links';
import { BandsTab } from './bands-tab';
import { EntityPanel } from './entity-panel';
import { BandPanel } from './band-panel';
import { Graph } from './graph';
import { ImportButton } from './import-button';
import { JobsMenu } from './jobs-menu';
import { LinksTab } from './links-tab';
import { Patterns } from './patterns';
import { Ranking } from './ranking';
import { cn } from './ui';
import { useConstellation, type Routine } from './use-constellation';
import { PageHeader } from '@/components/layout/page-header';

type Tab = 'ask' | 'ranking' | 'links' | 'graph' | 'patterns' | 'bands';

export function ConstellationView() {
  const { data, error, act, reload } = useConstellation();
  const [tab, setTab] = useState<Tab>('ranking');
  const [entityKey, setEntityKey] = useState<string | null>(null);
  const [bandId, setBandId] = useState<string | null>(null);

  const stats = useMemo(() => {
    if (!data) return null;
    const active = data.bands.filter((b) => !['suggested', 'rejected'].includes(b.status));
    const explored = active.filter((b) => b.status === 'done').length;
    const signals = data.entities.filter((e) => e.bandIds.length >= 2).length;
    const suggested = data.bands.filter((b) => b.status === 'suggested').length;
    return { active: active.length, explored, signals, actors: data.entities.filter((e) => e.bandIds.length).length, suggested };
  }, [data]);

  const links = useMemo(() => {
    if (!data) return null;
    const pairs = entityPairs(data.entities);
    return { pairs, byEntity: entityLinks(pairs), byBand: bandLinks(data.entities, data.bands) };
  }, [data]);

  const entity = data?.entities.find((e) => e.key === entityKey) ?? null;
  const band = data?.bands.find((b) => b.id === bandId) ?? null;
  const running = data?.jobs.filter((j) => j.status === 'running') ?? [];
  const queued = data?.jobs.filter((j) => j.status === 'queued') ?? [];

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      setEntityKey(null);
      setBandId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openEntity = (k: string) => {
    setBandId(null);
    setEntityKey(k);
  };
  const openBand = (id: string) => {
    setEntityKey(null);
    setBandId(id);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={Orbit}
        title="Constellation"
        actions={
          <>
          {running.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <Loader2 className="size-3.5 animate-spin" /> {running.length} recherche{running.length > 1 ? 's' : ''} en cours
              {queued.length > 0 && <span className="text-primary/70">· {queued.length} en attente</span>}
            </span>
          )}
          <ImportButton onDone={() => void reload()} />
          {data && <JobsMenu jobs={data.jobs} onCancel={(id) => act({ type: 'cancelJob', id })} />}
          </>
        }
      />

      {stats && (
        <div className="grid grid-cols-2 gap-x-8 gap-y-4 border-y py-4 md:grid-cols-4">
          <Stat label="Groupes explorés" value={`${stats.explored} / ${stats.active}`} />
          <Stat label="Acteurs relevés" value={stats.actors} />
          <Stat label="Signaux (≥ 2 groupes)" value={stats.signals} accent />
          <Stat label="Groupes suggérés à trier" value={stats.suggested} />
        </div>
      )}

      <nav className="flex gap-1 overflow-x-auto border-b border-border">
        <TabBtn on={tab === 'ranking'} onClick={() => setTab('ranking')} icon={<ListOrdered className="size-4" />}>
          Classement
        </TabBtn>
        <TabBtn on={tab === 'links'} onClick={() => setTab('links')} icon={<Link2 className="size-4" />}>
          Liens
        </TabBtn>
        <TabBtn on={tab === 'graph'} onClick={() => setTab('graph')} icon={<Sparkles className="size-4" />}>
          Carte
        </TabBtn>
        <TabBtn on={tab === 'patterns'} onClick={() => setTab('patterns')} icon={<Trophy className="size-4" />}>
          Parcours de réussite
        </TabBtn>
        <TabBtn on={tab === 'bands'} onClick={() => setTab('bands')} icon={<Users className="size-4" />}>
          Groupes {stats?.suggested ? <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{stats.suggested}</span> : null}
        </TabBtn>
        <TabBtn on={tab === 'ask'} onClick={() => setTab('ask')} icon={<MessageCircle className="size-4" />}>
          Demander à Claude
        </TabBtn>
      </nav>

      {data && <RoutineNotice routine={data.routine} pending={queued.length + running.length} />}

      {error && <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">Serveur injoignable : {error}</p>}
      {!data || !links ? (
        <div className="flex flex-1 items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : (
        <main className="flex-1">
          {tab === 'ranking' && <Ranking data={data} act={act} onOpen={openEntity} onBand={openBand} selected={entityKey} goBands={() => setTab('bands')} />}
          {tab === 'links' && <LinksTab data={data} pairs={links.pairs} onEntity={openEntity} onBand={openBand} />}
          {tab === 'graph' && <Graph data={data} pairs={links.pairs} onEntity={openEntity} onBand={openBand} selected={entityKey ?? bandId} />}
          {tab === 'patterns' && <Patterns data={data} act={act} onBand={openBand} />}
          {tab === 'bands' && <BandsTab data={data} act={act} onOpen={openBand} />}
          {tab === 'ask' && <AskTab data={data} act={act} onBand={openBand} />}
        </main>
      )}

      {entity && data && links && (
        <EntityPanel entity={entity} data={data} act={act} links={links.byEntity} onClose={() => setEntityKey(null)} onBand={openBand} onEntity={openEntity} />
      )}
      {band && data && links && (
        <BandPanel band={band} data={data} act={act} near={links.byBand.get(band.id) ?? []} onClose={() => setBandId(null)} onEntity={openEntity} onBand={openBand} />
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <div className="py-1">
      <div className={cn('font-display nums text-[26px] font-semibold leading-none', accent && 'text-primary')}>{value}</div>
      <div className="mt-1.5 text-[13px] text-muted-foreground">{label}</div>
    </div>
  );
}

function TabBtn({ on, children, icon, onClick }: { on: boolean; children: React.ReactNode; icon: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        '-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
        on ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Les recherches tournent dans une routine Claude réveillée par le CRM : on dit quand elle ne peut pas tourner. */
function RoutineNotice({ routine, pending }: { routine: Routine; pending: number }) {
  if (!pending && !routine.error) return null;
  if (!routine.configured)
    return (
      <p className="rounded-md border border-[hsl(var(--status-warning))]/40 bg-[hsl(var(--status-warning))]/10 px-3 py-2 text-sm">
        {pending} recherche{pending > 1 ? 's' : ''} en attente : la routine Constellation n’est pas encore configurée (CONSTELLATION_ROUTINE_ID / CONSTELLATION_ROUTINE_TOKEN).
      </p>
    );
  if (routine.error)
    return <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">{routine.error}</p>;
  return routine.sessionUrl ? (
    <p className="text-xs text-muted-foreground">
      Les recherches tournent dans la routine Constellation (2 à 6 min par groupe).{' '}
      <a href={routine.sessionUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
        Suivre la dernière session
      </a>
    </p>
  ) : null;
}

function AskTab({ data, act, onBand }: { data: NonNullable<ReturnType<typeof useConstellation>['data']>; act: (b: Record<string, unknown>) => Promise<unknown>; onBand: (id: string) => void }) {
  const [sending, setSending] = useState(false);
  const names = new Map(data.bands.map((b) => [b.id, b.name]));
  const items = data.jobs
    .filter((j) => j.kind === 'ask')
    .map((j) => ({
      id: j.id,
      question: j.question ?? j.label,
      status: j.status,
      requestedAt: j.requestedAt,
      answer: j.answer,
      error: j.error,
      sources: j.sources,
      sessionUrl: data.routine.sessionUrl,
      extra:
        j.bandIds?.length || j.added ? (
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
            {!!j.added && <span className="text-muted-foreground">{j.added} ajout{j.added > 1 ? 's' : ''} à la constellation ·</span>}
            {(j.bandIds ?? []).filter((id) => names.has(id)).map((id) => (
              <button key={id} type="button" onClick={() => onBand(id)} className="rounded-full border bg-card px-2 py-0.5 hover:border-primary hover:text-primary">
                {names.get(id)}
              </button>
            ))}
          </div>
        ) : undefined,
    }));
  return (
    <AskClaude
      className="h-[calc(100dvh-24rem)] min-h-[420px]"
      items={items}
      sending={sending}
      onAsk={async (question) => {
        setSending(true);
        try {
          await act({ type: 'ask', question });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : 'Impossible d’envoyer la question');
          throw e;
        } finally {
          setSending(false);
        }
      }}
      placeholder="Ex. Quels tourneurs travaillent avec les groupes de Howlin’ Banana ?"
      busyNote="Réponse dans 3 à 10 minutes, tu peux quitter la page."
      intro={
        <>
          Pose une question sur un groupe, un label, un tourneur, un festival ou une scène. Claude cherche sur le web, te répond ici, et ajoute à la carte
          les groupes et les liens qu’il a vérifiés.
        </>
      }
      suggestions={[
        'Quel est le parcours de Lambrini Girls jusqu’à leur premier album ?',
        'Quels groupes post-punk a signés Howlin’ Banana Records depuis 2022 ?',
        'Quels tourneurs français travaillent avec des groupes de notre niche ?',
        'Quels festivals belges programment des groupes post-punk émergents ?',
      ]}
    />
  );
}
