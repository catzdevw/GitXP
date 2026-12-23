-- Run as the test administrator against a fresh, migrated test database only.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path=gitxp,pg_catalog,pg_temp;
CREATE FUNCTION pg_temp.ok(v boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS NOT TRUE THEN RAISE EXCEPTION 'failed: %',label; END IF; END $$;
CREATE FUNCTION pg_temp.reject(q text, expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE q;
 EXCEPTION WHEN OTHERS THEN IF SQLSTATE=expected THEN RETURN; END IF; RAISE;
 END;
 RAISE EXCEPTION 'expected error % for %',expected,q;
END $$;

SET LOCAL ROLE gxp_api;
SELECT pg_temp.ok(NOT worker_ready(repeat('f',40)), 'unknown worker revision');
SELECT pg_temp.reject('SELECT worker_pulse(gen_random_uuid(),''local'')','42501');
SET LOCAL ROLE gxp_worker;
SELECT worker_pulse(gen_random_uuid(),repeat('f',40));
SET LOCAL ROLE gxp_api;
SELECT pg_temp.ok(worker_ready(repeat('f',40)), 'matching worker revision');
SET LOCAL ROLE gxp_owner;
UPDATE worker_presence SET seen_at=now()-interval '46 seconds' WHERE revision=repeat('f',40);
SET LOCAL ROLE gxp_api;
SELECT pg_temp.ok(NOT worker_ready(repeat('f',40)), 'stale worker');
SET LOCAL ROLE gxp_owner;
SELECT pg_temp.ok((SELECT count(*)=28 FROM form) AND (SELECT count(*)=15 FROM badge),'catalog');
INSERT INTO ruleset VALUES('v1-pilot.1','pilot','test',now());
SET LOCAL ROLE gxp_auth;
INSERT INTO player(github_id,handle) VALUES(100,'Mina') RETURNING player_id AS a \gset
INSERT INTO player(github_id,handle) VALUES(200,'Kai') RETURNING player_id AS b \gset
SELECT pg_temp.reject($q$INSERT INTO player(github_id,handle) VALUES(100,'copy')$q$,'23505');
INSERT INTO app_session(digest,player_id,expires_at) VALUES
 (sha256(convert_to('fixture-only','UTF8')),:'a',now()+interval '1 hour');
SET LOCAL ROLE gxp_intake;
INSERT INTO receipt(app_id,delivery_id,event_type) VALUES(1,'10000000-0000-0000-0000-000000000001','push');
SELECT pg_temp.reject($q$INSERT INTO receipt(app_id,delivery_id,event_type)
 VALUES(1,'10000000-0000-0000-0000-000000000001','push')$q$,'23505');

SET LOCAL ROLE gxp_worker;
UPDATE player SET scoring_zone='UTC',history_floor='2025-01-01',input_revision=1 WHERE player_id=:'a';
SELECT pg_temp.reject($q$UPDATE player SET scoring_zone='Asia/Manila' WHERE github_id=100$q$,'23514');
INSERT INTO installation VALUES(10,100,'active',now());
INSERT INTO repository VALUES(11,'public',1,'main',now());
INSERT INTO installation_repo VALUES(10,11,true);
INSERT INTO selection VALUES(:'a',11,10,true,1,now());
INSERT INTO coverage SELECT :'a',11,s,'2025-01-01','2025-01-02','complete',NULL,now(),NULL,1
 FROM unnest(ARRAY['push','review','pr','issue']) s;
INSERT INTO work(player_id,repo_id,kind,object_ref) VALUES(:'a',11,'pr','42') RETURNING work_id AS w \gset
INSERT INTO work(player_id,repo_id,kind,object_ref) VALUES(:'a',11,'pr','43') RETURNING work_id AS w2 \gset
INSERT INTO decision(player_id,work_id,revision,fix_key,reason_code,outcome,scored_at,scoring_day,
 utc_offset_seconds,skill_mask,classifier)
 VALUES(:'a',:'w',1,'f','merged','eligible','2025-01-01 12:00Z','2025-01-01',0,2,'pilot')
 RETURNING decision_id AS d \gset
INSERT INTO decision_head VALUES(:'a',:'w',:'d','f','eligible');
INSERT INTO job(player_id,access_epoch,kind,dedupe_key,state,fence,lease_owner,lease_until)
 VALUES(:'a',1,'replay','all','leased',1,gen_random_uuid(),now()+interval '5 min')
 RETURNING job_id AS job,lease_owner AS worker \gset
SELECT pg_temp.reject(format($q$INSERT INTO job(player_id,access_epoch,kind,dedupe_key)
 VALUES(%L,1,'replay','all')$q$,:'a'),'23505');
SELECT jsonb_build_array(jsonb_build_object('day','2025-01-01','lane','ship',
 'allocation',ARRAY[0,20,0,0,0,0,0,0],'sources',ARRAY[:'d'],'reason_code','landed')) AS rows \gset
SELECT format('SELECT publish(%L,%L,1,%L,1,0,''2025-01-02'',''v1-pilot.1'',%L)',
 :'a',:'job',:'worker',:'rows') AS call1 \gset
SELECT pg_temp.reject(replace(:'call1',',1,0,',',2,0,'),'40001');
SELECT pg_temp.reject(replace(:'call1',',1,',',9,'),'40001');
UPDATE coverage SET state='partial' WHERE source='pr';
SELECT pg_temp.reject(:'call1','23514');
UPDATE coverage SET state='complete' WHERE source='pr';
SELECT pg_temp.reject(replace(:'call1','20, 0','21, 0'),'23514');
SELECT pg_temp.reject(replace(:'call1','"ship"','"collaboration"'),'23514');
SELECT pg_temp.reject(replace(:'call1','[0, 20,','[20, 0,'),'23514');
:call1;
:call1;
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;
SELECT pg_temp.ok((SELECT count(*)=1 AND max(player_xp)=20 AND max(best_run)=1 FROM snapshot),'replay once');
SELECT pg_temp.reject('DELETE FROM day_lane','42501');
SELECT pg_temp.reject('UPDATE decision SET outcome=''held''','42501');
SELECT pg_temp.reject(format('INSERT INTO decision_head VALUES(%L,%L,%L,''f'',''eligible'')',
 :'b',:'w',:'d'),'23503');

-- A second source changes only the skill split.
UPDATE player SET input_revision=2 WHERE player_id=:'a';
INSERT INTO decision(player_id,work_id,revision,fix_key,reason_code,outcome,scored_at,scoring_day,
 utc_offset_seconds,skill_mask,classifier)
 VALUES(:'a',:'w2',1,'g','merged','eligible','2025-01-01 14:00Z','2025-01-01',0,64,'pilot')
 RETURNING decision_id AS d2 \gset
INSERT INTO decision_head VALUES(:'a',:'w2',:'d2','g','eligible');
INSERT INTO job(player_id,access_epoch,kind,dedupe_key,state,fence,lease_owner,lease_until)
 VALUES(:'a',1,'replay','all','leased',1,:'worker',now()+interval '5 min')
 RETURNING job_id AS job2 \gset
SELECT publish(:'a',:'job2',1,:'worker',2,1,'2025-01-02','v1-pilot.1',
 jsonb_build_array(jsonb_build_object('day','2025-01-01','lane','ship','reason_code','late',
 'allocation',ARRAY[0,10,0,0,0,0,10,0],'sources',ARRAY[:'d',:'d2'])));
SELECT pg_temp.ok((SELECT sum(delta)=0 AND min(delta)=-10 AND max(delta)=10 FROM adjustment
 WHERE version=2) AND (SELECT delta=0 FROM adjustment WHERE version=2 AND bucket=0),'redistribution');
SELECT pg_temp.reject(format($q$INSERT INTO form_grant VALUES(%L,2,'adept',2,'2025-01-01')$q$,:'a'),'23514');
SELECT pg_temp.reject(format($q$INSERT INTO badge_grant VALUES(%L,'architect',2,'2025-01-01',NULL)$q$,:'a'),'23514');
INSERT INTO badge_grant VALUES(:'a','first-blood',1,'2025-01-01',:'d');
SELECT pg_temp.reject(format($q$INSERT INTO badge_grant VALUES(%L,'first-blood',2,'2025-01-01',NULL)$q$,:'a'),'23505');

SET LOCAL ROLE gxp_api;
SELECT pg_temp.ok((SELECT count(*)=0 FROM player),'no context');
SET LOCAL gitxp.session='fixture-only';
SELECT pg_temp.ok((SELECT count(*)=1 FROM player) AND (SELECT count(*)=7 FROM equipment),'one account');
SELECT pg_temp.ok((SELECT count(*)=0 FROM equipment WHERE player_id=:'b'),'other player');
SELECT pg_temp.reject('SELECT * FROM connection','42501');
SELECT pg_temp.ok((SELECT repo=11 FROM source_ref(:'d')),'authorized source');
SELECT pg_temp.reject('SELECT * FROM work','42501');
SELECT pg_temp.reject('DELETE FROM badge_grant','42501');
SELECT pg_temp.reject('UPDATE snapshot SET best_run=88','42501');
SELECT pg_temp.reject('UPDATE equipment SET tier=''mythic''','23503');
SELECT pg_temp.reject(format($q$INSERT INTO job(player_id,access_epoch,kind,dedupe_key)
 VALUES(%L,1,'replay','all')$q$,:'a'),'42501');
INSERT INTO job(player_id,access_epoch,kind,dedupe_key) VALUES(:'a',1,'sync','manual');
INSERT INTO share_policy(player_id,fields) VALUES(:'a',ARRAY['xp']) RETURNING public_id AS link \gset
SET LOCAL ROLE gxp_worker;
INSERT INTO projection VALUES(:'a',1,2,1,2,now(),now()+interval '4 min',ARRAY[0,0,0,0,0,0,20,0],1);
INSERT INTO projection_repo VALUES(:'a',11,1);
SET LOCAL ROLE gxp_visitor;
SELECT pg_temp.ok(visitor(:'link') IS NULL,'private');
SELECT pg_temp.reject('SELECT * FROM projection','42501');
SELECT pg_temp.reject('SELECT * FROM player','42501');
SET LOCAL ROLE gxp_api;
UPDATE share_policy SET confirmed_version=2;
SET LOCAL ROLE gxp_visitor;
SELECT pg_temp.ok(visitor(:'link')='{"xp":20}'::jsonb,'allowlist');
SET LOCAL ROLE gxp_worker;
UPDATE repository SET visibility='private';
SET LOCAL ROLE gxp_visitor;
SELECT pg_temp.ok(visitor(:'link') IS NULL,'visibility');
SET LOCAL ROLE gxp_api;
UPDATE share_policy SET confirmed_version=NULL;
SET LOCAL ROLE gxp_worker;
UPDATE repository SET visibility='public';
SET LOCAL ROLE gxp_visitor;
SELECT pg_temp.ok(visitor(:'link') IS NULL,'withdrawal');
SET LOCAL ROLE gxp_worker;
\ir ../audit.sql
SELECT pg_temp.ok(:ROW_COUNT=0,'reconcile');
UPDATE player SET input_revision=3 WHERE player_id=:'a';
INSERT INTO decision(player_id,work_id,revision,fix_key,reason_code,outcome,classifier)
 SELECT player_id,work_id,2,fix_key,'duplicate','withdrawn','pilot' FROM decision_head;
UPDATE decision_head h SET decision_id=d.decision_id,outcome=d.outcome FROM decision d
 WHERE h.player_id=d.player_id AND h.work_id=d.work_id AND d.revision=2;
INSERT INTO job(player_id,access_epoch,kind,dedupe_key,state,fence,lease_owner,lease_until)
 VALUES(:'a',1,'replay','all','leased',1,:'worker',now()+interval '5 min')
 RETURNING job_id AS job3 \gset
SELECT format('SELECT publish(%L,%L,1,%L,3,2,''2025-01-02'',''v1-pilot.1'',%L)',
 :'a',:'job3',:'worker','[{"lane":"ship","day":"2025-01-01","sources":[],"allocation":[0,0,0,0,0,0,0,0],"reason_code":"withdrawn"}]') AS undo \gset
:undo;
:undo;
SELECT pg_temp.ok((SELECT count(*)=1 AND min(delta)=-20 FROM adjustment WHERE version=3 AND bucket=0)
 AND (SELECT count(*)=1 FROM badge_grant) AND (SELECT player_xp=0 FROM snapshot WHERE version=3),'withdraw once');
\ir ../audit.sql
SELECT pg_temp.ok(:ROW_COUNT=0,'reconcile after withdrawal');
SET LOCAL ROLE gxp_erase;
DELETE FROM player WHERE player_id=:'a';
SET LOCAL ROLE gxp_auth;
SELECT pg_temp.ok(EXISTS(SELECT FROM player WHERE player_id=:'a'),'cannot erase connected player');
UPDATE player SET state='disconnected' WHERE player_id=:'a';
SET LOCAL ROLE gxp_api;
SELECT pg_temp.ok(session_player() IS NULL,'stale session');
SET LOCAL ROLE gxp_auth;
UPDATE player SET state='deleting' WHERE player_id=:'a';
SET LOCAL ROLE gxp_erase;
DELETE FROM player WHERE player_id=:'a';
SET LOCAL ROLE gxp_owner;
SET CONSTRAINTS ALL IMMEDIATE;
SELECT pg_temp.ok(NOT EXISTS(SELECT FROM day_lane) AND NOT EXISTS(SELECT FROM snapshot)
 AND (SELECT count(*)=7 FROM equipment),'cascade isolated');
ROLLBACK;
\echo 'GitXP contract passed'
