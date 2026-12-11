import type { VenueType } from '@/types/database';

// Délai de programmation (combien de mois à l'avance une structure programme).
// Le barème est appliqué en base par un trigger (migration 026) ; il est
// recopié ici pour l'affichage. Garder les deux en phase.

export type BookingLeadSource = 'verified' | 'manual' | 'estimated';
export const BOOKING_LEAD_SOURCES = ['verified', 'manual', 'estimated'] as const;

export const BOOKING_LEAD_SOURCE_LABELS: Record<BookingLeadSource, string> = {
  verified: 'Vérifié',
  manual: 'Saisi à la main',
  estimated: 'Estimé (type de lieu)',
};

/** Délai estimé d'après le type de structure ; null = non concerné (média). */
export function estimateBookingLead(type: VenueType | string | null | undefined): number | null {
  switch (type) {
    case 'bar':
    case 'cafe_concert':
      return 1;
    case 'organisateur':
      return 2;
    case 'mjc':
      return 3;
    case 'salle':
      return 6;
    case 'festival':
      return 9;
    case 'media':
      return null;
    default:
      return 3;
  }
}

/** "1 mois", "6 mois", "1 an", "18 mois". */
export function formatBookingLead(months: number | null | undefined): string {
  if (months == null) return '—';
  if (months === 0) return 'moins d’un mois';
  if (months === 12) return '1 an';
  if (months === 24) return '2 ans';
  return `${months} mois`;
}
