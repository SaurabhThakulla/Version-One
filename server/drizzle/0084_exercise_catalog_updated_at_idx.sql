-- Incremental catalog sync ("give me everything changed since T") for the
-- offline-first mobile catalog. Without this the changed-since query is a
-- sequential scan of the whole catalog on every app start and reconnect.
CREATE INDEX IF NOT EXISTS "exercise_catalog_updated_at_idx"
    ON "exercise_catalog" ("updated_at");
