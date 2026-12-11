export type DealStage =
  | 'a_contacter'
  | 'contacte'
  | 'relance'
  | 'repondu'
  | 'a_suivre'
  | 'confirme'
  | 'termine'
  | 'refuse';

export type DealPriority = 'low' | 'medium' | 'high';

export type VenueType = 'bar' | 'salle' | 'festival' | 'cafe_concert' | 'mjc' | 'organisateur' | 'media' | 'other';

export type ContactTone = 'tu' | 'vous';

export type ContactMethod = 'email' | 'phone' | 'instagram' | 'other';

export type RelanceMethod =
  | 'sms'
  | 'phone'
  | 'email'
  | 'website_form'
  | 'facebook'
  | 'instagram'
  | 'whatsapp'
  | 'linkedin'
  | 'in_person'
  | 'other';

export type ActivityType =
  | 'email_sent'
  | 'reply_received'
  | 'status_change'
  | 'note'
  | 'concert_played'
  | 'relance'
  | 'call'
  | 'message';

export type TemplateCategory =
  | 'first_contact'
  | 'relance_1'
  | 'relance_2'
  | 'confirmation'
  | 'post_show';

export type TourStatus = 'brouillon' | 'confirmee' | 'terminee' | 'annulee';

export type TourStopType = 'show' | 'day_off' | 'travel';

export type ExpenseCategory =
  | 'fuel'
  | 'toll'
  | 'hotel'
  | 'food'
  | 'per_diem'
  | 'transport'
  | 'misc';

export interface Venue {
  id: string;
  user_id: string;
  name: string;
  type: VenueType;
  address: string | null;
  postal_code: string | null;
  city: string;
  country: string;
  capacity: number | null;
  email: string | null;
  phone: string | null;
  instagram: string | null;
  website: string | null;
  fit_score: number;
  cover_image_url: string | null;
  notes: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Annual application window, 'MM-DD' (festivals, tremplins…). */
  application_opens?: string | null;
  application_deadline?: string | null;
  application_url?: string | null;
  style_fit?: StyleFit | null;
  similar_bands?: string | null;
  /** Programs how many months ahead. Always filled: verified online, entered by hand, or estimated from the type. */
  booking_lead_months?: number | null;
  booking_lead_source?: 'verified' | 'manual' | 'estimated' | null;
  /** Page that states the lead time (source "verified"). */
  booking_lead_url?: string | null;
  do_not_contact_until?: string | null;
  created_at: string;
  updated_at: string;
}

export type StyleFit = 'yes' | 'maybe' | 'no';
export type ExchangeStatus = 'none' | 'we_owe' | 'they_owe';
export type BandRole = 'headliner' | 'support' | 'co_bill';

export interface Band {
  id: string;
  user_id: string;
  name: string;
  city: string | null;
  genre: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  instagram: string | null;
  website: string | null;
  exchange_status: ExchangeStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface DealBand {
  id: string;
  user_id: string;
  deal_id: string;
  band_id: string;
  role: BandRole;
  created_at: string;
  band?: Band | null;
  deal?: Deal | null;
}

export interface Briefing {
  id: string;
  user_id: string;
  week_start: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: string;
  user_id: string;
  venue_id: string | null;
  name: string;
  /** Fonction (programmateur, promoteur…) — src/lib/contacts/roles.ts. Null : devinée. */
  kind?: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  pref_method: ContactMethod;
  tone: ContactTone;
  notes: string | null;
  created_at: string;
  updated_at: string;
  venue?: Venue;
}

export interface Deal {
  id: string;
  user_id: string;
  title: string | null;
  venue_id: string | null;
  contact_id: string | null;
  stage: DealStage;
  priority: DealPriority;
  first_contact_at: string | null;
  last_message_at: string | null;
  last_relance_method: RelanceMethod | null;
  next_relance_at: string | null;
  response: string | null;
  concert_date: string | null;
  fee: number | null;
  show_on_website: boolean;
  notes: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
  venue?: Venue;
  contact?: Contact;
}

export interface Activity {
  id: string;
  user_id: string;
  deal_id: string | null;
  venue_id: string | null;
  contact_id: string | null;
  type: ActivityType;
  channel?: RelanceMethod | null;
  content: string;
  created_at: string;
  venue?: Venue;
  deal?: Deal;
  contact?: Contact;
}

export interface Template {
  id: string;
  user_id: string;
  name: string;
  category: TemplateCategory;
  subject: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface TemplateSend {
  id: string;
  user_id: string;
  template_id: string;
  deal_id: string | null;
  contact_id: string | null;
  generated_body: string;
  created_at: string;
  template?: Template;
  deal?: Deal;
  contact?: Contact;
}

export interface Tour {
  id: string;
  user_id: string;
  name: string;
  status: TourStatus;
  start_date: string | null;
  end_date: string | null;
  members_count: number;
  vehicle_label: string | null;
  vehicle_daily_cost: number;
  fuel_consumption: number;
  fuel_price: number;
  per_diem: number;
  road_factor: number;
  color: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TourStop {
  id: string;
  user_id: string;
  tour_id: string;
  deal_id: string | null;
  venue_id: string | null;
  stop_date: string;
  type: TourStopType;
  order_index: number;
  fee: number | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  arrival_time: string | null;
  load_in_time: string | null;
  soundcheck_time: string | null;
  doors_time: string | null;
  set_time: string | null;
  hotel_name: string | null;
  hotel_address: string | null;
  hotel_cost: number | null;
  hotel_rooms: number | null;
  hotel_booked: boolean;
  on_site_contact: string | null;
  on_site_phone: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deal?: Deal;
  venue?: Venue;
}

export interface TourExpense {
  id: string;
  user_id: string;
  tour_id: string;
  stop_id: string | null;
  category: ExpenseCategory;
  label: string;
  amount: number;
  expense_date: string | null;
  created_at: string;
}

// Pipeline stage metadata
export const STAGES: { key: DealStage; label: string; color: string }[] = [
  { key: 'a_contacter', label: 'À contacter', color: 'stage-a-contacter' },
  { key: 'contacte', label: 'Contacté', color: 'stage-contacte' },
  { key: 'relance', label: 'Relancé', color: 'stage-relance' },
  { key: 'repondu', label: 'Répondu', color: 'stage-repondu' },
  { key: 'a_suivre', label: 'À suivre', color: 'stage-a-suivre' },
  { key: 'confirme', label: 'Confirmé', color: 'stage-confirme' },
  { key: 'termine', label: 'Terminé', color: 'stage-termine' },
  { key: 'refuse', label: 'Refusé', color: 'stage-refuse' },
];

/** Apple system colours (dark variants), for charts and maps where CSS variables do not apply. */
export const APPLE = {
  blue: '#0A84FF',
  indigo: '#5E5CE6',
  purple: '#BF5AF2',
  pink: '#FF375F',
  red: '#FF453A',
  orange: '#FF9F0A',
  yellow: '#FFD60A',
  green: '#30D158',
  mint: '#63E6E2',
  teal: '#40C8E0',
  cyan: '#64D2FF',
  gray: '#8E8E93',
} as const;

/** Stage colours as hex (same hues as the --stage-* CSS variables). */
export const STAGE_HEX: Record<DealStage, string> = {
  a_contacter: APPLE.blue,
  contacte: APPLE.indigo,
  relance: APPLE.orange,
  repondu: APPLE.yellow,
  a_suivre: APPLE.teal,
  confirme: APPLE.green,
  termine: APPLE.gray,
  refuse: APPLE.red,
};

export const VENUE_TYPES: { key: VenueType; label: string }[] = [
  { key: 'bar', label: 'Bar' },
  { key: 'salle', label: 'Salle' },
  { key: 'festival', label: 'Festival' },
  { key: 'cafe_concert', label: 'Café Concert' },
  { key: 'mjc', label: 'MJC' },
  { key: 'organisateur', label: 'Organisateur' },
  { key: 'media', label: 'Média' },
  { key: 'other', label: 'Autre' },
];

export const TEMPLATE_CATEGORIES: { key: TemplateCategory; label: string }[] = [
  { key: 'first_contact', label: 'Premier contact' },
  { key: 'relance_1', label: 'Relance 1' },
  { key: 'relance_2', label: 'Relance 2' },
  { key: 'confirmation', label: 'Confirmation' },
  { key: 'post_show', label: 'Post-concert' },
];

export const RELANCE_METHODS: { key: RelanceMethod; label: string }[] = [
  { key: 'email', label: 'Mail' },
  { key: 'phone', label: 'Téléphone' },
  { key: 'sms', label: 'SMS' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'website_form', label: 'Formulaire site' },
  { key: 'in_person', label: 'En personne' },
  { key: 'other', label: 'Autre' },
];

export const PRIORITIES: { key: DealPriority; label: string; color: string }[] = [
  { key: 'high', label: 'Haute', color: 'text-red-500' },
  { key: 'medium', label: 'Moyenne', color: 'text-orange-500' },
  { key: 'low', label: 'Basse', color: 'text-gray-500' },
];

export const TOUR_STATUSES: { key: TourStatus; label: string; color: string }[] = [
  { key: 'brouillon', label: 'Brouillon', color: 'text-gray-500' },
  { key: 'confirmee', label: 'Confirmée', color: 'text-green-500' },
  { key: 'terminee', label: 'Terminée', color: 'text-blue-500' },
  { key: 'annulee', label: 'Annulée', color: 'text-red-500' },
];

export const STOP_TYPES: { key: TourStopType; label: string; color: string }[] = [
  { key: 'show', label: 'Concert', color: '#30D158' },
  { key: 'day_off', label: 'Jour off', color: '#8E8E93' },
  { key: 'travel', label: 'Trajet', color: '#0A84FF' },
];

export const EXPENSE_CATEGORIES: { key: ExpenseCategory; label: string }[] = [
  { key: 'fuel', label: 'Carburant' },
  { key: 'toll', label: 'Péages' },
  { key: 'hotel', label: 'Hôtel' },
  { key: 'food', label: 'Repas' },
  { key: 'per_diem', label: 'Per-diem' },
  { key: 'transport', label: 'Transport' },
  { key: 'misc', label: 'Divers' },
];

export const STYLE_FITS: { key: StyleFit; label: string }[] = [
  { key: 'yes', label: 'Programme notre style' },
  { key: 'maybe', label: 'Peut-être' },
  { key: 'no', label: 'Pas notre style' },
];

export const EXCHANGE_STATUSES: { key: ExchangeStatus; label: string }[] = [
  { key: 'none', label: 'Aucun échange en cours' },
  { key: 'we_owe', label: 'On leur doit une date' },
  { key: 'they_owe', label: 'Ils nous doivent une date' },
];

export const BAND_ROLES: { key: BandRole; label: string }[] = [
  { key: 'headliner', label: 'Tête d’affiche' },
  { key: 'support', label: 'Première partie' },
  { key: 'co_bill', label: 'Co-plateau' },
];
