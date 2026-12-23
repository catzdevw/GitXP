CREATE TABLE player (
  player_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  github_id bigint NOT NULL UNIQUE CHECK (github_id > 0),
  handle text NOT NULL CHECK (length(handle) BETWEEN 1 AND 100),
  state text NOT NULL DEFAULT 'connected' CHECK (state IN ('connected','disconnected','deleting')),
  scoring_zone text,
  history_floor date,
  display_zone text NOT NULL DEFAULT 'UTC',
  access_epoch bigint NOT NULL DEFAULT 1 CHECK (access_epoch > 0),
  input_revision bigint NOT NULL DEFAULT 0 CHECK (input_revision >= 0),
  dirty_from date,
  active_version bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((scoring_zone IS NULL) = (history_floor IS NULL))
);
CREATE FUNCTION guard_player() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, gitxp, pg_temp AS $$
BEGIN
  IF TG_OP='UPDATE' THEN
    IF OLD.github_id <> NEW.github_id OR NEW.access_epoch < OLD.access_epoch OR
       NEW.input_revision < OLD.input_revision OR
       (OLD.scoring_zone IS NOT NULL AND (OLD.scoring_zone,OLD.history_floor)
          IS DISTINCT FROM (NEW.scoring_zone,NEW.history_floor)) OR
       (OLD.state='deleting' AND NEW.state <> OLD.state)
    THEN RAISE EXCEPTION 'invalid identity or calendar transition' USING ERRCODE='23514'; END IF;
    IF NEW.state <> OLD.state THEN NEW.access_epoch := OLD.access_epoch+1; END IF;
  END IF;
  IF TG_OP='INSERT' OR NEW.scoring_zone IS DISTINCT FROM OLD.scoring_zone
      OR NEW.display_zone IS DISTINCT FROM OLD.display_zone THEN
    IF NOT EXISTS (SELECT FROM pg_timezone_names WHERE name=NEW.display_zone) OR
      (NEW.scoring_zone IS NOT NULL AND NOT EXISTS
        (SELECT FROM pg_timezone_names WHERE name=NEW.scoring_zone))
    THEN RAISE EXCEPTION 'unknown zone' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER calendar_guard BEFORE INSERT OR UPDATE ON player
FOR EACH ROW EXECUTE FUNCTION guard_player();

CREATE TABLE oauth_attempt (
  state_digest bytea PRIMARY KEY CHECK (octet_length(state_digest)=32),
  browser_digest bytea NOT NULL CHECK (octet_length(browser_digest)=32),
  sealed_verifier bytea NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX oauth_expiry ON oauth_attempt(expires_at);
CREATE TABLE connection (
  player_id uuid PRIMARY KEY REFERENCES player ON DELETE CASCADE,
  access_epoch bigint NOT NULL,
  key_id text NOT NULL,
  sealed_tokens bytea NOT NULL CHECK (octet_length(sealed_tokens)>0),
  token_generation bigint NOT NULL DEFAULT 1 CHECK (token_generation>0),
  expires_at timestamptz NOT NULL,
  refresh_until timestamptz NOT NULL CHECK (refresh_until >= expires_at)
);
CREATE TABLE app_session (
  digest bytea PRIMARY KEY CHECK (octet_length(digest)=32),
  player_id uuid NOT NULL REFERENCES player ON DELETE CASCADE,
  authenticated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > authenticated_at),
  revoked_at timestamptz
);
CREATE INDEX session_owner ON app_session(player_id);
CREATE INDEX session_expiry ON app_session(expires_at);

CREATE TABLE installation (
  installation_id bigint PRIMARY KEY CHECK (installation_id>0),
  account_id bigint NOT NULL CHECK (account_id>0),
  status text NOT NULL CHECK (status IN ('active','suspended','removed')),
  checked_at timestamptz NOT NULL
);
CREATE TABLE repository (
  repo_id bigint PRIMARY KEY CHECK (repo_id>0),
  visibility text NOT NULL CHECK (visibility IN ('public','private','internal','unknown')),
  visibility_revision bigint NOT NULL DEFAULT 1 CHECK (visibility_revision>0),
  default_branch text,
  checked_at timestamptz NOT NULL
);
CREATE TABLE installation_repo (
  installation_id bigint REFERENCES installation,
  repo_id bigint REFERENCES repository,
  allowed boolean NOT NULL,
  PRIMARY KEY(installation_id,repo_id)
);
CREATE INDEX installed_by_repo ON installation_repo(repo_id);
CREATE TABLE selection (
  player_id uuid REFERENCES player ON DELETE CASCADE,
  repo_id bigint,
  installation_id bigint NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  verified_epoch bigint NOT NULL CHECK (verified_epoch>0),
  verified_at timestamptz NOT NULL,
  PRIMARY KEY(player_id,repo_id),
  FOREIGN KEY(installation_id,repo_id) REFERENCES installation_repo
);
CREATE INDEX selected_repo ON selection(repo_id,installation_id,player_id);
CREATE TABLE coverage (
  player_id uuid, repo_id bigint,
  source text CHECK (source IN ('push','pr','review','issue')),
  starts_on date, ends_on date NOT NULL CHECK (ends_on >= starts_on),
  state text NOT NULL CHECK (state IN ('pending','partial','blocked','complete')),
  cursor_value text, last_success timestamptz, reason_code text,
  checked_epoch bigint NOT NULL CHECK (checked_epoch>0),
  PRIMARY KEY(player_id,repo_id,source,starts_on),
  FOREIGN KEY(player_id,repo_id) REFERENCES selection ON DELETE CASCADE,
  CHECK (state <> 'complete' OR (last_success IS NOT NULL AND cursor_value IS NULL))
);
CREATE INDEX gaps ON coverage(player_id,source,starts_on,ends_on) WHERE state <> 'complete';
