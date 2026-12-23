-- Hand-written: the runtime cannot delete audit rows. Every refused anonymous request writes a deny row, so these
-- rows grow with hostile traffic. This function, owned by the migrator, prunes only anonymous denies and never cuts
-- inside 30 days by the database's clock: a later cut moves back to that floor. Owner and guest decisions keep the
-- 365-day floor of core.prune_audit.
CREATE FUNCTION core.prune_anonymous_denies(p_before bigint, p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  floor_before bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint - 30::bigint * 86400000;
  removed integer := 0;
BEGIN
  IF p_limit NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'invalid batch size' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  DELETE FROM core.identity_audit WHERE id IN
    (SELECT id FROM core.identity_audit
     WHERE actor = 'anonymous' AND decision = 'deny' AND at < least(p_before, floor_before)
     ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION core.prune_anonymous_denies(bigint, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION core.prune_anonymous_denies(bigint, integer) TO runtime;
