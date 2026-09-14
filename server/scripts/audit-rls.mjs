import "dotenv/config";
import { Pool } from "pg";

/**
 * Reports, and optionally repairs, row-level security across the public schema.
 *
 * Migration 0081 installs an event trigger that locks down every table created
 * from then on, so in normal operation this should always report a clean
 * database. It exists because RLS is the one part of the schema drizzle does not
 * diff, which means it can still drift underneath the trigger in ways a
 * migration will never notice:
 *
 *   - a restore from a dump taken before the lockdown,
 *   - SQL applied by hand in the Supabase editor,
 *   - anything in migrations-manual/, which the auto migrator never runs,
 *   - a GRANT issued after the table was created.
 *
 * That is not hypothetical. The audit that prompted 0081 found six tables with
 * RLS off and `anon` holding INSERT, UPDATE and DELETE on the tables that gate
 * paid access, despite migration 0069 having "already" secured four of them.
 *
 * Read-only by default. Pass --fix to call public.aurax_apply_rls_lockdown(),
 * which is idempotent and touches no data.
 *
 *   node scripts/audit-rls.mjs
 *   node scripts/audit-rls.mjs --fix
 *
 * Exits non-zero when anything is exposed, so it can gate a deploy.
 */

const shouldFix = process.argv.includes("--fix");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
});

const EXPOSURE_QUERY = `
    SELECT c.relname AS table_name,
           c.relrowsecurity AS rls_enabled,
           (SELECT count(*)::int FROM pg_policies p
             WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies,
           has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
           has_table_privilege('anon', c.oid, 'INSERT') AS anon_insert,
           has_table_privilege('anon', c.oid, 'UPDATE') AS anon_update,
           has_table_privilege('anon', c.oid, 'DELETE') AS anon_delete,
           has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_select
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND NOT EXISTS (
          SELECT 1 FROM pg_depend d
          WHERE d.classid = 'pg_class'::regclass
            AND d.objid = c.oid
            AND d.deptype = 'e'
      )
    ORDER BY c.relname
`;

const isExposed = (row) =>
    !row.rls_enabled ||
    row.anon_select ||
    row.anon_insert ||
    row.anon_update ||
    row.anon_delete ||
    row.auth_select;

const describe = (row) => {
    const problems = [];
    if (!row.rls_enabled) problems.push("RLS disabled");

    const anonGrants = ["select", "insert", "update", "delete"].filter(
        (privilege) => row[`anon_${privilege}`]
    );
    if (anonGrants.length > 0) {
        problems.push(`anon can ${anonGrants.join("/")}`);
    }
    if (row.auth_select) problems.push("authenticated can select");

    return problems.join("; ");
};

const main = async () => {
    const trigger = await pool.query(`
        SELECT evtenabled FROM pg_event_trigger WHERE evtname = 'aurax_auto_rls'
    `);

    if (trigger.rowCount === 0) {
        console.warn(
            "WARNING: the aurax_auto_rls event trigger is missing. New tables will not be locked down automatically."
        );
    } else if (trigger.rows[0].evtenabled === "D") {
        console.warn("WARNING: the aurax_auto_rls event trigger is DISABLED.");
    }

    const before = await pool.query(EXPOSURE_QUERY);
    const exposed = before.rows.filter(isExposed);

    console.log(`public tables checked: ${before.rowCount}`);
    console.log(`exposed: ${exposed.length}`);

    if (exposed.length === 0) {
        console.log("No table in the public schema is reachable with the anon key.");
        return 0;
    }

    exposed.forEach((row) => {
        console.log(`  ${row.table_name.padEnd(38)} ${describe(row)}`);
    });

    if (!shouldFix) {
        console.log("\nRun with --fix to lock these down.");
        return 1;
    }

    const result = await pool.query("SELECT public.aurax_apply_rls_lockdown() AS locked");
    console.log(`\nLocked down ${result.rows[0].locked} tables.`);

    const after = await pool.query(EXPOSURE_QUERY);
    const stillExposed = after.rows.filter(isExposed);

    if (stillExposed.length > 0) {
        console.error("Still exposed after repair:");
        stillExposed.forEach((row) =>
            console.error(`  ${row.table_name.padEnd(38)} ${describe(row)}`)
        );
        return 1;
    }

    console.log("Verified clean.");
    return 0;
};

let exitCode = 1;
try {
    exitCode = await main();
} catch (error) {
    console.error("RLS audit failed:", error.message);
} finally {
    await pool.end();
}

process.exit(exitCode);
