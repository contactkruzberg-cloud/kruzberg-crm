// Booking Radar documents (same shape as the claude.ai artifact database).
import type { KnownHit } from './known';

export type RadarCat = 'festivals' | 'tremplins' | 'booking_fr' | 'booking_eu' | 'support' | 'pros' | 'presse';

export interface Lead {
  id: string;
  /** Id of the "Demander à Claude" request that found it (config/ask-…). */
  ask?: string;
  cat: RadarCat;
  name: string;
  org?: string;
  type?: string;
  city?: string;
  country?: string;
  region?: string;
  capacity?: string | number;
  venue?: string;
  support?: string;
  decider?: string;
  deciderWho?: string;
  deciderWhy?: string;
  deadline?: string;
  eventDate?: string;
  /** Programs how many months ahead (0–24). Always filled by the search: found online or estimated. */
  leadMonths?: number;
  /** verified = stated on a page (leadUrl); estimated = deduced from the kind of place. */
  leadSource?: 'verified' | 'estimated';
  leadUrl?: string;
  contact?: string;
  email?: string;
  emailSource?: string;
  emailGeneric?: string;
  contactForm?: { url: string; label?: string };
  instagram?: string;
  contactRoute?: string;
  links?: { label?: string; url: string }[];
  why?: string;
  action?: string;
  fit?: number;
  verified?: string;
  status?: string;
  statusAt?: string;
  notes?: string;
  dismissed?: boolean;
  dismissReason?: string;
  dismissedAt?: string;
  addedAt?: string;
  source?: string;
  level?: number;
  style?: number;
  levelWhy?: string;
  chanceAdj?: number;
  draftAt?: string;
  draftTo?: string;
  draftState?: 'pending' | 'created' | 'error';
  draftVia?: string;
  contactChannel?: string;
  contactedAt?: string;
  crmId?: string;
  crmUrl?: string;
  crmStage?: string;
  crmAt?: string;
  /** Date / opportunity closed (support slot given, line-up full, date cancelled): set by the search, sends the lead to Archives. */
  closed?: boolean;
  closedReason?: string;
  closedAt?: string;
  /** Greg said "not a duplicate": the anti-duplicate check skips this lead. */
  knownIgnore?: boolean;
  /** Computed in the browser (never stored): already in the CRM or already written to. */
  _known?: KnownHit;
  [key: string]: unknown;
}

export interface RadarMeta {
  date?: string;
  added?: number;
  summary?: string;
}

export interface RadarScope {
  focus?: string;
  exclude?: string;
  next?: string;
  cats?: Partial<Record<RadarCat, { on?: boolean; max?: number }>>;
  /** Search zone: only places within radiusKm of this town. Empty = all of Europe. */
  zone?: { label: string; lat: number; lng: number; radiusKm: number } | null;
  updatedAt?: string;
}

/** Last search launched from the CRM (config/launch); doneAt is written by the search when it ends. */
export interface RadarLaunch {
  requestedAt?: string;
  /** "all" = every active rubric; otherwise the one rubric searched (the radar menu Greg was in). */
  scope?: 'all' | RadarCat;
  sessionUrl?: string;
  doneAt?: string;
}

export interface RadarRun {
  date: string;
  /** Search slot of the day: matin / midi / soir. */
  slot?: string;
  added?: number;
  summary?: string;
}

export interface OutboxItem {
  id: string;
  leadId: string;
  leadName?: string;
  to: string[];
  subject: string;
  body: string;
  state: string;
  createdAt?: string;
}

/** config/learned: what the daily search has learned from Greg's feedback (written by the search). */
export interface RadarLearned {
  updatedAt?: string;
  summary?: string;
  works?: string[];
  avoid?: string[];
  angles?: string[];
}

/** "Demander à Claude" on the radar: one config document per request (id "ask-…"). */
export interface RadarAsk {
  brief: string;
  requestedAt: string;
  sessionUrl?: string;
  /** Written by the routine when it is done. */
  doneAt?: string;
  answer?: string;
  added?: number;
  sources?: { title: string; url: string }[];
  error?: string;
}
