-- Run once per dedicated cluster as the administrator. Fail on role collisions.
-- On a managed service provision equivalent groups via the control plane.
BEGIN;
CREATE ROLE gxp_owner NOLOGIN;
CREATE ROLE gxp_auth NOLOGIN;
CREATE ROLE gxp_api NOLOGIN;
CREATE ROLE gxp_intake NOLOGIN;
CREATE ROLE gxp_worker NOLOGIN;
CREATE ROLE gxp_visitor NOLOGIN;
CREATE ROLE gxp_erase NOLOGIN;
COMMIT;
-- The deployer must be able to SET ROLE gxp_owner. Grant that group CREATE
-- on the target database. Never grant it to service logins.
