// Objectifs d'un projet émergent en musiques actuelles : des objectifs
// chiffrés (avec le rythme à tenir) et des projets en rétroplanning (étapes
// placées à J-x d'une date cible). Pur : pas de React, pas de Supabase.

export interface PlanPerson {
  id: string;
  name: string;
  color: string;
  sort: number;
  /** For the weekly recap (migration 025). */
  email?: string | null;
}

/** Colours offered for a new person (Apple system palette). */
export const PERSON_COLORS = ['#0A84FF', '#FF9F0A', '#30D158', '#FF375F', '#BF5AF2', '#64D2FF', '#FFD60A', '#AC8E68', '#5E5CE6', '#FF453A'];

/** Who carries a goal or a step (ids of plan_people). */
export const peopleOf = (x: { people?: string[] | null }) => x.people ?? [];

export interface PlanGoal {
  id: string;
  people?: string[];
  axis: string;
  title: string;
  metric: string;
  unit: string | null;
  baseline: number;
  target: number;
  start_date: string | null;
  deadline: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
}
export interface PlanReading {
  id: string;
  goal_id: string;
  value: number;
  measured_at: string;
}
export interface PlanProject {
  id: string;
  people?: string[];
  title: string;
  template: string | null;
  target_date: string;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  // Migration 025.
  /** Goals this project moves forward. */
  goal_ids?: string[];
  /** 'claude': drafted by Claude, not kept yet. */
  proposed_by?: string | null;
}
export interface PlanAsk {
  id: string;
  prompt: string;
  session_url: string | null;
  answer: string | null;
  error: string | null;
  project_id: string | null;
  created_at: string;
  done_at: string | null;
}
export interface PlanStep {
  id: string;
  people?: string[];
  project_id: string;
  title: string;
  phase: string | null;
  offset_days: number;
  done_at: string | null;
  notes: string | null;
  // Migration 023 (absent before it runs).
  status?: StepStatus | null;
  blocked_reason?: string | null;
  /** The step runs from offset_days to offset_days + duration_days. */
  duration_days?: number;
  /** Steps to finish before this one starts. */
  depends_on?: string[];
  checklist?: CheckItem[];
  links?: StepLink[];
  deal_id?: string | null;
  contact_id?: string | null;
  venue_id?: string | null;
  task_id?: string | null;
}
export type StepStatus = 'doing' | 'blocked';
export interface CheckItem {
  text: string;
  done: boolean;
}
export interface StepLink {
  label: string;
  url: string;
}

// ---------- Dates (ISO yyyy-mm-dd, local) ----------

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (iso: string, n: number) => {
  const d = parse(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
};
export const daysBetween = (from: string, to: string) => Math.round((parse(to).getTime() - parse(from).getTime()) / 864e5);
export const stepDate = (p: Pick<PlanProject, 'target_date'>, s: Pick<PlanStep, 'offset_days'>) => addDays(p.target_date, s.offset_days);
/** Last day of a step (its date when it lasts a single day). */
export const stepEnd = (p: Pick<PlanProject, 'target_date'>, s: Pick<PlanStep, 'offset_days' | 'duration_days'>) => addDays(p.target_date, s.offset_days + (s.duration_days ?? 0));
export const jLabel = (offset: number) => (offset === 0 ? 'Jour J' : offset < 0 ? `J-${-offset}` : `J+${offset}`);

// ---------- Axes ----------

export const AXES: { key: string; label: string; color: string }[] = [
  { key: 'live', label: 'Scène', color: 'hsl(211 100% 50%)' },
  { key: 'public', label: 'Public & streaming', color: 'hsl(340 80% 55%)' },
  { key: 'pro', label: 'Réseau pro', color: 'hsl(250 70% 60%)' },
  { key: 'eco', label: 'Économie', color: 'hsl(140 55% 40%)' },
  { key: 'creation', label: 'Création', color: 'hsl(28 100% 50%)' },
];
export const axisInfo = (k: string) => AXES.find((a) => a.key === k) ?? AXES[0];

// ---------- Indicateurs calculés par le CRM ----------

export interface CrmData {
  deals: { stage: string; concert_date: string | null; fee: number | null; first_contact_at: string | null; created_at: string; venue?: { city?: string | null; type?: string | null } | null }[];
  contacts: { created_at: string }[];
}

const PLAYED = ['confirme', 'termine'];
const ANSWERED = ['repondu', 'a_suivre', 'confirme', 'termine', 'refuse'];
const LYON = /^(lyon|villeurbanne|caluire|vaulx|v[ée]nissieux|oullins|bron)/i;

export const AUTO_METRICS: { key: string; label: string; unit: string; axis: string; hint: string }[] = [
  { key: 'auto:dates_jouees', label: 'Dates jouées', unit: 'dates', axis: 'live', hint: 'Concerts passés (confirmés ou terminés) sur la période' },
  { key: 'auto:dates_confirmees', label: 'Dates confirmées', unit: 'dates', axis: 'live', hint: 'Concerts confirmés ou joués, passés et à venir' },
  { key: 'auto:hors_lyon', label: 'Dates hors métropole lyonnaise', unit: 'dates', axis: 'live', hint: 'Concerts confirmés ailleurs qu’à Lyon et autour' },
  { key: 'auto:villes', label: 'Villes jouées', unit: 'villes', axis: 'live', hint: 'Villes différentes avec un concert confirmé' },
  { key: 'auto:festivals', label: 'Festivals', unit: 'festivals', axis: 'live', hint: 'Concerts confirmés dans des festivals' },
  { key: 'auto:cachets', label: 'Cachets encaissés', unit: '€', axis: 'eco', hint: 'Somme des cachets des concerts confirmés' },
  { key: 'auto:cachet_moyen', label: 'Cachet moyen', unit: '€', axis: 'eco', hint: 'Moyenne des cachets renseignés' },
  { key: 'auto:demarches', label: 'Lieux démarchés', unit: 'lieux', axis: 'pro', hint: 'Opportunités contactées sur la période' },
  { key: 'auto:taux_reponse', label: 'Taux de réponse', unit: '%', axis: 'pro', hint: 'Part des lieux démarchés qui ont répondu' },
  { key: 'auto:contacts', label: 'Nouveaux contacts pro', unit: 'contacts', axis: 'pro', hint: 'Contacts ajoutés au CRM sur la période' },
];
export const autoMetric = (k: string) => AUTO_METRICS.find((m) => m.key === k);

/** Period of a goal: its start (or creation) → its deadline (or end of year). */
export function goalPeriod(g: Pick<PlanGoal, 'start_date' | 'deadline' | 'created_at'>) {
  const start = g.start_date ?? `${g.created_at.slice(0, 4)}-01-01`;
  const end = g.deadline ?? `${start.slice(0, 4)}-12-31`;
  return { start, end };
}

export function computeAuto(metric: string, data: CrmData, start: string, end: string, today: string): number {
  const inPeriod = (d: string | null | undefined) => !!d && d.slice(0, 10) >= start && d.slice(0, 10) <= end;
  const confirmed = data.deals.filter((d) => PLAYED.includes(d.stage) && inPeriod(d.concert_date));
  switch (metric) {
    case 'auto:dates_jouees':
      return confirmed.filter((d) => d.concert_date!.slice(0, 10) <= today).length;
    case 'auto:dates_confirmees':
      return confirmed.length;
    case 'auto:hors_lyon':
      return confirmed.filter((d) => d.venue?.city && !LYON.test(d.venue.city.trim())).length;
    case 'auto:villes':
      return new Set(confirmed.map((d) => d.venue?.city?.trim().toLowerCase()).filter(Boolean)).size;
    case 'auto:festivals':
      return confirmed.filter((d) => d.venue?.type === 'festival').length;
    case 'auto:cachets':
      return confirmed.reduce((n, d) => n + (d.fee ?? 0), 0);
    case 'auto:cachet_moyen': {
      const fees = confirmed.map((d) => d.fee).filter((f): f is number => !!f && f > 0);
      return fees.length ? Math.round(fees.reduce((a, b) => a + b, 0) / fees.length) : 0;
    }
    case 'auto:demarches':
      return data.deals.filter((d) => d.stage !== 'a_contacter' && inPeriod(d.first_contact_at ?? d.created_at)).length;
    case 'auto:taux_reponse': {
      const sent = data.deals.filter((d) => d.stage !== 'a_contacter' && inPeriod(d.first_contact_at ?? d.created_at));
      return sent.length ? Math.round((100 * sent.filter((d) => ANSWERED.includes(d.stage)).length) / sent.length) : 0;
    }
    case 'auto:contacts':
      return data.contacts.filter((c) => inPeriod(c.created_at)).length;
    default:
      return 0;
  }
}

/** Current value: computed by the CRM, else the latest reading, else the baseline. */
export function currentValue(g: PlanGoal, readings: PlanReading[], data: CrmData, today: string): number {
  if (g.metric.startsWith('auto:')) {
    const { start, end } = goalPeriod(g);
    return computeAuto(g.metric, data, start, end, today);
  }
  const mine = readings.filter((r) => r.goal_id === g.id).sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  return mine.length ? Number(mine[mine.length - 1].value) : Number(g.baseline);
}

export type PaceState = 'done' | 'ahead' | 'on_track' | 'behind' | 'missed' | 'not_started';

/**
 * Where the goal stands against a straight line from baseline to target.
 * Rates (%, cachet moyen) are not cumulative: compared with the target only.
 */
export function pace(g: PlanGoal, value: number, today: string) {
  const baseline = Number(g.baseline);
  const target = Number(g.target);
  const span = target - baseline;
  const progress = span === 0 ? (value >= target ? 1 : 0) : Math.max(0, Math.min(1, (value - baseline) / span));
  const { start, end } = goalPeriod(g);
  const total = Math.max(1, daysBetween(start, end));
  const elapsed = Math.max(0, Math.min(1, daysBetween(start, today) / total));
  const rate = g.unit === '%' || g.metric === 'auto:cachet_moyen';
  const expected = rate ? target : baseline + span * elapsed;
  const daysLeft = daysBetween(today, end);
  let state: PaceState;
  if (value >= target) state = 'done';
  else if (today > end) state = 'missed';
  else if (today < start) state = 'not_started';
  else if (rate) state = value >= target * 0.9 ? 'on_track' : 'behind';
  else if (value >= expected + Math.max(1, span * 0.1)) state = 'ahead';
  else if (value >= expected - Math.max(0.5, span * 0.1)) state = 'on_track';
  else state = 'behind';
  return { progress, elapsed: rate ? null : elapsed, expected, remaining: Math.max(0, target - value), daysLeft, state };
}

export const PACE_LABEL: Record<PaceState, string> = {
  done: 'Atteint',
  ahead: 'En avance',
  on_track: 'Dans le rythme',
  behind: 'En retard',
  missed: 'Non atteint',
  not_started: 'Pas commencé',
};

export function formatValue(v: number, unit: string | null) {
  const n = Math.round(v * 10) / 10;
  const s = n.toLocaleString('fr-FR');
  if (!unit) return s;
  if (unit === '€' || unit === '%') return `${s} ${unit}`;
  return `${s} ${unit}`;
}

// ---------- Objectifs suggérés ----------

export interface GoalPreset {
  title: string;
  axis: string;
  metric: string;
  unit: string;
  target: number;
}
export const GOAL_PRESETS: GoalPreset[] = [
  { title: 'Dates jouées dans l’année', axis: 'live', metric: 'auto:dates_jouees', unit: 'dates', target: 20 },
  { title: 'Dates hors de Lyon', axis: 'live', metric: 'auto:hors_lyon', unit: 'dates', target: 8 },
  { title: 'Festivals', axis: 'live', metric: 'auto:festivals', unit: 'festivals', target: 3 },
  { title: 'Taux de réponse aux démarches', axis: 'pro', metric: 'auto:taux_reponse', unit: '%', target: 30 },
  { title: 'Lieux démarchés', axis: 'pro', metric: 'auto:demarches', unit: 'lieux', target: 150 },
  { title: 'Cachet moyen', axis: 'eco', metric: 'auto:cachet_moyen', unit: '€', target: 400 },
  { title: 'Auditeurs mensuels Spotify', axis: 'public', metric: 'manual', unit: 'auditeurs', target: 2000 },
  { title: 'Abonnés Instagram', axis: 'public', metric: 'manual', unit: 'abonnés', target: 3000 },
  { title: 'Inscrits à la newsletter', axis: 'public', metric: 'manual', unit: 'inscrits', target: 500 },
  { title: 'Retombées presse / radio', axis: 'public', metric: 'manual', unit: 'articles', target: 10 },
  { title: 'Aides et subventions obtenues', axis: 'eco', metric: 'manual', unit: '€', target: 5000 },
  { title: 'Titres enregistrés', axis: 'creation', metric: 'manual', unit: 'titres', target: 6 },
];

// ---------- Modèles de rétroplanning ----------

export interface TemplateStep {
  offset: number;
  title: string;
  phase: string;
  /** Steps of the template (by index) to finish first. */
  after?: number[];
}
export interface ProjectTemplate {
  key: string;
  label: string;
  target: string; // what the target date is
  hint: string;
  steps: TemplateStep[];
}

export const TEMPLATES: ProjectTemplate[] = [
  {
    key: 'sortie',
    label: 'Sortie d’EP / album',
    target: 'Date de sortie',
    hint: 'Deux singles avant la sortie, presse et playlists',
    steps: [
      { offset: -120, phase: 'Production', title: 'Masters et artwork finalisés' },
      { offset: -110, phase: 'Admin', title: 'Dépôt SACEM des œuvres, codes ISRC, crédits', after: [0] },
      { offset: -100, phase: 'Stratégie', title: 'Plan de sortie : singles, budget, cibles presse et radio' },
      { offset: -90, phase: 'Distribution', title: 'Livrer le projet au distributeur', after: [0, 1] },
      { offset: -75, phase: 'Promo', title: 'Pitch Spotify for Artists du premier single', after: [3] },
      { offset: -70, phase: 'Promo', title: 'EPK à jour : bio, photos, liens, revue de presse' },
      { offset: -60, phase: 'Presse', title: 'Contacter attaché·e de presse, radios associatives (Ferarock…)', after: [2, 5] },
      { offset: -56, phase: 'Sortie', title: 'Premier single + clip ou visualizer', after: [4] },
      { offset: -45, phase: 'Presse', title: 'Envoi aux webzines et à la presse spécialisée', after: [5, 6] },
      { offset: -35, phase: 'Promo', title: 'Pitch éditorial du second single', after: [7] },
      { offset: -28, phase: 'Sortie', title: 'Second single', after: [9] },
      { offset: -21, phase: 'Live', title: 'Annoncer la release party', after: [2] },
      { offset: -14, phase: 'Promo', title: 'Pré-save, teasers et calendrier de publications', after: [3] },
      { offset: -7, phase: 'Public', title: 'Newsletter et rappel à la communauté', after: [12] },
      { offset: 0, phase: 'Sortie', title: 'Sortie', after: [3, 10, 12] },
      { offset: 7, phase: 'Presse', title: 'Relances presse et radios', after: [14] },
      { offset: 30, phase: 'Bilan', title: 'Bilan : écoutes, playlists, retombées presse', after: [14] },
    ],
  },
  {
    key: 'single',
    label: 'Sortie d’un single',
    target: 'Date de sortie',
    hint: 'Six semaines de préparation',
    steps: [
      { offset: -42, phase: 'Distribution', title: 'Livrer le titre au distributeur' },
      { offset: -35, phase: 'Admin', title: 'Dépôt SACEM, ISRC, crédits' },
      { offset: -28, phase: 'Promo', title: 'Pitch Spotify for Artists', after: [0] },
      { offset: -21, phase: 'Presse', title: 'Envoi presse et radios', after: [0] },
      { offset: -10, phase: 'Promo', title: 'Teasers et pré-save', after: [0] },
      { offset: 0, phase: 'Sortie', title: 'Sortie', after: [0, 1, 2, 4] },
      { offset: 14, phase: 'Bilan', title: 'Bilan et relances', after: [5] },
    ],
  },
  {
    key: 'tournee',
    label: 'Tournée / série de dates',
    target: 'Première date',
    hint: 'Six mois de booking avant la première date',
    steps: [
      { offset: -180, phase: 'Stratégie', title: 'Période, zone, cachet plancher, fiche technique' },
      { offset: -165, phase: 'Booking', title: 'Liste de lieux (Radar) et premiers envois', after: [0] },
      { offset: -130, phase: 'Booking', title: 'Relances et options posées', after: [1] },
      { offset: -100, phase: 'Booking', title: 'Compléter les trous du parcours', after: [2] },
      { offset: -90, phase: 'Admin', title: 'Confirmations et contrats (cession, GUSO)', after: [2] },
      { offset: -60, phase: 'Logistique', title: 'Véhicule, hébergements, feuille de route', after: [4] },
      { offset: -45, phase: 'Com', title: 'Affiche, annonce des dates, billetterie', after: [4] },
      { offset: -30, phase: 'Presse', title: 'Presse locale de chaque ville', after: [6] },
      { offset: -14, phase: 'Logistique', title: 'Merch commandé, feuille de route au groupe', after: [5] },
      { offset: -7, phase: 'Com', title: 'Rappels au public', after: [6] },
      { offset: 0, phase: 'Live', title: 'Première date', after: [4, 5, 8] },
      { offset: 10, phase: 'Bilan', title: 'Bilan financier, remerciements aux lieux', after: [10] },
    ],
  },
  {
    key: 'candidature',
    label: 'Candidature festival / tremplin',
    target: 'Date limite',
    hint: 'Dossier complet et à l’heure',
    steps: [
      { offset: -45, phase: 'Repérage', title: 'Lire l’appel et les critères' },
      { offset: -30, phase: 'Dossier', title: 'Réunir EPK, vidéo live, fiche technique, revue de presse', after: [0] },
      { offset: -14, phase: 'Dossier', title: 'Rédiger le dossier', after: [1] },
      { offset: -3, phase: 'Dossier', title: 'Relire et envoyer', after: [2] },
      { offset: 0, phase: 'Échéance', title: 'Date limite', after: [3] },
      { offset: 45, phase: 'Suivi', title: 'Relancer si pas de nouvelles', after: [4] },
    ],
  },
  {
    key: 'aide',
    label: 'Demande d’aide / subvention',
    target: 'Date de dépôt',
    hint: 'CNM, SACEM, Adami, Spedidam, Région…',
    steps: [
      { offset: -60, phase: 'Éligibilité', title: 'Vérifier les critères (statut, SIRET, dates)' },
      { offset: -45, phase: 'Budget', title: 'Budget prévisionnel et devis', after: [0] },
      { offset: -30, phase: 'Dossier', title: 'Note d’intention, calendrier, partenaires', after: [0] },
      { offset: -14, phase: 'Dossier', title: 'Lettres de soutien (lieux, label, SMAC)', after: [2] },
      { offset: -3, phase: 'Dossier', title: 'Dépôt du dossier', after: [1, 2, 3] },
      { offset: 0, phase: 'Échéance', title: 'Date limite', after: [4] },
      { offset: 90, phase: 'Suivi', title: 'Suivi de la réponse, bilan si obtenue', after: [5] },
    ],
  },
  {
    key: 'clip',
    label: 'Clip / vidéo live',
    target: 'Mise en ligne',
    hint: 'De l’idée à la diffusion',
    steps: [
      { offset: -75, phase: 'Préprod', title: 'Concept, réalisateur·rice, budget' },
      { offset: -60, phase: 'Préprod', title: 'Repérages et autorisations', after: [0] },
      { offset: -45, phase: 'Tournage', title: 'Tournage', after: [1] },
      { offset: -30, phase: 'Postprod', title: 'Montage et étalonnage', after: [2] },
      { offset: -14, phase: 'Promo', title: 'Teasers et miniature', after: [3] },
      { offset: -7, phase: 'Presse', title: 'Avant-première proposée à un média', after: [3] },
      { offset: 0, phase: 'Sortie', title: 'Mise en ligne', after: [3, 4] },
    ],
  },
  {
    key: 'residence',
    label: 'Résidence de création',
    target: 'Début de résidence',
    hint: 'Préparer le set et la scène',
    steps: [
      { offset: -120, phase: 'Recherche', title: 'Candidater auprès des lieux (SMAC, scènes)' },
      { offset: -60, phase: 'Préparation', title: 'Objectifs : set, son, lumière, scénographie', after: [0] },
      { offset: -30, phase: 'Équipe', title: 'Technicien·nes son et lumière, plan de scène', after: [1] },
      { offset: -7, phase: 'Logistique', title: 'Transport, hébergement, matériel', after: [0] },
      { offset: 0, phase: 'Résidence', title: 'Début de résidence', after: [2, 3] },
      { offset: 14, phase: 'Bilan', title: 'Captation et bilan', after: [4] },
    ],
  },
];
export const templateInfo = (k: string | null) => TEMPLATES.find((t) => t.key === k) ?? null;

/** The next things to do across projects: late first, then the coming days. */
export function upcomingSteps(projects: PlanProject[], steps: PlanStep[], today: string, horizonDays = 14) {
  const byId = new Map(projects.filter((p) => !p.archived_at && !p.proposed_by).map((p) => [p.id, p]));
  const limit = addDays(today, horizonDays);
  return steps
    .filter((s) => !s.done_at && byId.has(s.project_id))
    .map((s) => ({ step: s, project: byId.get(s.project_id)!, date: stepDate(byId.get(s.project_id)!, s) }))
    .filter((x) => x.date <= limit)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Étapes : dépendances, glissements, cases cochées par le CRM ----------

export interface Slip {
  /** Days the step is pushed back by what it waits for. */
  days: number;
  /** The late step at the origin of the push. */
  cause: string;
}

/**
 * What lateness does downstream: a step can't start before the steps it
 * depends on are done. An open step already past its end is expected to end
 * today at best. Returns the push for each step that moves, and for each
 * project how far its J day (the steps at J) risks sliding.
 */
export function slips(projects: PlanProject[], steps: PlanStep[], today: string) {
  const proj = new Map(projects.map((p) => [p.id, p]));
  const byId = new Map(steps.filter((s) => proj.has(s.project_id)).map((s) => [s.id, s]));
  const memo = new Map<string, { end: string; push: number; cause: string | null }>();
  const visiting = new Set<string>();

  const walk = (s: PlanStep): { end: string; push: number; cause: string | null } => {
    const hit = memo.get(s.id);
    if (hit) return hit;
    const p = proj.get(s.project_id)!;
    const start = stepDate(p, s);
    const end = stepEnd(p, s);
    if (s.done_at || visiting.has(s.id)) return { end, push: 0, cause: null }; // done, or a loop
    visiting.add(s.id);
    let push = 0;
    let cause: string | null = null;
    for (const id of s.depends_on ?? []) {
      const pred = byId.get(id);
      if (!pred || pred.done_at) continue;
      const r = walk(pred);
      const need = daysBetween(start, r.end);
      if (need > push) {
        push = need;
        cause = r.cause ?? pred.id;
      }
    }
    visiting.delete(s.id);
    let projected = addDays(end, push);
    if (projected < today) projected = today;
    // A late step is its own cause for what follows.
    const out = { end: projected, push, cause: cause ?? (end < today ? s.id : null) };
    memo.set(s.id, out);
    return out;
  };

  const steps_ = new Map<string, Slip>();
  const project = new Map<string, Slip>();
  for (const s of byId.values()) {
    const r = walk(s);
    if (r.push <= 0 || !r.cause) continue;
    steps_.set(s.id, { days: r.push, cause: r.cause });
    if (s.offset_days === 0 && r.push > (project.get(s.project_id)?.days ?? 0)) project.set(s.project_id, { days: r.push, cause: r.cause });
  }
  return { steps: steps_, projects: project };
}

const CONFIRMED_STAGES = ['confirme', 'termine'];

/** Steps the CRM can tick: their date is confirmed in the pipeline, or their task is done. */
export function autoDone(steps: PlanStep[], deals: { id: string; stage: string }[], tasks: { id: string; completed_at: string | null }[]) {
  const confirmed = new Set(deals.filter((d) => CONFIRMED_STAGES.includes(d.stage)).map((d) => d.id));
  const finished = new Set(tasks.filter((t) => t.completed_at).map((t) => t.id));
  return steps.filter((s) => !s.done_at && ((s.deal_id && confirmed.has(s.deal_id)) || (s.task_id && finished.has(s.task_id))));
}

/** "2/5" of a checklist, or null when it has none. */
export const checkProgress = (s: Pick<PlanStep, 'checklist'>) => (s.checklist?.length ? { done: s.checklist.filter((c) => c.done).length, total: s.checklist.length } : null);

/**
 * A template's steps as rows ready to insert, ids drawn here so the
 * dependencies (depends_on) can point at their siblings.
 */
export function templateRows(t: ProjectTemplate, projectId: string, withDeps: boolean, newId: () => string = () => crypto.randomUUID()) {
  const ids = t.steps.map(() => newId());
  return t.steps.map((s, i) => ({
    id: ids[i],
    project_id: projectId,
    title: s.title,
    phase: s.phase,
    offset_days: s.offset,
    ...(withDeps ? { depends_on: (s.after ?? []).map((j) => ids[j]) } : {}),
  }));
}
