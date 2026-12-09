'use client';

// Leaflet part of the pipeline map, loaded client-side only (see pipeline-map.tsx).
import { useEffect } from 'react';
import { CircleMarker, MapContainer, Popup, Tooltip, useMap } from 'react-leaflet';
import { latLngBounds } from 'leaflet';
import { MapTiles } from '@/components/shared/map-tiles';
import { STAGES, STAGE_HEX } from '@/types/database';
import type { DealPlace } from '@/lib/pipeline/map';

const stageLabel = (k: string) => STAGES.find((s) => s.key === k)?.label ?? k;
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });

/** Zoom to the places whenever the visible set changes (search / filters). */
function FitBounds({ places }: { places: DealPlace[] }) {
  const map = useMap();
  const sig = places.map((p) => p.key).join(',');
  useEffect(() => {
    if (!places.length) return;
    if (places.length === 1) map.setView(places[0].pos, 12);
    else map.fitBounds(latLngBounds(places.map((p) => p.pos)), { padding: [30, 30], maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, map]);
  return null;
}

export default function PipelineMapInner({ places, onDealClick }: { places: DealPlace[]; onDealClick: (id: string) => void }) {
  return (
    <MapContainer center={[46.6, 4.5]} zoom={5} className="h-full w-full" scrollWheelZoom>
      <MapTiles />
      <FitBounds places={places} />
      {places.map((p) => {
        const color = STAGE_HEX[p.stage];
        const n = p.deals.length;
        return (
          <CircleMarker
            key={p.key}
            center={p.pos}
            radius={Math.min(7 + (n - 1) * 2, 16)}
            pathOptions={{ color, fillColor: color, fillOpacity: 0.7, weight: 2 }}
            eventHandlers={n === 1 ? { click: () => onDealClick(p.deals[0].id) } : undefined}
          >
            <Tooltip>
              <span className="text-xs">
                <strong>{p.venue.name}</strong>
                {p.venue.city ? ` · ${p.venue.city}` : ''}
                <br />
                {n === 1 ? stageLabel(p.stage) : `${n} opportunités`}
              </span>
            </Tooltip>
            {n > 1 && (
              <Popup maxWidth={320}>
                <div className="space-y-1">
                  <div className="text-sm font-semibold">
                    {p.venue.name}
                    {p.venue.city ? ` · ${p.venue.city}` : ''}
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    {p.deals.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onDealClick(d.id)}
                        className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-black/10"
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STAGE_HEX[d.stage] }} />
                        <span className="min-w-0 flex-1 truncate font-medium">{d.title || d.contact?.name || p.venue.name}</span>
                        <span className="shrink-0 opacity-60">
                          {stageLabel(d.stage)}
                          {d.concert_date ? ` · ${day(d.concert_date)}` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </Popup>
            )}
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
