-- =============================================
-- Délai de programmation : toujours renseigné, vérifié ou estimé
-- =============================================
-- Chaque structure dit combien de mois à l'avance elle programme
-- (booking_lead_months, colonne de la migration 015), et d'où vient le chiffre :
--   - verified  : trouvé en ligne (booking_lead_url = la page qui le dit) ;
--   - manual    : saisi à la main dans le CRM ;
--   - estimated : estimé d'après le type de structure, faute de mieux.
-- Un trigger remplit l'estimation dès qu'une structure n'a pas de délai,
-- quel que soit le chemin (app, connecteur Claude, Booking Radar), et la
-- recalcule si le type change tant que ce n'est qu'une estimation.
-- Barème : bar / café-concert 1 mois, organisateur 2, MJC 3, salle 6,
-- festival 9, autre 3, média non concerné (vide).
-- Ajoute des colonnes et une fonction : rien n'est supprimé.
-- Idempotent : peut être relancée sans risque.

ALTER TABLE venues
  ADD COLUMN IF NOT EXISTS booking_lead_source TEXT,
  ADD COLUMN IF NOT EXISTS booking_lead_url TEXT;

ALTER TABLE venues DROP CONSTRAINT IF EXISTS venues_booking_lead_source_check;
ALTER TABLE venues ADD CONSTRAINT venues_booking_lead_source_check
  CHECK (booking_lead_source IS NULL OR booking_lead_source IN ('verified', 'manual', 'estimated'));

-- Délai estimé (mois) pour un type de structure ; NULL = non concerné.
CREATE OR REPLACE FUNCTION venue_lead_estimate(t TEXT)
RETURNS INTEGER AS $$
  SELECT CASE t
    WHEN 'bar' THEN 1
    WHEN 'cafe_concert' THEN 1
    WHEN 'organisateur' THEN 2
    WHEN 'mjc' THEN 3
    WHEN 'salle' THEN 6
    WHEN 'festival' THEN 9
    WHEN 'media' THEN NULL
    ELSE 3
  END;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION venues_booking_lead()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- Délai changé sans dire d'où il vient : saisi à la main.
    IF NEW.booking_lead_months IS DISTINCT FROM OLD.booking_lead_months
       AND NEW.booking_lead_source IS NOT DISTINCT FROM OLD.booking_lead_source THEN
      NEW.booking_lead_source := 'manual';
      NEW.booking_lead_url := NULL;
    END IF;
    -- Type changé alors que le délai n'était qu'une estimation : on ré-estime.
    IF NEW.type IS DISTINCT FROM OLD.type AND NEW.booking_lead_source = 'estimated' THEN
      NEW.booking_lead_months := NULL;
    END IF;
  ELSIF NEW.booking_lead_months IS NOT NULL AND NEW.booking_lead_source IS NULL THEN
    NEW.booking_lead_source := 'manual';
  END IF;

  -- Pas de délai : estimation d'après le type.
  IF NEW.booking_lead_months IS NULL THEN
    NEW.booking_lead_months := venue_lead_estimate(NEW.type);
    NEW.booking_lead_source := CASE WHEN NEW.booking_lead_months IS NULL THEN NULL ELSE 'estimated' END;
    NEW.booking_lead_url := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS venues_booking_lead ON venues;
CREATE TRIGGER venues_booking_lead
  BEFORE INSERT OR UPDATE ON venues
  FOR EACH ROW EXECUTE FUNCTION venues_booking_lead();

-- Structures existantes sans délai : estimation d'après le type.
UPDATE venues
SET booking_lead_months = venue_lead_estimate(type), booking_lead_source = 'estimated', booking_lead_url = NULL
WHERE booking_lead_months IS NULL AND venue_lead_estimate(type) IS NOT NULL;
