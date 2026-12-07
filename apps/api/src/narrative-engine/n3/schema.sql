-- Explicitly installed only by the isolated N3 host. This is outside the production migration chain.
CREATE SCHEMA IF NOT EXISTS narrative_n3_private;
REVOKE ALL ON SCHEMA narrative_n3_private FROM PUBLIC;

CREATE TABLE IF NOT EXISTS narrative_n3_private.epochs (
  save_id text PRIMARY KEY REFERENCES public.game_saves(id) ON DELETE CASCADE,
  epoch integer NOT NULL DEFAULT 0 CHECK (epoch >= 0)
);
CREATE TABLE IF NOT EXISTS narrative_n3_private.jobs (
  save_id text NOT NULL,
  request_key text NOT NULL,
  branch_id text NOT NULL,
  revision integer NOT NULL,
  epoch integer NOT NULL,
  policy text NOT NULL,
  state text NOT NULL CHECK (state IN ('QUEUED','DISPATCH_RESERVED','IN_FLIGHT','RAW_RECEIVED',
    'RENDER_VALIDATED','PUBLISHED','NO_NARRATIVE_REQUIRED','FACTUAL_FALLBACK','WITHHELD','STALE','CANCELLED','OUTCOME_UNKNOWN')),
  brief jsonb,
  binding jsonb NOT NULL,
  feedback jsonb NOT NULL,
  visual jsonb,
  artifact jsonb,
  request jsonb,
  evidence jsonb,
  request_sha text,
  response_sha text,
  attempt uuid,
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 1),
  dispatched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (save_id,request_key),
  FOREIGN KEY (save_id,request_key) REFERENCES public.turn_requests(save_id,idempotency_key) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);
ALTER TABLE narrative_n3_private.jobs ADD COLUMN IF NOT EXISTS brief_sha text;
CREATE INDEX IF NOT EXISTS n3_jobs_work ON narrative_n3_private.jobs(policy,state,created_at)
  WHERE state IN ('QUEUED','DISPATCH_RESERVED','IN_FLIGHT','RAW_RECEIVED');
CREATE INDEX IF NOT EXISTS n3_jobs_history ON narrative_n3_private.jobs(save_id,branch_id,epoch,revision DESC);

CREATE TABLE IF NOT EXISTS narrative_n3_private.episodes (
  save_id text NOT NULL,
  request_key text NOT NULL,
  branch_id text NOT NULL,
  epoch integer NOT NULL,
  revision integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('K1','K3')),
  source_ref text NOT NULL,
  place_id text NOT NULL,
  actors text[] NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY(save_id,branch_id,epoch,kind,source_ref),
  FOREIGN KEY (save_id,request_key) REFERENCES narrative_n3_private.jobs(save_id,request_key) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS n3_episodes_recency ON narrative_n3_private.episodes(save_id,branch_id,epoch,kind,revision DESC);
CREATE INDEX IF NOT EXISTS n3_episodes_place ON narrative_n3_private.episodes(save_id,branch_id,epoch,place_id,revision DESC);
CREATE INDEX IF NOT EXISTS n3_episodes_actors ON narrative_n3_private.episodes USING gin(actors);

CREATE TABLE IF NOT EXISTS narrative_n3_private.obligations (
  save_id text NOT NULL REFERENCES narrative_n3_private.epochs(save_id) ON DELETE CASCADE,
  branch_id text NOT NULL,
  epoch integer NOT NULL,
  id text NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY(save_id,branch_id,epoch,id)
);

-- Independent of deletable narrative content. Only accounting and opaque request identities survive erasure.
CREATE TABLE IF NOT EXISTS narrative_n3_private.attempt_cost (
  attempt uuid PRIMARY KEY,
  request_sha text NOT NULL,
  state text NOT NULL CHECK (state IN ('SENDING','SIMULATED_ZERO','USAGE_RECORDED','UNKNOWN')),
  input_tokens bigint, output_tokens bigint,
  served_model text, http_status int, reason text,
  started_at timestamptz NOT NULL DEFAULT now(), received_at timestamptz
);

CREATE SCHEMA IF NOT EXISTS n3h_dev_rules;
REVOKE ALL ON SCHEMA n3h_dev_rules FROM PUBLIC;
CREATE TABLE IF NOT EXISTS n3h_dev_rules.watch_events (
  save_id text NOT NULL REFERENCES public.game_saves(id) ON DELETE CASCADE,
  branch_id text NOT NULL, rule_version text NOT NULL, kind text NOT NULL CHECK(kind IN ('WATCH_BEGAN','BELL_SOUNDED')),
  turn_id text NOT NULL, revision integer NOT NULL, minute integer NOT NULL, due integer NOT NULL, receipt_sha text NOT NULL,
  PRIMARY KEY(save_id,branch_id,rule_version,kind),
  FOREIGN KEY(save_id,turn_id) REFERENCES public.turn_requests(save_id,idempotency_key) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);
ALTER TABLE narrative_n3_private.attempt_cost ADD COLUMN IF NOT EXISTS settlement_ref text;

-- Scope registry is shared by product and experiment views of the same save.
CREATE TABLE IF NOT EXISTS n3h_dev_rules.save_lanes (
  save_id text NOT NULL REFERENCES public.game_saves(id) ON DELETE CASCADE,
  namespace text NOT NULL, PRIMARY KEY(save_id,namespace)
);
CREATE TABLE IF NOT EXISTS n3h_dev_rules.revoked_saves (
  save_id text PRIMARY KEY REFERENCES public.game_saves(id) ON DELETE CASCADE,
  epoch integer NOT NULL
);

-- Revisioned obligation projection is rebuilt only from accepted rules, never author prose.
CREATE TABLE IF NOT EXISTS narrative_n3_private.obligation_versions (
  save_id text NOT NULL, branch_id text NOT NULL, epoch integer NOT NULL,
  id text NOT NULL, revision integer NOT NULL, request_key text NOT NULL, data jsonb NOT NULL,
  PRIMARY KEY(save_id,branch_id,epoch,id,revision),
  FOREIGN KEY(save_id,request_key) REFERENCES narrative_n3_private.jobs(save_id,request_key) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS n3_obligation_asof ON narrative_n3_private.obligation_versions
  (save_id,branch_id,epoch,id,revision DESC);

CREATE TABLE IF NOT EXISTS narrative_n3_private.expression_quarantine (
  save_id text NOT NULL, request_key text NOT NULL, publication_hash text NOT NULL,
  PRIMARY KEY(save_id,request_key,publication_hash),
  FOREIGN KEY(save_id,request_key) REFERENCES narrative_n3_private.jobs(save_id,request_key) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS narrative_n3_private.read_positions (
  save_id text NOT NULL, request_key text NOT NULL, publication_hash text NOT NULL,
  codepoints integer NOT NULL CHECK(codepoints>=0),
  PRIMARY KEY(save_id,request_key,publication_hash),
  FOREIGN KEY(save_id,request_key) REFERENCES narrative_n3_private.jobs(save_id,request_key) ON DELETE CASCADE
);

-- Only the Omega writer owns publications here. Existing protocol archives remain readable by their original reader.
CREATE TABLE IF NOT EXISTS n3h_dev_rules.omega_writer (
  save_id text NOT NULL REFERENCES public.game_saves(id) ON DELETE CASCADE,
  request_key text NOT NULL, epoch integer NOT NULL, namespace text NOT NULL,
  policy text NOT NULL, receipt_digest text NOT NULL, PRIMARY KEY(save_id,request_key,epoch)
);
CREATE SEQUENCE IF NOT EXISTS narrative_n3_private.presentation_revision;
ALTER TABLE narrative_n3_private.jobs ADD COLUMN IF NOT EXISTS presentation_revision bigint;
CREATE OR REPLACE FUNCTION narrative_n3_private.advance_presentation() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.policy LIKE 'omega-policy-v1/%' THEN
    IF TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM NEW.state THEN
      NEW.presentation_revision := nextval('narrative_n3_private.presentation_revision');
    END IF;
  END IF;
  RETURN NEW;
END
$body$;
CREATE OR REPLACE TRIGGER omega_presentation_revision BEFORE INSERT OR UPDATE OF state ON narrative_n3_private.jobs
  FOR EACH ROW EXECUTE FUNCTION narrative_n3_private.advance_presentation();
CREATE TABLE IF NOT EXISTS narrative_n3_private.omega_publications (
  save_id text NOT NULL, request_key text NOT NULL, epoch integer NOT NULL, publication_id uuid NOT NULL UNIQUE,
  content_hash text NOT NULL, body bytea NOT NULL, receipt_digest text NOT NULL, brief_sha text NOT NULL,
  protocol text NOT NULL CHECK(protocol='plain-text-v2'), PRIMARY KEY(save_id,request_key,epoch),
  FOREIGN KEY(save_id,request_key) REFERENCES narrative_n3_private.jobs(save_id,request_key) ON DELETE CASCADE
);

-- The credential-free envelope and checked source identities die with the task.
CREATE TABLE IF NOT EXISTS narrative_n3_private.wire_manifests (
  save_id text NOT NULL, request_key text NOT NULL, attempt uuid NOT NULL UNIQUE,
  wire_kind text NOT NULL CHECK (wire_kind IN ('http-json','fixture-input')),
  manifest jsonb NOT NULL, wire_bytes bytea NOT NULL,
  PRIMARY KEY(save_id,request_key),
  FOREIGN KEY(save_id,request_key) REFERENCES narrative_n3_private.jobs(save_id,request_key) ON DELETE CASCADE
);

ALTER TABLE narrative_n3_private.attempt_cost ADD COLUMN IF NOT EXISTS accounting_policy text;
ALTER TABLE narrative_n3_private.attempt_cost ADD COLUMN IF NOT EXISTS metering_eligible boolean;
