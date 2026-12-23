-- Once per fresh, dedicated database. Use the database owner, never a runtime login.
\set ON_ERROR_STOP on
\getenv api_password API_DB_PASSWORD
\getenv auth_password AUTH_DB_PASSWORD
\getenv worker_password WORKER_DB_PASSWORD
\getenv migration_password MIGRATION_DB_PASSWORD
BEGIN;
SET LOCAL password_encryption='scram-sha-256';
SET LOCAL search_path=pg_catalog;
DO $$
BEGIN
 IF current_setting('server_version_num')::int/10000 <> 17 OR
    current_database() NOT IN ('gitxp_staging','gitxp_production','gitxp_free') THEN
   RAISE EXCEPTION 'Expected a dedicated GitXP PostgreSQL 17 database';
 END IF;
END $$;
SELECT count(DISTINCT secret)=4 AND bool_and(length(secret)>=32) AS valid
FROM unnest(ARRAY[:'api_password',:'auth_password',:'worker_password',:'migration_password']) secret \gset
\if :valid
\else
  DO $$ BEGIN RAISE EXCEPTION 'Supply four distinct generated passwords'; END $$;
\endif
-- Existing roles abort the whole transaction. Never take over a pre-existing login.
CREATE ROLE gxp_owner NOLOGIN;
CREATE ROLE gxp_auth NOLOGIN;
CREATE ROLE gxp_api NOLOGIN;
CREATE ROLE gxp_worker NOLOGIN;
CREATE ROLE gxp_visitor NOLOGIN;
CREATE ROLE gxp_intake NOLOGIN;
CREATE ROLE gxp_erase NOLOGIN;
CREATE ROLE gitxp_migrate LOGIN NOINHERIT PASSWORD :'migration_password';
CREATE ROLE gitxp_api LOGIN PASSWORD :'api_password';
CREATE ROLE gitxp_auth LOGIN PASSWORD :'auth_password';
CREATE ROLE gitxp_worker LOGIN PASSWORD :'worker_password';
GRANT gxp_owner TO gitxp_migrate;
GRANT gxp_auth TO gitxp_auth;
GRANT gxp_api TO gitxp_api;
GRANT gxp_worker TO gitxp_worker;
GRANT CREATE,TEMPORARY ON DATABASE :"DBNAME" TO gxp_owner;
GRANT CONNECT ON DATABASE :"DBNAME" TO gitxp_migrate,gitxp_auth,gitxp_api,gitxp_worker;
COMMIT;
