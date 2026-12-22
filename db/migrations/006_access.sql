-- Every service uses its own login and a single group. None owns the schema.
REVOKE ALL ON ALL TABLES IN SCHEMA gitxp FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gitxp FROM PUBLIC;
GRANT USAGE ON SCHEMA gitxp TO gxp_api,gxp_auth,gxp_worker,gxp_intake,gxp_visitor,gxp_erase;

-- Transaction-local opaque session token. Never trust a caller-supplied player UUID.
CREATE FUNCTION session_player() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,gitxp,pg_temp AS $$
 SELECT s.player_id FROM app_session s JOIN player a USING(player_id)
 WHERE s.digest=sha256(convert_to(nullif(current_setting('gitxp.session',true),''),'UTF8'))
   AND s.revoked_at IS NULL AND s.expires_at>statement_timestamp() AND a.state='connected'
$$;
GRANT EXECUTE ON FUNCTION session_player() TO gxp_api;
GRANT EXECUTE ON FUNCTION visitor(uuid) TO gxp_visitor;
GRANT EXECUTE ON FUNCTION publish(uuid,uuid,bigint,uuid,bigint,bigint,date,text,jsonb) TO gxp_worker;
GRANT EXECUTE ON FUNCTION total(integer[]) TO gxp_worker;

-- Owner is a non-login migration principal and runs the fixed-path definer routines.
-- Per-role grants below still limit each policy to the required statements and columns.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['player','app_session','connection','selection','coverage','job',
    'request_key','work','work_alias','decision','decision_head','appeal','snapshot','day_lane',
    'day_head','lane_source','adjustment','replay_checkpoint','split_cursor','form_grant',
    'badge_grant','equipment','share_policy','projection','projection_repo','projection_badge',
    'projection_form','outbox','audit_event']
 LOOP
   EXECUTE format('ALTER TABLE gitxp.%I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('ALTER TABLE gitxp.%I FORCE ROW LEVEL SECURITY',t);
   EXECUTE format('CREATE POLICY service ON gitxp.%I TO gxp_owner,gxp_worker,gxp_auth,gxp_intake,gxp_erase USING (true) WITH CHECK (true)',t);
   EXECUTE format('CREATE POLICY own ON gitxp.%I TO gxp_api USING (player_id=gitxp.session_player()) WITH CHECK (player_id=gitxp.session_player())',t);
 END LOOP;
END $$;

GRANT SELECT,INSERT,DELETE ON oauth_attempt TO gxp_auth;
GRANT SELECT,INSERT,UPDATE,DELETE ON app_session,connection TO gxp_auth;
GRANT SELECT, INSERT(github_id,handle), UPDATE(handle,state,access_epoch) ON player TO gxp_auth;
GRANT INSERT ON audit_event TO gxp_auth;
GRANT SELECT ON player,selection,coverage,job,request_key,decision,decision_head,appeal,
 snapshot,day_lane,day_head,lane_source,adjustment,form_grant,badge_grant,equipment,
 share_policy,skill,form,badge,ruleset TO gxp_api;
GRANT UPDATE(display_zone) ON player TO gxp_api;
GRANT INSERT(player_id,decision_id,reason_code) ON appeal TO gxp_api;
GRANT INSERT ON request_key TO gxp_api;
GRANT UPDATE(tier,revision) ON equipment TO gxp_api;
GRANT INSERT(player_id,fields),UPDATE(fields,confirmed_version),DELETE ON share_policy TO gxp_api;
-- Only owner-initiated sync requests can enter the queue via the API.
CREATE POLICY manual_only ON job AS RESTRICTIVE FOR INSERT TO gxp_api
 WITH CHECK (kind='sync' AND state='ready' AND access_epoch=
    (SELECT access_epoch FROM gitxp.player WHERE player_id=gitxp.session_player()));
GRANT INSERT(player_id,repo_id,access_epoch,kind,dedupe_key) ON job TO gxp_api;
GRANT INSERT ON receipt TO gxp_intake;
GRANT INSERT(kind,dedupe_key,priority) ON job TO gxp_intake;
GRANT UPDATE(status,checked_at),SELECT ON installation TO gxp_intake;
GRANT SELECT,UPDATE(allowed) ON installation_repo TO gxp_intake;

GRANT SELECT ON player,skill,form,badge,ruleset,snapshot,day_lane,day_head,adjustment,
 lane_source,share_policy,work,work_alias,decision,form_grant,badge_grant,
 replay_checkpoint,split_cursor,equipment,receipt,outbox TO gxp_worker;
GRANT UPDATE(scoring_zone,history_floor,access_epoch,input_revision,dirty_from) ON player TO gxp_worker;
GRANT SELECT,UPDATE ON connection TO gxp_worker;
GRANT SELECT,INSERT,UPDATE ON selection,coverage,repository,installation,installation_repo,
 job,decision_head TO gxp_worker;
GRANT SELECT,INSERT,UPDATE,DELETE ON projection,projection_repo,projection_badge,projection_form TO gxp_worker;
GRANT SELECT,UPDATE(status,reviewer_id,resolved_at,resolution_code) ON appeal TO gxp_worker;
GRANT INSERT ON decision,work,work_alias,replay_checkpoint,split_cursor,form_grant,
 badge_grant,outbox,audit_event TO gxp_worker;
GRANT UPDATE(sent_at) ON outbox TO gxp_worker;
GRANT SELECT,INSERT,UPDATE,DELETE ON erasure TO gxp_erase;
GRANT SELECT(player_id,state),DELETE ON player TO gxp_erase;
CREATE POLICY confirmed_erasure ON player AS RESTRICTIVE FOR DELETE TO gxp_erase
 USING(state='deleting');

-- Return a source reference only while both user selection and installation are live.
CREATE FUNCTION source_ref(proof uuid) RETURNS TABLE(repo bigint,kind text,object_ref text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
 SELECT w.repo_id,w.kind,w.object_ref FROM decision d
 JOIN work w USING(player_id,work_id) JOIN selection s USING(player_id,repo_id)
 JOIN player a USING(player_id) JOIN installation_repo ir USING(installation_id,repo_id)
 JOIN installation i USING(installation_id)
 WHERE d.decision_id=proof AND d.player_id=session_player()
   AND s.enabled AND s.verified_epoch=a.access_epoch AND ir.allowed AND i.status='active'
$$;
GRANT EXECUTE ON FUNCTION source_ref(uuid) TO gxp_api;
