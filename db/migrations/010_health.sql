-- One row per live process, with no account, repository or contribution data.
CREATE TABLE worker_presence (
  instance uuid PRIMARY KEY,
  revision text NOT NULL CHECK (revision='local' OR revision ~ '^[0-9a-f]{40}$'),
  seen_at timestamptz NOT NULL
);
CREATE INDEX worker_last_seen ON worker_presence(seen_at);
CREATE FUNCTION worker_pulse(instance_id uuid, release_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
BEGIN
  DELETE FROM worker_presence WHERE seen_at < now()-interval '1 hour';
  INSERT INTO worker_presence VALUES(instance_id,release_id,clock_timestamp())
    ON CONFLICT(instance) DO UPDATE SET revision=excluded.revision,seen_at=excluded.seen_at;
END $$;
CREATE FUNCTION worker_ready(release_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,gitxp,pg_temp AS $$
  SELECT EXISTS (SELECT FROM worker_presence WHERE revision=release_id
    AND seen_at>statement_timestamp()-interval '45 seconds')
    AND NOT EXISTS (SELECT FROM job WHERE kind='sync' AND dedupe_key='selected' AND
      ((state='ready' AND due_at < statement_timestamp()-interval '5 minutes')
       OR (state='leased' AND lease_until < statement_timestamp()-interval '5 minutes')))
$$;
REVOKE ALL ON FUNCTION worker_pulse(uuid,text),worker_ready(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION worker_pulse(uuid,text) TO gxp_worker;
GRANT EXECUTE ON FUNCTION worker_ready(text) TO gxp_api;
