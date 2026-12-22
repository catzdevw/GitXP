-- Read-only reconciliation. Every returned row needs investigation.
-- Compare signed history to current per-bucket allocations and the published pointer.
WITH history AS (
 SELECT player_id,bucket,sum(delta) AS amount FROM gitxp.adjustment GROUP BY player_id,bucket
), current_totals AS (
 SELECT player_id,b AS bucket,sum(CASE WHEN b=0 THEN amount ELSE allocation[b] END) AS amount
 FROM gitxp.day_head JOIN gitxp.day_lane USING(player_id,day,lane,version)
 CROSS JOIN generate_series(0,8) b GROUP BY player_id,b
), published AS (
 SELECT s.player_id,b AS bucket,CASE WHEN b=0 THEN player_xp ELSE balances[b] END AS amount
 FROM gitxp.player p JOIN gitxp.snapshot s ON p.player_id=s.player_id AND s.version=p.active_version
 CROSS JOIN generate_series(0,8) b
)
SELECT player_id,bucket,h.amount AS ledger,c.amount AS live,p.amount AS published
 FROM history h FULL JOIN current_totals c USING(player_id,bucket)
 FULL JOIN published p USING(player_id,bucket)
 WHERE coalesce(h.amount,0)<>coalesce(c.amount,0) OR coalesce(c.amount,0)<>coalesce(p.amount,0)
    OR p.amount IS NULL;
