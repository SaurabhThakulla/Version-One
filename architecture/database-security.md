# Database Security Architecture

## Scope

Row-level security on the Supabase Postgres database, and how it is kept true
over time rather than set once and hoped for.

## Threat

Supabase publishes every table in the `public` schema through PostgREST to the
`anon` and `authenticated` roles. The project's anon key is, by design, public —
it ships inside client applications. So any table in `public` that has RLS
disabled **and** privileges granted to those roles is readable, and usually
writable, by anyone who has that key.

This is not theoretical for this project. The audit that produced migration
`0081` found six such tables on production, including:

- `free_access_codes` — `anon` held `SELECT`, `INSERT`, `UPDATE`, `DELETE`.
  Reading it hands out free premium; inserting into it mints new codes.
- `revenuecat_entitlements` — same grants. Inserting a row grants an account
  premium without paying.
- `revenuecat_webhook_events`, `free_access_code_redemptions`, `ai_text_scans`,
  `app_version_requirements` — likewise.

## Why It Drifted

Migration `0069` had already enabled RLS on four of those tables and revoked the
roles. The live database did not reflect it.

RLS is the one part of the schema Drizzle does not diff. It is not in the
snapshot, so nothing detects when it is lost, and it can be lost by:

- restoring from a dump taken before the lockdown (there is one such dump in
  `.backups/`),
- SQL applied by hand in the Supabase editor,
- anything in `migrations-manual/`, which the auto migrator never runs — this is
  how `ai_text_scans` and `app_version_requirements` were created with no RLS,
- a `GRANT` issued after the table was created,
- any future migration that creates a table and forgets the two extra lines.

A migration that sets a flag once cannot hold that line. The control has to be
something that reasserts itself.

## The Control

Migration `0081` installs three things in the `public` schema:

| Object | Purpose |
| --- | --- |
| `aurax_lock_down_table(regclass)` | Enables RLS on one table and revokes all privileges from `anon`, `authenticated` and `PUBLIC`. Idempotent. |
| `aurax_apply_rls_lockdown()` | Sweeps every non-extension table in `public` through the above. Returns how many it processed. |
| `aurax_auto_rls` (event trigger) | Fires on `ddl_command_end` for `CREATE TABLE` / `CREATE TABLE AS` / `SELECT INTO` and locks the new table down at the moment it is created. |

The event trigger is what makes this automatic: a table created by a future
migration, by a script, or by hand in the Supabase SQL editor is locked down
without anyone remembering to do it.

Design notes worth keeping:

- **No policies are created.** RLS enabled with zero policies denies every
  non-owner role, which is the intent — these tables are server-only. Adding
  policies would *open* access.
- **RLS is not forced.** `FORCE ROW LEVEL SECURITY` would apply RLS to the table
  owner as well. The API connects as `postgres`, which owns every table and holds
  `BYPASSRLS`, so RLS never applies to it and application behaviour is unchanged.
- **The trigger warns, it does not throw.** An event trigger that raises blocks
  the DDL that fired it, so a bug in it would break every future migration. It
  raises a warning instead, and the sweep function is the backstop.
- **Role existence is checked.** `anon` and `authenticated` are Supabase's roles
  and do not exist on a plain local Postgres. `0069` revoked from them
  unguarded, which is why it cannot run outside Supabase; `0081` checks first.
- **Extension-owned tables are skipped.** An extension's reference tables are its
  own business and enabling RLS on them can break it.

## Verifying

```bash
npm run audit:rls -w server
```

Reports every exposed table and exits non-zero if there are any, so it can gate a
deploy. `npm run audit:rls:fix -w server` calls the sweep to repair them; it is
idempotent and touches no data.

The audit also warns when the `aurax_auto_rls` trigger is missing or disabled,
which is the failure mode that would let drift start again silently.

## Connection Roles

| Role | Used by | RLS |
| --- | --- | --- |
| `postgres` | The Express API (`DATABASE_URL`) | Owner, `BYPASSRLS` — unaffected |
| `anon` | Nothing in this repository | No privileges on `public` |
| `authenticated` | Nothing in this repository | No privileges on `public` |

There is no `supabase-js` client and no anon key anywhere in this repository.
Supabase is used purely as a Postgres host, so revoking `anon` and
`authenticated` removes access that nothing legitimate was using.
