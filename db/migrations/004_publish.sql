-- Called once per closed replay in a worker transaction. Jobs acquire player before job.
-- Rows: [{day,lane,allocation:[...],sources:[decision UUIDs],reason_code}].
-- Zero vectors withdraw lanes. Source-only changes still produce a zero delta.
CREATE FUNCTION publish(
 p_player uuid, p_job uuid, p_fence bigint, p_worker uuid, p_input bigint,
 p_previous bigint, p_through date, p_rules text, p_rows jsonb
) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,gitxp,pg_temp AS $$
DECLARE
 a player%ROWTYPE;
 j job%ROWTYPE;
 r record;
 rev bigint;
 prior integer[];
 balances_now integer[];
 last_day date;
 run_length integer;
 best integer;
BEGIN
 SELECT * INTO STRICT a FROM player WHERE player_id=p_player FOR UPDATE;
 SELECT * INTO STRICT j FROM job WHERE job_id=p_job AND player_id=p_player FOR UPDATE;
 IF j.state='done' THEN
   SELECT version INTO STRICT rev FROM snapshot WHERE player_id=p_player AND job_id=p_job;
   RETURN rev;
 END IF;
 IF a.state<>'connected' OR a.access_epoch IS DISTINCT FROM j.access_epoch OR
    j.kind<>'replay' OR j.state<>'leased' OR j.lease_until<=clock_timestamp() OR
    j.fence IS DISTINCT FROM p_fence OR j.lease_owner IS DISTINCT FROM p_worker OR
    a.input_revision IS DISTINCT FROM p_input OR coalesce(a.active_version,0) IS DISTINCT FROM p_previous
 THEN RAISE EXCEPTION 'obsolete lease or replay' USING ERRCODE='40001'; END IF;
 IF a.history_floor IS NULL OR p_through IS NULL OR p_through<a.history_floor OR
    p_through >= (clock_timestamp() AT TIME ZONE a.scoring_zone)::date OR
    p_through < (SELECT through_day FROM snapshot WHERE player_id=p_player AND version=p_previous)
 THEN RAISE EXCEPTION 'unsettled date' USING ERRCODE='23514'; END IF;

 -- Require complete coverage for each enabled source over the affected interval.
 IF EXISTS (
   SELECT FROM selection s JOIN installation_repo ir USING(installation_id,repo_id)
   JOIN installation i USING(installation_id)
   CROSS JOIN (VALUES ('push'),('pr'),('review'),('issue')) k(src)
   WHERE s.player_id=p_player AND s.enabled AND
   (s.verified_epoch<>a.access_epoch OR NOT ir.allowed OR i.status<>'active' OR
    NOT coalesce((SELECT range_agg(daterange(c.starts_on,c.ends_on,'[]'))
      FROM coverage c WHERE c.player_id=p_player AND c.repo_id=s.repo_id
       AND c.source=k.src AND c.checked_epoch=a.access_epoch AND c.state='complete')
      @> daterange(a.history_floor,p_through,'[]'),false) OR
    EXISTS (SELECT FROM coverage c WHERE c.player_id=p_player AND c.repo_id=s.repo_id
      AND c.source=k.src AND c.checked_epoch=a.access_epoch AND c.state<>'complete'
      AND c.starts_on<=p_through AND c.ends_on>=a.history_floor)))
 THEN RAISE EXCEPTION 'coverage gap' USING ERRCODE='23514'; END IF;

 rev := p_previous+1;
 FOR r IN SELECT * FROM jsonb_to_recordset(p_rows)
   AS x(day date,lane text,allocation integer[],sources uuid[],reason_code text)
 LOOP
   IF r.day NOT BETWEEN a.history_floor AND p_through OR
      (total(r.allocation)>0) IS DISTINCT FROM (coalesce(cardinality(r.sources),0)>0)
   THEN RAISE EXCEPTION 'invalid day or source count' USING ERRCODE='23514'; END IF;
   SELECT d.allocation INTO prior FROM day_head h JOIN day_lane d USING(player_id,day,lane,version)
     WHERE h.player_id=p_player AND h.day=r.day AND h.lane=r.lane;
   prior := coalesce(prior,array_fill(0,ARRAY[8]));
   INSERT INTO day_lane(player_id,day,lane,version,reason_code,allocation)
     VALUES(p_player,r.day,r.lane,rev,r.reason_code,r.allocation);
   INSERT INTO lane_source SELECT p_player,r.day,r.lane,rev,id FROM unnest(r.sources) AS id;
   INSERT INTO adjustment SELECT p_player,r.day,r.lane,rev,b,
     CASE WHEN b=0 THEN total(r.allocation)-total(prior) ELSE r.allocation[b]-prior[b] END
     FROM generate_series(0,8) b;
   INSERT INTO day_head VALUES(p_player,r.day,r.lane,rev)
     ON CONFLICT(player_id,day,lane) DO UPDATE SET version=excluded.version;
 END LOOP;

 -- Validate the final set, including unchanged lanes that reference superseded work.
 IF EXISTS (
   SELECT FROM day_head h JOIN lane_source l USING(player_id,day,lane,version)
   JOIN decision d ON d.player_id=l.player_id AND d.decision_id=l.decision_id
   JOIN work w ON w.player_id=d.player_id AND w.work_id=d.work_id
   WHERE h.player_id=p_player AND (d.outcome<>'eligible' OR d.scoring_day<>h.day OR
     NOT EXISTS (SELECT FROM decision_head dh WHERE dh.player_id=p_player
       AND dh.work_id=d.work_id AND dh.decision_id=d.decision_id) OR
     CASE h.lane
       WHEN 'ship' THEN w.kind NOT IN ('direct','pr')
       WHEN 'collaboration' THEN w.kind<>'pr' OR NOT d.independent OR NOT EXISTS (
         SELECT FROM day_head sh JOIN lane_source sl USING(player_id,day,lane,version)
         WHERE sh.player_id=p_player AND sh.day=h.day AND sh.lane='ship'
           AND sl.decision_id=d.decision_id)
       ELSE w.kind<>h.lane OR NOT d.independent
     END))
 THEN RAISE EXCEPTION 'stale or incompatible evidence' USING ERRCODE='23514'; END IF;

 -- Validate the set and integer split. The worker owns the rotating remainder order.
 IF EXISTS (
   WITH masks AS (
    SELECT l.day,l.lane,CASE WHEN l.lane='report' THEN 0 ELSE bit_or(d.skill_mask)::int END AS m
    FROM lane_source l JOIN decision d USING(player_id,decision_id)
    WHERE l.player_id=p_player AND l.version=rev GROUP BY l.day,l.lane
   )
   SELECT FROM masks m JOIN day_lane dl USING(day,lane)
   CROSS JOIN generate_series(1,7) b
   WHERE dl.player_id=p_player AND dl.version=rev AND
     CASE WHEN (m.m & (1 << (b-1)))=0 THEN dl.allocation[b]<>0
       ELSE dl.allocation[8]<>0 OR dl.allocation[b] NOT BETWEEN
         dl.amount / bit_count(m.m::bit(7)) AND ceil(dl.amount::numeric / bit_count(m.m::bit(7))) END
 ) THEN RAISE EXCEPTION 'invalid skill allocation' USING ERRCODE='23514'; END IF;

 -- Recompute balances from current rows. Array slots 1–7 are the skills, 8 is general.
 SELECT ARRAY(SELECT coalesce(sum(d.allocation[b]),0)::integer
   FROM generate_series(1,8) b LEFT JOIN
     (SELECT allocation FROM day_head JOIN day_lane USING(player_id,day,lane,version)
       WHERE player_id=p_player) d ON true GROUP BY b ORDER BY b) INTO balances_now;
 WITH days AS (
   SELECT DISTINCT day FROM day_head JOIN day_lane USING(player_id,day,lane,version)
    WHERE player_id=p_player AND amount>0
 ), grouped AS (SELECT day,day-(row_number() OVER (ORDER BY day))::int AS island FROM days),
 runs AS (SELECT max(day) AS last,count(*)::int AS n FROM grouped GROUP BY island)
 SELECT last,n,max(n) OVER() INTO last_day,run_length,best FROM runs ORDER BY last DESC LIMIT 1;
 INSERT INTO snapshot(player_id,version,input_revision,access_epoch,job_id,rules,through_day,
   balances,last_active,last_run,best_run) VALUES
   (p_player,rev,p_input,a.access_epoch,p_job,p_rules,p_through,balances_now,last_day,
    coalesce(run_length,0),coalesce(best,0));
 UPDATE player SET active_version=rev,
   dirty_from=CASE WHEN dirty_from>p_through THEN dirty_from END WHERE player_id=p_player;
 INSERT INTO outbox VALUES (p_player,'progress',rev::text,rev,now(),NULL);
 UPDATE job SET state='done',lease_until=NULL,lease_owner=NULL
   WHERE job_id=p_job AND lease_until>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'lease expired' USING ERRCODE='40001'; END IF;
 RETURN rev;
END $$;
