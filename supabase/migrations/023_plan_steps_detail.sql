-- =============================================
-- Objectifs : des étapes qui servent à travailler
-- =============================================
-- Statut (en cours, bloqué et pourquoi), durée, dépendances entre étapes,
-- check-list, liens utiles et rattachement au CRM (opportunité, contact,
-- lieu, tâche). Ajoute seulement des colonnes : rien n'est supprimé.
-- Idempotent : peut être relancé sans risque.

ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS status TEXT CHECK (status IN ('doing', 'blocked'));
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS blocked_reason TEXT;
-- L'étape court de offset_days à offset_days + duration_days (0 = un seul jour).
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS duration_days INTEGER NOT NULL DEFAULT 0 CHECK (duration_days >= 0);
-- Étapes qui doivent être finies avant de commencer celle-ci.
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS depends_on UUID[] NOT NULL DEFAULT '{}';
-- [{ "text": "…", "done": false }]
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS checklist JSONB NOT NULL DEFAULT '[]';
-- [{ "label": "…", "url": "https://…" }]
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS links JSONB NOT NULL DEFAULT '[]';
-- Rattachement au CRM : une date confirmée ou une tâche terminée coche l'étape.
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS deal_id UUID REFERENCES deals(id) ON DELETE SET NULL;
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL;
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS venue_id UUID REFERENCES venues(id) ON DELETE SET NULL;
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS task_id UUID REFERENCES tasks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_plan_steps_deal ON plan_steps(deal_id) WHERE deal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_plan_steps_task ON plan_steps(task_id) WHERE task_id IS NOT NULL;
