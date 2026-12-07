-- The storefront page's own catalogue (designs, colours, photos, collections), kept in the database so every
-- visitor sees what the admin saved, and customer-account fields the page needs (several saved addresses,
-- the signed-in bag, update opt-in and the privacy consent that was given).

CREATE TABLE storefront (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  payload     JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE storefront ENABLE ROW LEVEL SECURITY;
ALTER TABLE storefront FORCE ROW LEVEL SECURITY;
-- Anyone with a role can read the catalogue; only staff can change it.
CREATE POLICY sf_read  ON storefront FOR SELECT USING (app_has_role());
CREATE POLICY sf_write ON storefront FOR ALL    USING (app_is_staff()) WITH CHECK (app_is_staff());

ALTER TABLE users
  ADD COLUMN addresses       JSONB   NOT NULL DEFAULT '[]',
  ADD COLUMN cart            JSONB   NOT NULL DEFAULT '[]',
  ADD COLUMN updates_opt_in  BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN consent_privacy BOOLEAN NOT NULL DEFAULT false;
-- (the existing row-level-security policies on users already limit a customer to their own row)
