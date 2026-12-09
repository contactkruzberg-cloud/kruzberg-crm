'use client';

import dynamic from 'next/dynamic';
import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Locate, MapPin, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useUpdateVenue } from '@/hooks/use-venues';
import { geocodeAddress } from '@/lib/geocode';
import { dealPlaces } from '@/lib/pipeline/map';
import { STAGES, STAGE_HEX, type Deal } from '@/types/database';

const PipelineMapInner = dynamic(() => import('./pipeline-map-inner'), { ssr: false });

// Nominatim usage policy: 1 request per second.
const GEOCODE_DELAY_MS = 1100;

/** The opportunities of the current search / filters, one point per venue, coloured by stage. */
export function PipelineMap({ deals, onDealClick }: { deals: Deal[]; onDealClick: (id: string) => void }) {
  const { places, noVenue, noCoords, toLocate } = useMemo(() => dealPlaces(deals), [deals]);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of places) for (const d of p.deals) c.set(d.stage, (c.get(d.stage) ?? 0) + 1);
    return c;
  }, [places]);
  const onMap = places.reduce((s, p) => s + p.deals.length, 0);

  const qc = useQueryClient();
  const updateVenue = useUpdateVenue();
  const [run, setRun] = useState<{ done: number; total: number; found: number } | null>(null);
  const cancel = useRef(false);

  const locate = async () => {
    cancel.current = false;
    let found = 0;
    setRun({ done: 0, total: toLocate.length, found });
    for (let i = 0; i < toLocate.length && !cancel.current; i++) {
      const v = toLocate[i];
      try {
        const r = await geocodeAddress({ address: v.address, postal_code: v.postal_code, city: v.city, country: v.country });
        if (r) {
          await updateVenue.mutateAsync({ id: v.id, latitude: r.lat, longitude: r.lng });
          found++;
        }
      } catch {
        /* counted as not found */
      }
      setRun({ done: i + 1, total: toLocate.length, found });
      if (i < toLocate.length - 1 && !cancel.current) await new Promise((r) => setTimeout(r, GEOCODE_DELAY_MS));
    }
    setRun(null);
    qc.invalidateQueries({ queryKey: ['deals'] });
    toast.success(`${found} lieu${found > 1 ? 'x' : ''} localisé${found > 1 ? 's' : ''}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span>
          <span className="font-medium text-foreground">{onMap}</span> opportunité{onMap > 1 ? 's' : ''} sur la carte
        </span>
        {STAGES.filter((s) => counts.get(s.key)).map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: STAGE_HEX[s.key] }} />
            {s.label} · {counts.get(s.key)}
          </span>
        ))}
      </div>

      {(noVenue.length > 0 || noCoords.length > 0) && !run && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-orange-500/30 bg-orange-500/5 px-3 py-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 text-orange-500" />
            <span>
              Pas sur la carte :{' '}
              {[
                noCoords.length && `${noCoords.length} dont le lieu n’a pas de coordonnées GPS`,
                noVenue.length && `${noVenue.length} sans lieu`,
              ]
                .filter(Boolean)
                .join(', ')}
              .
            </span>
          </div>
          {toLocate.length > 0 && (
            <Button size="sm" className="h-8 gap-2" onClick={locate} title={`Via OpenStreetMap, ~${Math.ceil((toLocate.length * GEOCODE_DELAY_MS) / 1000)} s`}>
              <Locate className="h-3.5 w-3.5" />
              Localiser {toLocate.length} lieu{toLocate.length > 1 ? 'x' : ''}
            </Button>
          )}
        </div>
      )}

      {run && (
        <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 font-medium">
              <Locate className="h-3.5 w-3.5 animate-pulse text-primary" />
              Localisation… {run.done} / {run.total}
              <span className="font-normal text-muted-foreground">({run.found} trouvé{run.found > 1 ? 's' : ''})</span>
            </span>
            <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs" onClick={() => (cancel.current = true)}>
              <X className="h-3 w-3" /> Arrêter
            </Button>
          </div>
          <Progress value={(run.done / run.total) * 100} />
        </div>
      )}

      <div className="h-[calc(100dvh-20rem)] min-h-[420px] overflow-hidden rounded-xl border">
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <PipelineMapInner places={places} onDealClick={onDealClick} />
      </div>
    </div>
  );
}
