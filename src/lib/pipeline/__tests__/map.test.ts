import { describe, expect, it } from 'vitest';
import type { Deal, Venue } from '@/types/database';
import { dealPlaces } from '../map';

const venue = (id: string, p: Partial<Venue> = {}) => ({ id, name: id, latitude: 45.7, longitude: 4.8, ...p }) as Venue;
const deal = (id: string, stage: Deal['stage'], v?: Venue) => ({ id, stage, venue: v, venue_id: v?.id ?? null }) as Deal;

describe('dealPlaces', () => {
  it('groups opportunities by venue, coloured by the most advanced', () => {
    const v = venue('sonic');
    const { places } = dealPlaces([deal('a', 'refuse', v), deal('b', 'relance', v), deal('c', 'contacte', v)]);
    expect(places).toHaveLength(1);
    expect(places[0].stage).toBe('relance');
    expect(places[0].deals.map((d) => d.id)).toEqual(['b', 'c', 'a']);
    expect(places[0].pos).toEqual([45.7, 4.8]);
  });
  it('sets apart deals without a venue or without coordinates', () => {
    const r = dealPlaces([
      deal('a', 'contacte'),
      deal('b', 'contacte', venue('x', { latitude: null, longitude: null, city: 'Lyon' })),
      deal('c', 'contacte', venue('x', { latitude: null, longitude: null, city: 'Lyon' })),
      deal('d', 'contacte', venue('y', { latitude: null, longitude: null })),
    ]);
    expect(r.places).toHaveLength(0);
    expect(r.noVenue.map((d) => d.id)).toEqual(['a']);
    expect(r.noCoords).toHaveLength(3);
    expect(r.toLocate.map((v) => v.id)).toEqual(['x']);
  });
});
