CREATE TABLE IF NOT EXISTS aiservice_customer_sms (
  phone_key text PRIMARY KEY,
  digest text NOT NULL,
  sent_at timestamptz NOT NULL,
  bucket_start timestamptz NOT NULL,
  send_count integer NOT NULL,
  attempts integer NOT NULL,
  active boolean NOT NULL,
  _created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile,
  _updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile
);

ALTER TABLE aiservice_customer_sms ENABLE ROW LEVEL SECURITY;

CREATE POLICY service_role_bypass_policy ON aiservice_customer_sms
  FOR ALL TO service_role USING (true) WITH CHECK (true);
