-- Schema snapshot baseline only.
--
-- Migrations 0046 through 0059 were intentionally authored as custom SQL and
-- are already journalled. Drizzle snapshots stopped at 0045, so generating a
-- new migration incorrectly repeated that applied DDL. The accompanying 0060
-- snapshot records the current schema; this SQL file is deliberately a no-op.
SELECT 1;
