import { fileURLToPath } from "node:url";
import { config } from "dotenv";

/**
 * Checks UPI payments the bank sent no alert for. Find the UTR and the exact amount on the bank statement first.
 *
 *   ./node_modules/.bin/tsx scripts/review-upi-payments.ts
 *   ./node_modules/.bin/tsx scripts/review-upi-payments.ts approve <order id>
 *   ./node_modules/.bin/tsx scripts/review-upi-payments.ts reject <order id>
 */

// The production database, as in grant-access.ts.
config({
    path: fileURLToPath(new URL("../.env.production", import.meta.url)),
    override: true,
    quiet: true,
});
process.env.REVENUECAT_ALLOWED_ENVIRONMENTS ??= "PRODUCTION";

const { pool } = await import("../src/db/index.js");
const { listReportedUpiPayments, reviewUpiPayment } = await import("../src/services/upi.service.js");

const [command, orderId] = process.argv.slice(2);
try {
    if ((command === "approve" || command === "reject") && orderId) {
        await reviewUpiPayment(orderId, command === "approve");
        console.log(command === "approve" ? "Approved. The plan is active." : "Rejected. Nothing was granted.");
    } else if (!command) {
        const payments = await listReportedUpiPayments();
        console.log(`${payments.length} payment(s) to check`);
        for (const item of payments) {
            console.log(`${item.id}  ${item.username}  ${item.planTitle}  INR ${(item.amountMinor / 100).toFixed(2)}  UTR ${item.utr}`);
        }
    } else {
        throw new Error("Usage: review-upi-payments.ts [approve|reject <order id>]");
    }
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
} finally {
    await pool.end();
}
