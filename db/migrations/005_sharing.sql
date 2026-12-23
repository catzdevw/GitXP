-- Policy is private until confirmed_version matches the exact preview.
CREATE TABLE share_policy (
  player_id uuid PRIMARY KEY REFERENCES player ON DELETE CASCADE,
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  revision bigint NOT NULL DEFAULT 1,
  fields text[] NOT NULL DEFAULT '{}',
  confirmed_version bigint,
  FOREIGN KEY(player_id,confirmed_version) REFERENCES snapshot ON DELETE CASCADE,
  CHECK(fields <@ ARRAY['identity','xp','classes','equipment','streak','badges']::text[])
);
CREATE TABLE projection (
  player_id uuid PRIMARY KEY REFERENCES share_policy ON DELETE CASCADE,
  policy_revision bigint NOT NULL, version bigint NOT NULL,
  access_epoch bigint NOT NULL, input_revision bigint NOT NULL,
  proof_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
  public_balances xp_vector NOT NULL,
  streak integer NOT NULL CHECK(streak>=0),
  FOREIGN KEY(player_id,version) REFERENCES snapshot ON DELETE CASCADE,
  CHECK(expires_at>proof_at AND expires_at<=proof_at+interval '5 minutes')
);
CREATE TABLE projection_repo (
  player_id uuid REFERENCES projection ON DELETE CASCADE, repo_id bigint,
  visibility_revision bigint NOT NULL,
  PRIMARY KEY(player_id,repo_id),
  FOREIGN KEY(player_id,repo_id) REFERENCES selection ON DELETE CASCADE
);
CREATE INDEX proof_repo ON projection_repo(repo_id);
CREATE TABLE projection_badge (
  player_id uuid REFERENCES projection ON DELETE CASCADE, badge_id text REFERENCES badge,
  PRIMARY KEY(player_id,badge_id)
);
CREATE TABLE projection_form (
  player_id uuid REFERENCES projection ON DELETE CASCADE, skill_id smallint, tier text NOT NULL,
  PRIMARY KEY(player_id,skill_id),
  FOREIGN KEY(skill_id,tier) REFERENCES form
);

CREATE FUNCTION change_policy() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,gitxp,pg_temp AS $$
BEGIN
 IF NEW.fields IS DISTINCT FROM OLD.fields OR
    (NEW.confirmed_version IS NULL AND OLD.confirmed_version IS NOT NULL) THEN
   NEW.revision:=OLD.revision+1;
   NEW.public_id:=gen_random_uuid();
   NEW.confirmed_version:=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER rotate_link BEFORE UPDATE ON share_policy
FOR EACH ROW EXECUTE FUNCTION change_policy();

-- Publish the public-only replay, never a join to private balances or proof text.
CREATE FUNCTION visitor(link uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,gitxp,pg_temp AS $$
 SELECT jsonb_strip_nulls(jsonb_build_object(
   'identity', CASE WHEN 'identity'=ANY(s.fields) THEN a.handle END,
   'xp', CASE WHEN 'xp'=ANY(s.fields) THEN total(p.public_balances) END,
   'classes', CASE WHEN 'classes'=ANY(s.fields) THEN
     (SELECT jsonb_object_agg(code,p.public_balances[skill_id]) FROM skill) END,
   'equipment', CASE WHEN 'equipment'=ANY(s.fields) THEN
     (SELECT jsonb_object_agg(code,f.tier) FROM projection_form f JOIN skill USING(skill_id)
        WHERE f.player_id=p.player_id) END,
   'streak', CASE WHEN 'streak'=ANY(s.fields) THEN p.streak END,
   'badges', CASE WHEN 'badges'=ANY(s.fields) THEN
     (SELECT jsonb_agg(badge_id ORDER BY badge_id) FROM projection_badge WHERE player_id=p.player_id) END
 ))
 FROM share_policy s JOIN projection p USING(player_id) JOIN player a USING(player_id)
 WHERE s.public_id=link AND a.state='connected' AND cardinality(s.fields)>0
   AND s.revision=p.policy_revision AND s.confirmed_version=p.version
   AND p.version=a.active_version AND p.access_epoch=a.access_epoch
   AND p.input_revision=a.input_revision AND p.proof_at<=statement_timestamp()
   AND p.expires_at>statement_timestamp()
   AND EXISTS (SELECT FROM projection_repo WHERE player_id=p.player_id)
   AND NOT EXISTS (
     SELECT FROM projection_repo x JOIN repository r USING(repo_id)
      JOIN selection sel USING(player_id,repo_id)
      JOIN installation_repo ir USING(installation_id,repo_id)
      JOIN installation i USING(installation_id)
      WHERE x.player_id=p.player_id AND (r.visibility<>'public' OR
        r.visibility_revision<>x.visibility_revision OR NOT sel.enabled OR
        sel.verified_epoch<>a.access_epoch OR NOT ir.allowed OR i.status<>'active'))
$$;

-- Fence outstanding tokens, old links and jobs on account access changes.
CREATE FUNCTION fence_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,gitxp,pg_temp AS $$
BEGIN
 UPDATE share_policy SET confirmed_version=NULL WHERE player_id=NEW.player_id;
 DELETE FROM projection WHERE player_id=NEW.player_id;
 UPDATE job SET state='cancelled',lease_owner=NULL,lease_until=NULL
   WHERE player_id=NEW.player_id AND state IN ('ready','leased') AND access_epoch<>NEW.access_epoch;
 IF NEW.state<>'connected' THEN
   DELETE FROM connection WHERE player_id=NEW.player_id;
   UPDATE app_session SET revoked_at=now() WHERE player_id=NEW.player_id AND revoked_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER invalidate AFTER UPDATE ON player FOR EACH ROW
 WHEN (OLD.access_epoch<>NEW.access_epoch) EXECUTE FUNCTION fence_access();
