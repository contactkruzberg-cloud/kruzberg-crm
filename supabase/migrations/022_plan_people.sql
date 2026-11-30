-- =============================================
-- Objectifs : l'équipe (qui fait quoi)
-- =============================================
-- Des personnes, chacune avec sa couleur, à qui on attribue des objectifs
-- chiffrés et des étapes de rétroplanning. Théo, Thomas, Greg et Lou sont
-- pré-enregistrés. Idempotent : peut être relancé sans risque.

CREATE TABLE IF NOT EXISTS plan_people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#0A84FF',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE plan_people ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own rows" ON plan_people;
CREATE POLICY "own rows" ON plan_people FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Qui porte quoi (plusieurs personnes possibles).
ALTER TABLE plan_goals ADD COLUMN IF NOT EXISTS people UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE plan_steps ADD COLUMN IF NOT EXISTS people UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE plan_projects ADD COLUMN IF NOT EXISTS people UUID[] NOT NULL DEFAULT '{}';

-- L'équipe de départ, pour chaque compte qui n'a encore personne.
INSERT INTO plan_people (user_id, name, color, sort)
SELECT u.id, v.name, v.color, v.sort
FROM auth.users u
CROSS JOIN (VALUES ('Théo', '#0A84FF', 0), ('Thomas', '#FF9F0A', 1), ('Greg', '#30D158', 2), ('Lou', '#FF375F', 3)) AS v(name, color, sort)
WHERE NOT EXISTS (SELECT 1 FROM plan_people p WHERE p.user_id = u.id);
