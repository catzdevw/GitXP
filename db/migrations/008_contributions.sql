-- Phase 13. Reuse the access fence, durable queue, evidence heads and atomic publisher.
ALTER TABLE job ADD COLUMN finished_at timestamptz, ADD COLUMN summary jsonb;
ALTER TABLE decision ADD COLUMN patch_digest bytea;
CREATE INDEX sync_history ON job(player_id,requested_at DESC) WHERE kind='sync';
INSERT INTO ruleset(version,classifier,timezone_release)
 VALUES ('v1-pilot.1/github.1','github.1',current_setting('server_version'));

CREATE FUNCTION start_sync(request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
DECLARE p player%ROWTYPE; result uuid;
BEGIN
 SELECT * INTO p FROM player WHERE player_id=session_player() AND state='connected' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 DELETE FROM request_key WHERE player_id=p.player_id AND action='sync' AND expires_at<=now();
 SELECT result_id INTO result FROM request_key
 WHERE player_id=p.player_id AND action='sync' AND request_id=request;
 IF FOUND THEN RETURN result; END IF;
 IF p.history_floor IS NULL OR NOT EXISTS (SELECT FROM selection WHERE player_id=p.player_id
   AND enabled AND verified_epoch=p.access_epoch) THEN RETURN NULL; END IF;
 IF (SELECT count(*) FROM request_key WHERE player_id=p.player_id AND action='sync'
   AND expires_at>now()+interval '24 hours'-interval '1 minute')>=5 THEN
   RAISE EXCEPTION 'sync throttled' USING ERRCODE='P0001';
 END IF;
 INSERT INTO job(player_id,access_epoch,kind,dedupe_key)
 VALUES(p.player_id,p.access_epoch,'sync','selected')
 ON CONFLICT(player_id,kind,dedupe_key) WHERE state IN ('ready','leased')
 DO UPDATE SET dedupe_key=excluded.dedupe_key RETURNING job_id INTO result;
 INSERT INTO request_key VALUES(p.player_id,'sync',request,sha256(''::bytea),result,now()+interval '24 hours');
 RETURN result;
END $$;

CREATE FUNCTION sync_view(wanted uuid) RETURNS jsonb STABLE
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
 SELECT jsonb_build_object('id',j.job_id,'requestedAt',j.requested_at,
 'phase',CASE j.state WHEN 'ready' THEN CASE WHEN j.reason_code IS NULL THEN 'queued' ELSE 'delayed' END
   WHEN 'leased' THEN 'scanning' WHEN 'done' THEN 'complete' WHEN 'cancelled' THEN 'cancelled'
   ELSE CASE WHEN j.reason_code IN ('scan_limit','incomplete_push') THEN 'partial' ELSE 'failed' END END,
 'lastSuccessAt',coalesce((SELECT max(finished_at) FROM job WHERE player_id=p.player_id AND kind='sync' AND state='done'),s.published_at),'blocker',j.reason_code,
 'nextAction',CASE WHEN j.state IN ('ready','leased') THEN 'wait'
   WHEN j.reason_code='reauthorization_required' THEN 'reconnect'
   WHEN j.reason_code='repository_access_changed' THEN 'review_access'
   WHEN j.state IN ('quarantined','cancelled') THEN 'retry' ELSE 'none' END,
 'pollAfterSeconds',CASE WHEN j.state IN ('ready','leased') THEN
    greatest(2,least(3600,ceil(extract(epoch FROM j.due_at-now()))::int)) END,
 'coverage',jsonb_build_object('state',CASE WHEN j.state='done' THEN 'complete'
    WHEN j.state='quarantined' THEN 'partial' ELSE 'unknown' END,
    'fromDate',p.history_floor,'throughDate',j.summary->>'through','gapCount',coalesce(jsonb_array_length(j.summary->'gaps'),0),
    'gaps',coalesce(j.summary->'gaps','[]'::jsonb)))
 FROM player p JOIN job j USING(player_id)
 LEFT JOIN snapshot s ON s.player_id=p.player_id AND s.version=p.active_version
 WHERE p.player_id=session_player() AND j.kind='sync'
 AND CASE WHEN wanted IS NULL THEN j.access_epoch=p.access_epoch ELSE j.job_id=wanted END
 ORDER BY j.requested_at DESC LIMIT 1
$$;

-- History returns opaque decision IDs. The API rechecks the provider grant before exposing a URL.
CREATE FUNCTION activity_page(until_day date) RETURNS jsonb STABLE
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
 WITH recent AS (
 SELECT DISTINCT day FROM day_head WHERE player_id=session_player() AND day<until_day
 ORDER BY day DESC LIMIT 31
 ), grouped AS (
 SELECT h.day,h.lane,l.allocation,l.amount,l.reason_code,
   (SELECT jsonb_agg(jsonb_build_object('id',src.decision_id,'kind',w.kind) ORDER BY src.decision_id)
    FROM lane_source src JOIN decision d USING(player_id,decision_id) JOIN work w USING(player_id,work_id)
    WHERE (src.player_id,src.day,src.lane,src.version)=(h.player_id,h.day,h.lane,h.version)) proofs
 FROM day_head h JOIN day_lane l USING(player_id,day,lane,version)
 WHERE h.player_id=session_player() AND h.day IN (SELECT day FROM recent ORDER BY day DESC LIMIT 30)
 )
 SELECT jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object(
 'day',day,'lane',lane,'amount',amount,'allocation',allocation,'reason',reason_code,
 'sources',coalesce(proofs,'[]'::jsonb)) ORDER BY day DESC,array_position(ARRAY['ship','collaboration','review','report'],lane)),'[]'::jsonb),
 'nextCursor',CASE WHEN (SELECT count(*) FROM recent)>30 THEN min(day) END) FROM grouped
$$;
REVOKE ALL ON FUNCTION start_sync(uuid),sync_view(uuid),activity_page(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION start_sync(uuid),sync_view(uuid),activity_page(date),source_ref(uuid) TO gxp_auth;
GRANT EXECUTE ON FUNCTION sync_view(uuid) TO gxp_api;
