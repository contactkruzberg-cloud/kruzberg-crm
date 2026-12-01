-- =============================================
-- Objectifs : chaîner les étapes des projets déjà créés
-- =============================================
-- Pose les dépendances (« attend que ce soit fini ») des modèles sur les
-- projets créés avant elles : une étape en retard repousse alors ce qui
-- l'attend, jusqu'au jour J. Seulement sur les projets dont aucune étape n'a
-- encore de dépendance, et seulement pour les étapes qui ont gardé le titre
-- du modèle. Généré depuis TEMPLATES (src/lib/plan/model.ts).
-- Nécessite la migration 023. Peut être relancé sans risque.

WITH rules(template, title, after_title) AS (
  VALUES
    ('sortie', 'Dépôt SACEM des œuvres, codes ISRC, crédits', 'Masters et artwork finalisés'),
    ('sortie', 'Livrer le projet au distributeur', 'Masters et artwork finalisés'),
    ('sortie', 'Livrer le projet au distributeur', 'Dépôt SACEM des œuvres, codes ISRC, crédits'),
    ('sortie', 'Pitch Spotify for Artists du premier single', 'Livrer le projet au distributeur'),
    ('sortie', 'Contacter attaché·e de presse, radios associatives (Ferarock…)', 'Plan de sortie : singles, budget, cibles presse et radio'),
    ('sortie', 'Contacter attaché·e de presse, radios associatives (Ferarock…)', 'EPK à jour : bio, photos, liens, revue de presse'),
    ('sortie', 'Premier single + clip ou visualizer', 'Pitch Spotify for Artists du premier single'),
    ('sortie', 'Envoi aux webzines et à la presse spécialisée', 'EPK à jour : bio, photos, liens, revue de presse'),
    ('sortie', 'Envoi aux webzines et à la presse spécialisée', 'Contacter attaché·e de presse, radios associatives (Ferarock…)'),
    ('sortie', 'Pitch éditorial du second single', 'Premier single + clip ou visualizer'),
    ('sortie', 'Second single', 'Pitch éditorial du second single'),
    ('sortie', 'Annoncer la release party', 'Plan de sortie : singles, budget, cibles presse et radio'),
    ('sortie', 'Pré-save, teasers et calendrier de publications', 'Livrer le projet au distributeur'),
    ('sortie', 'Newsletter et rappel à la communauté', 'Pré-save, teasers et calendrier de publications'),
    ('sortie', 'Sortie', 'Livrer le projet au distributeur'),
    ('sortie', 'Sortie', 'Second single'),
    ('sortie', 'Sortie', 'Pré-save, teasers et calendrier de publications'),
    ('sortie', 'Relances presse et radios', 'Sortie'),
    ('sortie', 'Bilan : écoutes, playlists, retombées presse', 'Sortie'),
    ('single', 'Pitch Spotify for Artists', 'Livrer le titre au distributeur'),
    ('single', 'Envoi presse et radios', 'Livrer le titre au distributeur'),
    ('single', 'Teasers et pré-save', 'Livrer le titre au distributeur'),
    ('single', 'Sortie', 'Livrer le titre au distributeur'),
    ('single', 'Sortie', 'Dépôt SACEM, ISRC, crédits'),
    ('single', 'Sortie', 'Pitch Spotify for Artists'),
    ('single', 'Sortie', 'Teasers et pré-save'),
    ('single', 'Bilan et relances', 'Sortie'),
    ('tournee', 'Liste de lieux (Radar) et premiers envois', 'Période, zone, cachet plancher, fiche technique'),
    ('tournee', 'Relances et options posées', 'Liste de lieux (Radar) et premiers envois'),
    ('tournee', 'Compléter les trous du parcours', 'Relances et options posées'),
    ('tournee', 'Confirmations et contrats (cession, GUSO)', 'Relances et options posées'),
    ('tournee', 'Véhicule, hébergements, feuille de route', 'Confirmations et contrats (cession, GUSO)'),
    ('tournee', 'Affiche, annonce des dates, billetterie', 'Confirmations et contrats (cession, GUSO)'),
    ('tournee', 'Presse locale de chaque ville', 'Affiche, annonce des dates, billetterie'),
    ('tournee', 'Merch commandé, feuille de route au groupe', 'Véhicule, hébergements, feuille de route'),
    ('tournee', 'Rappels au public', 'Affiche, annonce des dates, billetterie'),
    ('tournee', 'Première date', 'Confirmations et contrats (cession, GUSO)'),
    ('tournee', 'Première date', 'Véhicule, hébergements, feuille de route'),
    ('tournee', 'Première date', 'Merch commandé, feuille de route au groupe'),
    ('tournee', 'Bilan financier, remerciements aux lieux', 'Première date'),
    ('candidature', 'Réunir EPK, vidéo live, fiche technique, revue de presse', 'Lire l’appel et les critères'),
    ('candidature', 'Rédiger le dossier', 'Réunir EPK, vidéo live, fiche technique, revue de presse'),
    ('candidature', 'Relire et envoyer', 'Rédiger le dossier'),
    ('candidature', 'Date limite', 'Relire et envoyer'),
    ('candidature', 'Relancer si pas de nouvelles', 'Date limite'),
    ('aide', 'Budget prévisionnel et devis', 'Vérifier les critères (statut, SIRET, dates)'),
    ('aide', 'Note d’intention, calendrier, partenaires', 'Vérifier les critères (statut, SIRET, dates)'),
    ('aide', 'Lettres de soutien (lieux, label, SMAC)', 'Note d’intention, calendrier, partenaires'),
    ('aide', 'Dépôt du dossier', 'Budget prévisionnel et devis'),
    ('aide', 'Dépôt du dossier', 'Note d’intention, calendrier, partenaires'),
    ('aide', 'Dépôt du dossier', 'Lettres de soutien (lieux, label, SMAC)'),
    ('aide', 'Date limite', 'Dépôt du dossier'),
    ('aide', 'Suivi de la réponse, bilan si obtenue', 'Date limite'),
    ('clip', 'Repérages et autorisations', 'Concept, réalisateur·rice, budget'),
    ('clip', 'Tournage', 'Repérages et autorisations'),
    ('clip', 'Montage et étalonnage', 'Tournage'),
    ('clip', 'Teasers et miniature', 'Montage et étalonnage'),
    ('clip', 'Avant-première proposée à un média', 'Montage et étalonnage'),
    ('clip', 'Mise en ligne', 'Montage et étalonnage'),
    ('clip', 'Mise en ligne', 'Teasers et miniature'),
    ('residence', 'Objectifs : set, son, lumière, scénographie', 'Candidater auprès des lieux (SMAC, scènes)'),
    ('residence', 'Technicien·nes son et lumière, plan de scène', 'Objectifs : set, son, lumière, scénographie'),
    ('residence', 'Transport, hébergement, matériel', 'Candidater auprès des lieux (SMAC, scènes)'),
    ('residence', 'Début de résidence', 'Technicien·nes son et lumière, plan de scène'),
    ('residence', 'Début de résidence', 'Transport, hébergement, matériel'),
    ('residence', 'Captation et bilan', 'Début de résidence')
),
untouched AS (
  SELECT p.id, p.template
  FROM plan_projects p
  WHERE p.template IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM plan_steps s WHERE s.project_id = p.id AND s.depends_on <> '{}')
),
deps AS (
  SELECT s.id, array_agg(DISTINCT pre.id) AS ids
  FROM plan_steps s
  JOIN untouched u ON u.id = s.project_id
  JOIN rules r ON r.template = u.template AND r.title = s.title
  JOIN plan_steps pre ON pre.project_id = s.project_id AND pre.title = r.after_title AND pre.id <> s.id
  GROUP BY s.id
)
UPDATE plan_steps st
SET depends_on = deps.ids
FROM deps
WHERE st.id = deps.id;
