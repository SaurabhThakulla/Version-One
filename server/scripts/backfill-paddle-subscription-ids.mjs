import "dotenv/config";
import { Pool } from "pg";

/**
 * Fills in paddle_subscription_id on access periods that were credited without
 * one.
 *
 * A membership charge is credited by whichever of two paths lands first: the
 * webhook, or the sync the app fires when the checkout browser closes. Only the
 * webhook used to read subscription_id, so a purchase settled by the sync was
 * written with auto_renew false and a null paddle_subscription_id.
 * getActivePaddleSubscription and the cancel endpoint both key off that id, so
 * those buyers have no way to stop a subscription Paddle keeps billing.
 *
 * The code no longer drops the id, but rows written before that fix stay broken
 * until this runs. Paddle is the authority here: each affected order carries the
 * transaction id it was created from, and the transaction knows its
 * subscription.
 *
 * Read-only by default. Pass --apply to write.
 *
 *   node scripts/backfill-paddle-subscription-ids.mjs
 *   node scripts/backfill-paddle-subscription-ids.mjs --apply
 */

const apply = process.argv.includes("--apply");
const pool = new Pool({
    connectionString:
        process.env.PROD_DATABASE_URL?.trim() || process.env.DATABASE_URL,
});

const apiKey = process.env.PADDLE_API_KEY?.trim();
const apiBase =
    process.env.PADDLE_ENV === "live"
        ? "https://api.paddle.com"
        : "https://sandbox-api.paddle.com";

if (!apiKey) {
    console.error("PADDLE_API_KEY is not configured");
    process.exit(1);
}

const fetchTransaction = async (transactionId) => {
    const response = await fetch(`${apiBase}/transactions/${transactionId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
    });
    const body = await response.json();
    if (!response.ok) {
        throw new Error(
            `Paddle ${response.status}: ${body?.error?.detail ?? "unknown error"}`
        );
    }
    return body.data ?? {};
};

const run = async () => {
    const { rows } = await pool.query(`
        select s.subscription_id, s.user_id, s.ends_at, s.status,
               o.order_id, o.provider_order_id, u.email
        from user_subscriptions s
        join membership_orders o on o.order_id = s.order_id
        join users u on u.id = s.user_id
        where o.provider = 'paddle'
          and s.paddle_subscription_id is null
          and o.provider_order_id like 'txn_%'
        order by o.created_at
    `);

    console.log(
        `${rows.length} access period(s) missing a subscription id (${apply ? "APPLY" : "dry run"})`
    );

    let linked = 0;
    let oneOff = 0;

    for (const row of rows) {
        let transaction;
        try {
            transaction = await fetchTransaction(row.provider_order_id);
        } catch (error) {
            console.warn(`  ${row.email}: lookup failed -- ${error.message}`);
            continue;
        }

        const paddleSubscriptionId = transaction.subscription_id ?? null;
        if (!paddleSubscriptionId) {
            // A genuine one-time purchase. Null is the correct value, so the
            // row is left exactly as it is.
            oneOff += 1;
            console.log(`  ${row.email}: one-time purchase, nothing to link`);
            continue;
        }

        console.log(
            `  ${row.email}: ${row.provider_order_id} -> ${paddleSubscriptionId}`
        );
        linked += 1;

        if (!apply) continue;

        const client = await pool.connect();
        try {
            await client.query("begin");
            // auto_renew is set from Paddle's answer rather than assumed: a
            // subscription the customer already cancelled must not be shown as
            // renewing.
            await client.query(
                `update user_subscriptions
                    set paddle_subscription_id = $1, auto_renew = true, updated_at = now()
                  where subscription_id = $2 and paddle_subscription_id is null`,
                [paddleSubscriptionId, row.subscription_id]
            );
            await client.query(
                `update membership_orders
                    set paddle_subscription_id = $1, updated_at = now()
                  where order_id = $2 and paddle_subscription_id is null`,
                [paddleSubscriptionId, row.order_id]
            );
            await client.query("commit");
        } catch (error) {
            await client.query("rollback");
            console.error(`  ${row.email}: write failed -- ${error.message}`);
        } finally {
            client.release();
        }
    }

    console.log(
        `\n${linked} linkable, ${oneOff} genuinely one-time.` +
            (apply ? " Written." : " Re-run with --apply to write.")
    );

    await pool.end();
};

run().catch((error) => {
    console.error(error);
    process.exit(1);
});
