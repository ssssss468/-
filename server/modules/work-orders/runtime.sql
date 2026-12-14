CREATE TABLE service_work_runtime (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key text UNIQUE NOT NULL,
  payload jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  owner_id text NOT NULL,
  state text NOT NULL,
  pending boolean NOT NULL DEFAULT false,
  _created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile,
  _updated_by user_profile
);
ALTER TABLE service_work_runtime ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON service_work_runtime TO service_role USING (true);
CREATE POLICY "修改全部数据" ON service_work_runtime FOR ALL TO authenticated USING (false);
CREATE POLICY "查看全部数据" ON service_work_runtime FOR SELECT TO authenticated, anon USING (false);
CREATE POLICY "修改本人数据" ON service_work_runtime FOR ALL TO authenticated USING (false);

CREATE TABLE service_read_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key text UNIQUE NOT NULL,
  payload text NOT NULL,
  _created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile,
  _updated_by user_profile
);
ALTER TABLE service_read_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON service_read_cache TO service_role USING (true);
CREATE POLICY "修改全部数据" ON service_read_cache FOR ALL TO authenticated USING (false);
CREATE POLICY "查看全部数据" ON service_read_cache FOR SELECT TO authenticated, anon USING (false);
CREATE POLICY "修改本人数据" ON service_read_cache FOR ALL TO authenticated USING (false);

CREATE INDEX work_customer ON service_work_runtime ((payload->>'customerId'));
CREATE INDEX work_owner ON service_work_runtime (owner_id);
CREATE INDEX work_project ON service_work_runtime ((payload->>'projectId'));
CREATE INDEX work_pending ON service_work_runtime (pending) WHERE pending;
CREATE INDEX archive_age ON service_read_cache (_updated_at);
