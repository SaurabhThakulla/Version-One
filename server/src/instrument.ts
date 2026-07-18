// src/instrument.ts — MUST be loaded before any other module (via the `--import`
// flag in the dev/start scripts) so Sentry can instrument HTTP, Express, and DB
// calls. Do not import this from application code; let `--import` load it first.
import "dotenv/config";
import * as Sentry from "@sentry/node";

Sentry.init({
    // Set SENTRY_DSN (in .env locally and in the Render dashboard for prod).
    // Empty string when unset → the SDK initializes in a disabled no-op mode.
    dsn: process.env.SENTRY_DSN ?? "",

    environment: process.env.NODE_ENV ?? "production",

    // Health and authentication payloads are sensitive. Keep request PII,
    // authorization headers, cookies, and user IPs out of telemetry.
    sendDefaultPii: false,

    // 100% of traces in dev, 10% in production.
    tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

    // Local variables frequently contain JWTs, OTPs, meal photos, and health data.
    includeLocalVariables: false,

    beforeSend(event) {
        const request = event.request;
        if (request) {
            if (request.url) request.url = request.url.split("?", 1)[0] ?? request.url;
            delete request.data;
            delete request.cookies;
            delete request.query_string;

            if (request.headers) {
                for (const name of Object.keys(request.headers)) {
                    if (/^(authorization|cookie|set-cookie|x-api-key)$/i.test(name)) {
                        delete request.headers[name];
                    }
                }
            }
        }
        return event;
    },

    // Send structured logs to Sentry (Sentry.logger.*).
    enableLogs: true,
});
