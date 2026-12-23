-- Acknowledgements never grant XP or change a published version.
ALTER TABLE player ADD COLUMN reward_seen bigint NOT NULL DEFAULT 0,
 ADD COLUMN reward_base bigint NOT NULL DEFAULT 0,
 ADD CHECK (reward_base >= 0 AND reward_base <= reward_seen);

CREATE FUNCTION acknowledge_rewards(wanted bigint) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
 UPDATE player SET reward_base=CASE WHEN reward_seen<wanted THEN reward_seen ELSE reward_base END,
   reward_seen=wanted
 WHERE player_id=session_player() AND active_version=wanted AND reward_seen<=wanted
 RETURNING true
$$;

-- Serialize receipt checks and wardrobe edits for this player, including concurrent tabs.
CREATE FUNCTION equip_character(wanted text, look text, expected bigint, request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
DECLARE p player%ROWTYPE; slot smallint; prior bytea;
 fingerprint bytea := sha256(convert_to(jsonb_build_array(wanted,look,expected)::text,'UTF8'));
BEGIN
 SELECT * INTO p FROM player WHERE player_id=session_player() FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT skill_id INTO slot FROM skill WHERE class_id=wanted;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','unknown_character'); END IF;
 DELETE FROM request_key WHERE player_id=p.player_id AND action='equip' AND expires_at<=now();
 SELECT request_digest INTO prior FROM request_key
   WHERE player_id=p.player_id AND action='equip' AND request_id=request;
 IF FOUND THEN
   IF prior<>fingerprint THEN RETURN jsonb_build_object('error','idempotency_conflict'); END IF;
 ELSE
   IF NOT EXISTS (SELECT FROM form_grant WHERE player_id=p.player_id AND skill_id=slot AND tier=look)
     THEN RETURN jsonb_build_object('error','form_locked'); END IF;
   UPDATE equipment SET tier=look,revision=revision+1
     WHERE player_id=p.player_id AND skill_id=slot AND revision=expected;
   IF NOT FOUND THEN RETURN jsonb_build_object('error','revision_conflict'); END IF;
   INSERT INTO request_key(player_id,action,request_id,request_digest,expires_at)
     VALUES(p.player_id,'equip',request,fingerprint,now()+interval '24 hours');
 END IF;
 -- A retried request returns the current slot even if another tab changed it later.
 RETURN (SELECT jsonb_build_object('classId',wanted,'skill',s.code,'xp',coalesce(v.balances[slot],0),
   'equipped',e.tier,'wardrobeRevision',e.revision::text,'unlocked',
   (SELECT jsonb_agg(g.tier ORDER BY f.threshold) FROM form_grant g JOIN form f USING(skill_id,tier)
     WHERE g.player_id=p.player_id AND g.skill_id=slot))
   FROM equipment e JOIN skill s USING(skill_id)
   LEFT JOIN snapshot v ON v.player_id=e.player_id AND v.version=p.active_version
   WHERE e.player_id=p.player_id AND e.skill_id=slot);
END $$;
REVOKE ALL ON FUNCTION acknowledge_rewards(bigint),equip_character(text,text,bigint,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION acknowledge_rewards(bigint),equip_character(text,text,bigint,uuid) TO gxp_auth;
