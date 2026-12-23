CREATE TABLE receipt (
  app_id bigint CHECK (app_id>0), delivery_id uuid,
  event_type text NOT NULL, installation_id bigint, repo_id bigint,
  object_ref text, received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(app_id,delivery_id)
);
CREATE INDEX receipt_age ON receipt(received_at);
CREATE TABLE job (
  job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid REFERENCES player ON DELETE CASCADE,
  repo_id bigint,
  FOREIGN KEY(player_id,repo_id) REFERENCES selection ON DELETE CASCADE,
  access_epoch bigint,
  kind text NOT NULL CHECK (kind IN ('route','repair','sync','replay','projection','midnight','revoke')),
  dedupe_key text NOT NULL CHECK (length(dedupe_key) BETWEEN 1 AND 256),
  priority smallint NOT NULL DEFAULT 10,
  state text NOT NULL DEFAULT 'ready' CHECK (state IN ('ready','leased','done','cancelled','quarantined')),
  due_at timestamptz NOT NULL DEFAULT now(),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts>=0),
  fence bigint NOT NULL DEFAULT 0 CHECK (fence>=0),
  lease_owner uuid, lease_until timestamptz, reason_code text,
  CHECK ((player_id IS NULL)=(access_epoch IS NULL)),
  CHECK (player_id IS NOT NULL OR (kind IN ('route','repair','revoke') AND repo_id IS NULL)),
  CHECK ((state='leased')=(lease_owner IS NOT NULL) AND (state='leased')=(lease_until IS NOT NULL))
);
CREATE UNIQUE INDEX active_job ON job(player_id,kind,dedupe_key) NULLS NOT DISTINCT
 WHERE state IN ('ready','leased');
CREATE INDEX runnable ON job(priority,due_at,job_id) WHERE state='ready';
CREATE INDEX stale_lease ON job(lease_until) WHERE state='leased';
CREATE INDEX job_owner ON job(player_id,repo_id,requested_at DESC);
CREATE TABLE request_key (
  player_id uuid REFERENCES player ON DELETE CASCADE, action text, request_id uuid,
  request_digest bytea NOT NULL CHECK(octet_length(request_digest)=32),
  result_id uuid, expires_at timestamptz NOT NULL,
  PRIMARY KEY(player_id,action,request_id)
);
CREATE INDEX request_expiry ON request_key(expires_at);

CREATE TABLE skill (
  skill_id smallint PRIMARY KEY CHECK (skill_id BETWEEN 1 AND 7),
  code text NOT NULL UNIQUE, class_id text NOT NULL UNIQUE
);
INSERT INTO skill VALUES (1,'frontend','frontend-mage'), (2,'backend','backend-knight'),
 (3,'database','database-golem'), (4,'devops','devops-ranger'),
 (5,'testing','testing-alchemist'), (6,'security','security-sentinel'),
 (7,'documentation','documentation-bard');

-- The actor is player_id. A fix groups competing roles, even across dates.
CREATE TABLE work (
  player_id uuid, work_id uuid DEFAULT gen_random_uuid(), repo_id bigint NOT NULL,
  kind text NOT NULL CHECK(kind IN ('pr','direct','review','report')),
  object_ref text NOT NULL,
  fingerprint bytea, visibility_at_landing text NOT NULL DEFAULT 'unknown'
    CHECK(visibility_at_landing IN ('unknown','public','private','internal')),
  default_branch_at_landing text,
  PRIMARY KEY(player_id,work_id),
  UNIQUE(player_id,repo_id,kind,object_ref),
  FOREIGN KEY(player_id,repo_id) REFERENCES selection ON DELETE CASCADE,
  CHECK (CASE WHEN kind='direct' THEN object_ref ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'
              ELSE object_ref ~ '^[1-9][0-9]*$' END)
);
CREATE INDEX copies ON work(player_id,fingerprint) WHERE fingerprint IS NOT NULL;
CREATE TABLE work_alias (
  player_id uuid, alias_key text, work_id uuid NOT NULL,
  PRIMARY KEY(player_id,alias_key),
  FOREIGN KEY(player_id,work_id) REFERENCES work ON DELETE CASCADE
);
CREATE INDEX aliases_for_work ON work_alias(player_id,work_id);
CREATE TABLE decision (
  player_id uuid, decision_id uuid DEFAULT gen_random_uuid(),
  work_id uuid NOT NULL, revision integer NOT NULL CHECK(revision>0),
  fix_key text NOT NULL, reason_code text NOT NULL,
  outcome text NOT NULL CHECK(outcome IN ('pending','eligible','held','excluded','withdrawn')),
  scored_at timestamptz, scoring_day date, utc_offset_seconds integer,
  actor_at timestamptz, independent boolean NOT NULL DEFAULT false,
  skill_mask smallint NOT NULL DEFAULT 0 CHECK(skill_mask BETWEEN 0 AND 127),
  bug_fix boolean NOT NULL DEFAULT false, external_oss boolean NOT NULL DEFAULT false,
  classifier text NOT NULL, decided_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(player_id,decision_id),
  UNIQUE(player_id,work_id,revision),
  UNIQUE(player_id,work_id,decision_id,fix_key,outcome),
  FOREIGN KEY(player_id,work_id) REFERENCES work ON DELETE CASCADE,
  CHECK(outcome <> 'eligible' OR (scored_at IS NOT NULL AND scoring_day IS NOT NULL
    AND utc_offset_seconds IS NOT NULL AND utc_offset_seconds BETWEEN -50400 AND 50400
    AND scoring_day=((scored_at AT TIME ZONE 'UTC') + utc_offset_seconds*interval '1 second')::date))
);
CREATE INDEX activity ON decision(player_id,scoring_day DESC,decision_id DESC);
CREATE TABLE decision_head (
  player_id uuid, work_id uuid, decision_id uuid NOT NULL,
  fix_key text NOT NULL, outcome text NOT NULL,
  PRIMARY KEY(player_id,work_id),
  FOREIGN KEY(player_id,work_id,decision_id,fix_key,outcome)
    REFERENCES decision(player_id,work_id,decision_id,fix_key,outcome) ON DELETE CASCADE
);
CREATE UNIQUE INDEX eligible_role ON decision_head(player_id,fix_key) WHERE outcome='eligible';
CREATE TABLE appeal (
  player_id uuid, decision_id uuid, appeal_id uuid NOT NULL DEFAULT gen_random_uuid(),
  reason_code text NOT NULL CHECK(length(reason_code) BETWEEN 1 AND 64),
  opened_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
  reviewer_id uuid, resolved_at timestamptz, resolution_code text,
  PRIMARY KEY(player_id,appeal_id),
  FOREIGN KEY(player_id,decision_id) REFERENCES decision ON DELETE CASCADE,
  CHECK(status='pending' OR (reviewer_id IS NOT NULL AND resolved_at IS NOT NULL AND resolution_code IS NOT NULL))
);
CREATE UNIQUE INDEX single_open_appeal ON appeal(player_id,decision_id) WHERE status='pending';
CREATE INDEX appeal_work ON appeal(player_id,decision_id);
