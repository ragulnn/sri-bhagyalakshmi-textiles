-- Row-Level Security driven by a per-transaction context that the application sets:
--     app.role     = 'system' | 'admin' | 'customer' | 'guest'
--     app.user_id  = the signed-in customer's id (empty for everyone else)
-- A connection that has not set a role sees NOTHING (deny by default), so a query that forgets its
-- WHERE clause, or a route that forgets to identify the caller, returns no rows instead of everyone's.
-- Policies apply to every role including the table owner (FORCE), except true superusers/BYPASSRLS roles.

CREATE FUNCTION app_role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('app.role', true), '') $$;
CREATE FUNCTION app_uid()  RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('app.user_id', true), '') $$;
CREATE FUNCTION app_is_staff() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT app_role() IN ('system','admin') $$;
CREATE FUNCTION app_has_role() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT app_role() IN ('system','admin','customer','guest') $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_state','saree_inventory','saree_categories','users','customer_sessions','orders','enquiries',
                           'site_settings','admin_config','admin_sessions','admin_challenges','audit_log','rate_hits','webhook_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS app_access ON %I', t);   -- replaces the role-based policy from hardening.sql v1
  END LOOP;
END $$;

-- Catalogue and settings: anyone with a role can read; only staff can change.
CREATE POLICY cat_read  ON store_state      FOR SELECT USING (app_has_role());
CREATE POLICY cat_write ON store_state      FOR ALL    USING (app_is_staff()) WITH CHECK (app_is_staff());
CREATE POLICY cat_read  ON saree_inventory  FOR SELECT USING (app_has_role());
CREATE POLICY cat_write ON saree_inventory  FOR ALL    USING (app_is_staff()) WITH CHECK (app_is_staff());
CREATE POLICY cat_read  ON saree_categories FOR SELECT USING (app_has_role());
CREATE POLICY cat_write ON saree_categories FOR ALL    USING (app_is_staff()) WITH CHECK (app_is_staff());
CREATE POLICY set_read  ON site_settings    FOR SELECT USING (app_has_role());
CREATE POLICY set_write ON site_settings    FOR ALL    USING (app_is_staff()) WITH CHECK (app_is_staff());

-- Customers: staff see everyone; a signed-in customer sees and edits only their own row.
CREATE POLICY users_staff ON users FOR ALL USING (app_is_staff()) WITH CHECK (app_is_staff());
CREATE POLICY users_self_read   ON users FOR SELECT USING (app_role() = 'customer' AND id = app_uid());
CREATE POLICY users_self_update ON users FOR UPDATE USING (app_role() = 'customer' AND id = app_uid())
                                                    WITH CHECK (app_role() = 'customer' AND id = app_uid());

-- Orders: a customer can read only their own; anyone can place one, but only as themselves.
CREATE POLICY orders_staff       ON orders FOR ALL    USING (app_is_staff()) WITH CHECK (app_is_staff());
CREATE POLICY orders_own_read    ON orders FOR SELECT USING (app_role() = 'customer' AND user_id = app_uid());
CREATE POLICY orders_place_guest ON orders FOR INSERT WITH CHECK (app_role() = 'guest'    AND user_id IS NULL);
CREATE POLICY orders_place_cust  ON orders FOR INSERT WITH CHECK (app_role() = 'customer' AND user_id = app_uid());

-- Enquiries: anyone can submit; only staff can read or change them.
CREATE POLICY enq_staff  ON enquiries FOR ALL    USING (app_is_staff()) WITH CHECK (app_is_staff());
CREATE POLICY enq_submit ON enquiries FOR INSERT WITH CHECK (app_has_role());

-- Authentication plumbing is only ever touched by the server itself.
CREATE POLICY sys_only ON customer_sessions FOR ALL USING (app_role() = 'system') WITH CHECK (app_role() = 'system');
CREATE POLICY sys_only ON admin_config      FOR ALL USING (app_role() = 'system') WITH CHECK (app_role() = 'system');
CREATE POLICY sys_only ON admin_sessions    FOR ALL USING (app_role() = 'system') WITH CHECK (app_role() = 'system');
CREATE POLICY sys_only ON admin_challenges  FOR ALL USING (app_role() = 'system') WITH CHECK (app_role() = 'system');
CREATE POLICY sys_only ON rate_hits         FOR ALL USING (app_role() = 'system') WITH CHECK (app_role() = 'system');
CREATE POLICY sys_only ON webhook_events    FOR ALL USING (app_role() = 'system') WITH CHECK (app_role() = 'system');

-- Audit log: anyone can add an entry, only staff can read it, and nobody can change or remove one
-- (no UPDATE/DELETE policy exists, and a trigger blocks them even for the table owner).
CREATE POLICY audit_add  ON audit_log FOR INSERT WITH CHECK (app_has_role());
CREATE POLICY audit_read ON audit_log FOR SELECT USING (app_is_staff());
