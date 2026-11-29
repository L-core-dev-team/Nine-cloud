-- Run with psql -v ON_ERROR_STOP=1 after stopping writers and migration jobs.
BEGIN;
LOCK TABLE drizzle.__drizzle_migrations IN ACCESS EXCLUSIVE MODE;
DO $rollback$
DECLARE latest drizzle.__drizzle_migrations%ROWTYPE;
BEGIN
  SELECT * INTO STRICT latest FROM drizzle.__drizzle_migrations ORDER BY id DESC LIMIT 1;
  IF latest.created_at IS DISTINCT FROM 1795305600000 OR latest.hash IS DISTINCT FROM
    '63e7e8e5fa3c3b9180d46cc15669bd162c1deb901544f798040359e6861f4863' THEN
    RAISE EXCEPTION 'Expected reviewed migration 0030 at journal head';
  END IF;
  DROP FUNCTION public.verify_turn_event_chain_incremental(text, integer);
  DROP TABLE public.turn_event_chain_checkpoints;
  DELETE FROM drizzle.__drizzle_migrations WHERE id = latest.id;
END
$rollback$;
COMMIT;
