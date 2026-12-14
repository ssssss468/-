-- Durable worker state only; business archives remain in the existing Base.
CREATE TABLE IF NOT EXISTS responsibility_sync_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_key text NOT NULL UNIQUE,
  kind text NOT NULL,
  fingerprint text NOT NULL DEFAULT '',
  payload text NOT NULL DEFAULT '',
  result text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  lease_until timestamptz,
  _created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile,
  _updated_by user_profile
);
ALTER TABLE responsibility_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON responsibility_sync_state TO service_role USING (true);
CREATE POLICY "修改全部数据" ON responsibility_sync_state FOR ALL TO authenticated USING (false);
CREATE POLICY "查看全部数据" ON responsibility_sync_state FOR SELECT TO authenticated, anon USING (false);
CREATE POLICY "修改本人数据" ON responsibility_sync_state FOR ALL TO authenticated USING (false);
CREATE INDEX IF NOT EXISTS idx_responsibility_sync_pending ON responsibility_sync_state(kind, status, _updated_at);
