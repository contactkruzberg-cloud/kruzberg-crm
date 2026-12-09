import type { Deal, DealStage, Venue } from '@/types/database';

/** Which stage colours a place holding several opportunities: the most advanced live one first. */
export const STAGE_WEIGHT: Record<DealStage, number> = {
  confirme: 8,
  a_suivre: 7,
  repondu: 6,
  relance: 5,
  contacte: 4,
  a_contacter: 3,
  termine: 2,
  refuse: 1,
};

export interface DealPlace {
  key: string;
  venue: Venue;
  pos: [number, number];
  /** Most advanced first. */
  deals: Deal[];
  stage: DealStage;
}

/**
 * Opportunities on the map, one place per venue. Those with no venue, or a venue
 * without GPS coordinates, are counted apart; venues that have an address can be located.
 */
export function dealPlaces(deals: Deal[]) {
  const byVenue = new Map<string, DealPlace>();
  const noVenue: Deal[] = [];
  const noCoords: Deal[] = [];
  const toLocate = new Map<string, Venue>();
  for (const d of deals) {
    const v = d.venue;
    if (!v) {
      noVenue.push(d);
      continue;
    }
    if (v.latitude == null || v.longitude == null) {
      noCoords.push(d);
      if (v.address || v.postal_code || v.city) toLocate.set(v.id, v);
      continue;
    }
    const place = byVenue.get(v.id) ?? { key: v.id, venue: v, pos: [v.latitude, v.longitude] as [number, number], deals: [], stage: d.stage };
    place.deals.push(d);
    byVenue.set(v.id, place);
  }
  const places = [...byVenue.values()].map((p) => {
    const sorted = [...p.deals].sort((a, b) => STAGE_WEIGHT[b.stage] - STAGE_WEIGHT[a.stage]);
    return { ...p, deals: sorted, stage: sorted[0].stage };
  });
  return { places, noVenue, noCoords, toLocate: [...toLocate.values()] };
}
