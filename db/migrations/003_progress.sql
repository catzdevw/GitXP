-- Fixed roster order, followed by general. Arrays have exactly eight non-null members.
CREATE DOMAIN xp_vector AS integer[] CHECK (
  array_ndims(VALUE)=1 AND array_lower(VALUE,1)=1 AND cardinality(VALUE)=8
  AND array_position(VALUE,NULL) IS NULL AND 0 <= ALL(VALUE)
);
CREATE FUNCTION total(v integer[]) RETURNS bigint IMMUTABLE STRICT PARALLEL SAFE
LANGUAGE sql AS 'SELECT sum(x) FROM unnest(v) x';
CREATE TABLE ruleset (
  version text PRIMARY KEY, classifier text NOT NULL, timezone_release text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now()
);
-- Register the exact deployed classifier and tzdata build before the first replay.
CREATE TABLE snapshot (
  player_id uuid REFERENCES player ON DELETE CASCADE, version bigint CHECK(version>0),
  input_revision bigint NOT NULL, access_epoch bigint NOT NULL,
  job_id uuid NOT NULL UNIQUE, rules text NOT NULL REFERENCES ruleset,
  through_day date NOT NULL, balances xp_vector NOT NULL,
  player_xp bigint GENERATED ALWAYS AS (gitxp.total(balances)) STORED,
  last_active date, last_run integer NOT NULL CHECK(last_run>=0),
  best_run integer NOT NULL CHECK(best_run>=last_run),
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(player_id,version),
  CHECK((last_active IS NULL)=(last_run=0) AND last_active<=through_day)
);
ALTER TABLE player ADD CONSTRAINT active_snapshot FOREIGN KEY(player_id,active_version)
 REFERENCES snapshot DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE day_lane (
  player_id uuid, day date, lane text CHECK(lane IN ('ship','collaboration','review','report')),
  version bigint, reason_code text NOT NULL CHECK(length(reason_code)>0),
  allocation xp_vector NOT NULL,
  amount bigint GENERATED ALWAYS AS (gitxp.total(allocation)) STORED,
  PRIMARY KEY(player_id,day,lane,version),
  FOREIGN KEY(player_id,version) REFERENCES snapshot ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  CHECK (amount=0 OR amount=CASE lane WHEN 'ship' THEN 20 WHEN 'report' THEN 5 ELSE 10 END),
  CHECK (lane<>'report' OR allocation[8]=amount),
  CHECK (allocation[8]=0 OR allocation[8]=amount)
);
CREATE INDEX lane_replay ON day_lane(player_id,version);
CREATE TABLE day_head (
  player_id uuid, day date, lane text, version bigint NOT NULL,
  PRIMARY KEY(player_id,day,lane),
  FOREIGN KEY(player_id,day,lane,version) REFERENCES day_lane ON DELETE CASCADE
);
CREATE TABLE lane_source (
  player_id uuid, day date, lane text, version bigint, decision_id uuid,
  PRIMARY KEY(player_id,day,lane,version,decision_id),
  FOREIGN KEY(player_id,day,lane,version) REFERENCES day_lane ON DELETE CASCADE,
  FOREIGN KEY(player_id,decision_id) REFERENCES decision ON DELETE CASCADE
);
CREATE INDEX proof_lookup ON lane_source(player_id,decision_id);
CREATE TABLE adjustment (
  player_id uuid, day date, lane text, version bigint, bucket smallint CHECK(bucket BETWEEN 0 AND 8),
  delta smallint NOT NULL CHECK(delta BETWEEN -20 AND 20),
  PRIMARY KEY(player_id,day,lane,version,bucket),
  FOREIGN KEY(player_id,day,lane,version) REFERENCES day_lane ON DELETE CASCADE
);
CREATE TABLE replay_checkpoint (
  player_id uuid, version bigint, day date, balances xp_vector NOT NULL,
  ship_days integer NOT NULL CHECK(ship_days>=0),
  test_days integer NOT NULL CHECK(test_days BETWEEN 0 AND ship_days),
  active_window bit(42) NOT NULL, last_active date, last_run integer NOT NULL CHECK(last_run>=0),
  best_run integer NOT NULL CHECK(best_run>=last_run),
  PRIMARY KEY(player_id,version,day),
  FOREIGN KEY(player_id,version) REFERENCES snapshot ON DELETE CASCADE
);
CREATE TABLE split_cursor (
  player_id uuid, version bigint, day date, mask smallint CHECK(mask BETWEEN 1 AND 127),
  next_index smallint NOT NULL CHECK(next_index>=0 AND next_index<bit_count(mask::int::bit(7))),
  PRIMARY KEY(player_id,version,day,mask),
  FOREIGN KEY(player_id,version,day) REFERENCES replay_checkpoint ON DELETE CASCADE
);
CREATE TABLE form (
  skill_id smallint REFERENCES skill, tier text,
  required_level smallint NOT NULL, threshold integer NOT NULL,
  PRIMARY KEY(skill_id,tier), UNIQUE(skill_id,required_level),
  CHECK (required_level IN (1,10,25,50) AND threshold=2*(required_level-1)*(required_level+8))
);
INSERT INTO form SELECT skill_id,tier,lvl,xp FROM skill CROSS JOIN
 (VALUES ('initiate',1,0),('adept',10,324),('ascendant',25,1584),('mythic',50,5684)) f(tier,lvl,xp);
CREATE TABLE badge (
  badge_id text PRIMARY KEY, crest_skill smallint UNIQUE REFERENCES skill
);
INSERT INTO badge(badge_id) VALUES ('first-blood'),('code-warrior'),('bug-slayer'),
 ('open-source-hero'),('night-owl'),('consistency-master'),('quality-guardian'),('architect');
INSERT INTO badge SELECT class_id,skill_id FROM skill;
CREATE TABLE form_grant (
  player_id uuid REFERENCES player ON DELETE CASCADE, skill_id smallint, tier text,
  version bigint, earned_on date NOT NULL,
  PRIMARY KEY(player_id,skill_id,tier),
  FOREIGN KEY(skill_id,tier) REFERENCES form,
  FOREIGN KEY(player_id,version) REFERENCES snapshot ON DELETE CASCADE,
  CHECK ((tier='initiate')=(version IS NULL))
);
CREATE TABLE badge_grant (
  player_id uuid, badge_id text REFERENCES badge, version bigint NOT NULL, earned_on date NOT NULL,
  proof_id uuid,
  PRIMARY KEY(player_id,badge_id),
  FOREIGN KEY(player_id,version) REFERENCES snapshot ON DELETE CASCADE,
  FOREIGN KEY(player_id,proof_id) REFERENCES decision ON DELETE CASCADE
);
CREATE TABLE equipment (
  player_id uuid, skill_id smallint, tier text NOT NULL,
  revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
  PRIMARY KEY(player_id,skill_id),
  FOREIGN KEY(player_id,skill_id,tier) REFERENCES form_grant ON DELETE CASCADE
);
CREATE FUNCTION starter_forms() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,gitxp,pg_temp AS $$
BEGIN
 INSERT INTO form_grant SELECT NEW.player_id,skill_id,'initiate',NULL,
    (NEW.created_at AT TIME ZONE 'UTC')::date FROM skill;
 INSERT INTO equipment SELECT NEW.player_id,skill_id,'initiate',1 FROM skill;
 RETURN NEW;
END $$;
CREATE TRIGGER starters AFTER INSERT ON player FOR EACH ROW EXECUTE FUNCTION starter_forms();

CREATE TABLE outbox (
  player_id uuid REFERENCES player ON DELETE CASCADE, consumer text, effect_key text,
  version bigint, created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz,
  PRIMARY KEY(player_id,consumer,effect_key),
  FOREIGN KEY(player_id,version) REFERENCES snapshot ON DELETE CASCADE
);
CREATE INDEX pending_effect ON outbox(created_at) WHERE sent_at IS NULL;
CREATE TABLE audit_event (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid REFERENCES player ON DELETE CASCADE,
  actor_id uuid, action text NOT NULL, reason_code text NOT NULL,
  result text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_history ON audit_event(player_id,recorded_at DESC);
CREATE INDEX audit_expiry ON audit_event(recorded_at);
-- Only opaque, off-database-keyed deletion tags survive a purge.
CREATE TABLE erasure (
  subject_tag bytea PRIMARY KEY CHECK (octet_length(subject_tag)=32),
  requested_at timestamptz NOT NULL DEFAULT now(), purged_at timestamptz,
  retain_until timestamptz NOT NULL CHECK(retain_until>requested_at)
);
CREATE INDEX erasure_expiry ON erasure(retain_until);

-- Only published balances support level-based unlocks. Check every crossed
-- threshold against the settlement that first qualified the character.
CREATE FUNCTION check_unlock() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,gitxp,pg_temp AS $$
DECLARE s snapshot%ROWTYPE; slot smallint;
BEGIN
 IF NEW.version IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO STRICT s FROM snapshot WHERE player_id=NEW.player_id AND version=NEW.version;
 IF NEW.earned_on>s.through_day THEN
   RAISE EXCEPTION 'unsettled reward' USING ERRCODE='23514';
 END IF;
 IF TG_TABLE_NAME='form_grant' THEN
   IF s.balances[NEW.skill_id] < (SELECT threshold FROM form
     WHERE skill_id=NEW.skill_id AND tier=NEW.tier) THEN
     RAISE EXCEPTION 'form locked' USING ERRCODE='23514';
   END IF;
 ELSE
   SELECT crest_skill INTO slot FROM badge WHERE badge_id=NEW.badge_id;
   IF (slot IS NOT NULL AND s.balances[slot]<324) OR
      (NEW.badge_id='architect' AND 5684>ALL(s.balances[1:7])) THEN
     RAISE EXCEPTION 'badge locked' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER form_threshold BEFORE INSERT ON form_grant FOR EACH ROW EXECUTE FUNCTION check_unlock();
CREATE TRIGGER badge_threshold BEFORE INSERT ON badge_grant FOR EACH ROW EXECUTE FUNCTION check_unlock();
