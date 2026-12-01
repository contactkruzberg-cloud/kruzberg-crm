-- =============================================
-- Objectifs : budget, point d'équipe, demandes à Claude
-- =============================================
-- - Un projet dit quels objectifs chiffrés il fait avancer.
-- - Budget par projet : dépenses, recettes, aides (CNM, SACEM, Adami…).
-- - Email de chaque personne, pour le récap du point d'équipe.
-- - Demandes à Claude : « prépare le rétroplanning de … ». Claude crée un
--   projet proposé, à garder ou à supprimer.
-- Ajoute des colonnes et des tables : rien n'est supprimé.
-- Idempotent : peut être relancé sans risque.

ALTER TABLE plan_projects ADD COLUMN IF NOT EXISTS goal_ids UUID[] NOT NULL DEFAULT '{}';
-- 'claude' : proposé par Claude, pas encore gardé.
ALTER TABLE plan_projects ADD COLUMN IF NOT EXISTS proposed_by TEXT;
ALTER TABLE plan_projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE plan_people ADD COLUMN IF NOT EXISTS email TEXT;

CREATE TABLE IF NOT EXISTS plan_budget (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES plan_projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'grant')),
  label TEXT NOT NULL,
  -- Aides : l'organisme (CNM, SACEM…) et où en est la demande.
  funder TEXT,
  status TEXT CHECK (status IN ('a_demander', 'demandee', 'obtenue', 'refusee')),
  planned NUMERIC(10, 2) NOT NULL DEFAULT 0,
  actual NUMERIC(10, 2),
  -- Date limite de dépôt (aide) ou d'échéance.
  due_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_plan_budget_project ON plan_budget(project_id);

CREATE TABLE IF NOT EXISTS plan_asks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  session_url TEXT,
  answer TEXT,
  error TEXT,
  project_id UUID REFERENCES plan_projects(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  done_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_plan_asks_user ON plan_asks(user_id, created_at DESC);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['plan_budget','plan_asks'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "own rows" ON %I', t);
    EXECUTE format('CREATE POLICY "own rows" ON %I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)', t);
  END LOOP;
END $$;
