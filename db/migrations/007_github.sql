-- Coordinator functions only accept the owner resolved from the opaque session.
-- No direct grants on repository metadata or player progress for the auth login.
CREATE TABLE source_receipt (
 player_id uuid REFERENCES player ON DELETE CASCADE,
 request_id uuid, body_hash bytea NOT NULL, result jsonb NOT NULL,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(player_id,request_id)
);
ALTER TABLE source_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_receipt FORCE ROW LEVEL SECURITY;
CREATE POLICY coordinator ON source_receipt TO gxp_owner USING(true) WITH CHECK(true);
CREATE INDEX source_receipt_expiry ON source_receipt(expires_at);

CREATE FUNCTION selected_sources() RETURNS jsonb STABLE LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,gitxp,pg_temp AS $$
 SELECT jsonb_build_object(
  'scoringZone',p.scoring_zone,'historyFloor',p.history_floor,'revision',p.input_revision::text,
  'repoIds',coalesce((SELECT jsonb_agg(s.repo_id::text ORDER BY s.repo_id)
   FROM selection s WHERE s.player_id=p.player_id AND s.enabled AND s.verified_epoch=p.access_epoch),'[]'::jsonb))
 FROM player p WHERE p.player_id=session_player()
$$;

CREATE FUNCTION replace_sources(expected bigint, zone text, grants_json jsonb,
 request uuid, fingerprint bytea, generation bigint, verified_access bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,gitxp,pg_temp AS $$
DECLARE
 p player%ROWTYPE;
 prior source_receipt%ROWTYPE;
 entry record;
 output jsonb;
BEGIN
 SELECT * INTO p FROM player WHERE player_id=session_player() AND state='connected' FOR UPDATE;
 IF NOT FOUND THEN RETURN '"unauthorized"'::jsonb; END IF;
 DELETE FROM source_receipt WHERE player_id=p.player_id AND expires_at<=now();
 SELECT * INTO prior FROM source_receipt WHERE player_id=p.player_id AND request_id=request;
 IF FOUND THEN
   IF prior.body_hash<>fingerprint THEN RETURN '"conflict"'::jsonb; END IF;
   RETURN prior.result;
 END IF;
 IF expected<>p.input_revision OR p.access_epoch<>verified_access OR NOT EXISTS (
   SELECT FROM connection c WHERE c.player_id=p.player_id AND c.access_epoch=p.access_epoch
    AND c.token_generation=generation FOR UPDATE
 ) THEN RETURN '"conflict"'::jsonb; END IF;
 IF zone IS NOT NULL AND p.scoring_zone IS NOT NULL AND zone<>p.scoring_zone
 THEN RETURN '"conflict"'::jsonb; END IF;
 zone:=coalesce(p.scoring_zone,zone,'UTC');
 IF NOT EXISTS(SELECT FROM pg_timezone_names WHERE name=zone)
 THEN RETURN '"invalid_zone"'::jsonb; END IF;

 -- Epoch change fences jobs and public projections in the existing access trigger.
 UPDATE player SET scoring_zone=zone,history_floor=coalesce(history_floor,(now() AT TIME ZONE zone)::date-89),
   input_revision=input_revision+1,access_epoch=access_epoch+1
 WHERE player_id=p.player_id RETURNING * INTO p;
 UPDATE connection SET access_epoch=p.access_epoch WHERE player_id=p.player_id;
 UPDATE selection SET enabled=false WHERE player_id=p.player_id AND enabled;
 FOR entry IN SELECT * FROM jsonb_to_recordset(grants_json)
  AS x(repo_id bigint,installation_id bigint,account_id bigint,visibility text,branch text)
  ORDER BY installation_id,repo_id
 LOOP
   INSERT INTO installation VALUES(entry.installation_id,entry.account_id,'active',now())
    ON CONFLICT(installation_id) DO UPDATE SET checked_at=now()
      WHERE installation.status='active' AND installation.account_id=excluded.account_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'inactive installation' USING ERRCODE='P0001'; END IF;
   INSERT INTO repository(repo_id,visibility,default_branch,checked_at)
     VALUES(entry.repo_id,entry.visibility,entry.branch,now())
     ON CONFLICT(repo_id) DO UPDATE SET visibility=excluded.visibility,
       visibility_revision=repository.visibility_revision+(repository.visibility<>excluded.visibility)::int,
       default_branch=excluded.default_branch,checked_at=now();
   INSERT INTO installation_repo VALUES(entry.installation_id,entry.repo_id,true)
     ON CONFLICT(installation_id,repo_id) DO UPDATE SET allowed=true;
   INSERT INTO selection VALUES(p.player_id,entry.repo_id,entry.installation_id,true,p.access_epoch,now())
     ON CONFLICT(player_id,repo_id) DO UPDATE SET installation_id=excluded.installation_id,
       enabled=true,verified_epoch=excluded.verified_epoch,verified_at=excluded.verified_at;
 END LOOP;
 output:=selected_sources();
 INSERT INTO source_receipt VALUES(p.player_id,request,fingerprint,output,now()+interval '24 hours');
 RETURN output;
END $$;

REVOKE ALL ON FUNCTION selected_sources(),replace_sources(bigint,text,jsonb,uuid,bytea,bigint,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION selected_sources(),replace_sources(bigint,text,jsonb,uuid,bytea,bigint,bigint) TO gxp_auth;
